import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type {
  OutgoingPush,
  PushOutcome,
  PushReceipt,
  PushTransport,
} from './push-transport.js';
import { maskToken } from '../../common/redact.js';

/**
 * Expo's push endpoint, spoken to directly over fetch.
 *
 * `expo-server-sdk` is the official client. It is ESM-only, which kept it out
 * while the API was CommonJS; the API is an ES module now, so it could come
 * in, but it isn't a drop-in swap: it retries rate-limited requests itself,
 * throws its own errors, and this file's tests are written against the fetch
 * request. The request and response shapes, the endpoint, the 100-recipient
 * chunk limit and the DeviceNotRegistered sentinel below were all read off the
 * type definitions in expo-server-sdk@7.2.0 rather than recalled; the
 * receipt endpoint and its 300-id chunk limit from expo-server-sdk@8.0.0.
 *
 * Note what the message format does *not* have: any idempotency key. Email gets
 * one via Resend; push does not, so a crash between a successful send and the
 * SENT write means a duplicate buzz.
 *
 * Reference: https://docs.expo.dev/push-notifications/sending-notifications/
 */
const SEND_URL = 'https://exp.host/--/api/v2/push/send';
const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';

/** Expo's documented ceiling on messages (one per device) per request. */
const CHUNK = 100;

/** Expo's ceiling on ticket ids per receipt request. */
const RECEIPT_CHUNK = 300;

/**
 * A hung request must fail well inside the dispatcher's STALE_CLAIM_MS, or the
 * row could be requeued and sent again while this send is still waiting.
 */
const REQUEST_TIMEOUT_MS = 30_000;

/**
 * APNs' `apns-collapse-id`, which Expo's `collapseId` becomes, may be at most
 * 64 bytes, and Apple rejects the whole notification otherwise
 * (InvalidCollapseId). Dedupe keys run longer — a reminder's is 96 characters
 * — and that rejection is invisible here: Expo's ticket still says "ok", the
 * error only appears in the receipt fetched later. So the key is hashed: a
 * fixed 43 characters, and the same key always yields the same id, which is
 * all collapsing needs.
 */
export function collapseIdFor(dedupeKey: string): string {
  return createHash('sha256').update(dedupeKey).digest('base64url');
}

/** The one ticket error that means "delete this token", not "retry later". */
export const DEVICE_GONE = 'DeviceNotRegistered';

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string; expoPushToken?: string };
}

/** One message per device, remembering which push in the batch it came from. */
interface Message {
  push: number;
  token: string;
  body: Record<string, unknown>;
}

/**
 * Packs messages into requests of at most CHUNK. A push's messages are kept
 * in one request where they fit, so a failed request fails whole pushes and
 * a retry does not re-buzz devices that already got the first attempt. Only
 * a push with more than CHUNK devices is split, which no real person reaches.
 */
function chunk(messages: Message[]): Message[][] {
  const byPush = new Map<number, Message[]>();
  for (const message of messages) {
    const group = byPush.get(message.push) ?? [];
    group.push(message);
    byPush.set(message.push, group);
  }

  const chunks: Message[][] = [];
  let current: Message[] = [];
  for (const group of byPush.values()) {
    if (current.length + group.length > CHUNK && current.length > 0) {
      chunks.push(current);
      current = [];
    }
    for (const message of group) {
      if (current.length === CHUNK) {
        chunks.push(current);
        current = [];
      }
      current.push(message);
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

export class ExpoPushTransport implements PushTransport {
  private readonly logger = new Logger(ExpoPushTransport.name);

  /** Optional: only required once a project turns on push security. */
  constructor(private readonly accessToken?: string) {}

  async sendBatch(pushes: OutgoingPush[]): Promise<PushOutcome[]> {
    const outcomes: PushOutcome[] = pushes.map(() => ({
      invalidTokens: [],
      tickets: [],
    }));

    const messages: Message[] = pushes.flatMap((push, index) =>
      push.tokens.map((token) => ({
        push: index,
        token,
        body: {
          to: token,
          title: push.title,
          body: push.body,
          data: push.data,
          // `collapseId`, not an idempotency key — Expo's message format has no
          // such field (`id` appears only on the ticket it returns). So unlike
          // email, push has NO provider-side guard for the window between a
          // successful send and recording it: if that write fails, the delivery
          // re-queues and the phone is notified again. What this does buy is
          // that the repeat *replaces* the earlier notification on the device
          // rather than stacking beside it.
          collapseId: collapseIdFor(push.idempotencyKey),
          sound: 'default',
          priority: 'high',
        },
      })),
    );

    for (const request of chunk(messages)) {
      let tickets: ExpoTicket[];
      try {
        tickets = await this.post(request);
      } catch (error) {
        // Only the pushes this request carried failed; the dispatcher retries
        // those with backoff and records the rest as sent.
        const message = error instanceof Error ? error.message : String(error);
        for (const { push } of request) outcomes[push].error = message;
        continue;
      }
      this.readTickets(request, tickets, outcomes);
    }

    return outcomes;
  }

  async getReceipts(ticketIds: string[]): Promise<Map<string, PushReceipt>> {
    const receipts = new Map<string, PushReceipt>();

    for (let i = 0; i < ticketIds.length; i += RECEIPT_CHUNK) {
      const ids = ticketIds.slice(i, i + RECEIPT_CHUNK);
      const body = await this.request(RECEIPTS_URL, { ids });
      const data = body.data;
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Expo returned no receipt map');
      }
      for (const [id, raw] of Object.entries(
        data as Record<string, ExpoTicket>,
      )) {
        receipts.set(id, {
          status: raw.status,
          error: raw.details?.error,
          message: raw.message,
        });
      }
    }

    return receipts;
  }

  /** Sends one request's messages and returns its tickets, in order. */
  private async post(request: Message[]): Promise<ExpoTicket[]> {
    const body = await this.request(
      SEND_URL,
      request.map((m) => m.body),
    );
    if (!Array.isArray(body.data)) {
      throw new Error('Expo push returned no ticket array');
    }
    return body.data as ExpoTicket[];
  }

  private async request(
    url: string,
    payload: unknown,
  ): Promise<{ data?: unknown }> {
    const response = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(this.accessToken
          ? { Authorization: `Bearer ${this.accessToken}` }
          : {}),
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      // A failure for the pushes in this request, which the dispatcher's
      // backoff retries. A 4xx from a bad payload will exhaust retries and land
      // in FAILED, which is where it belongs. A 429 (over Expo's per-project
      // rate) is handled the same way: backed off, not hammered.
      throw new Error(
        `Expo push responded ${response.status} ${response.statusText}`,
      );
    }

    const body = (await response.json()) as {
      data?: unknown;
      errors?: { message?: string; code?: string }[];
    };

    // A 200 can still carry a top-level `errors` array, or no `data` at all.
    // Treating either as a clean send would stamp the rows SENT and lose the
    // notifications silently — no retry, no log. The official SDK throws here
    // too.
    if (body.errors?.length) {
      throw new Error(
        `Expo push rejected the request: ${body.errors
          .map((e) => e.code ?? e.message ?? 'unknown')
          .join(', ')}`,
      );
    }
    return body;
  }

  private readTickets(
    request: Message[],
    tickets: ExpoTicket[],
    outcomes: PushOutcome[],
  ): void {
    // Tickets come back positionally — the nth ticket is for the nth message —
    // but only trust that when the counts actually line up. A short or offset
    // array would otherwise attribute a DeviceNotRegistered to the wrong
    // token and delete a live device while keeping the dead one.
    const positional = tickets.length === request.length;
    if (!positional) {
      this.logger.warn(
        `Expo returned ${tickets.length} ticket(s) for ${request.length} message(s); ` +
          'falling back to echoed tokens only',
      );
    }

    tickets.forEach((ticket, index) => {
      const echoed = ticket.details?.expoPushToken;
      const message = positional
        ? request[index]
        : request.find((m) => m.token === echoed);
      const token = echoed ?? message?.token;

      if (ticket.status === 'ok') {
        // Kept for the receipt check. Without knowing which message it was for
        // there is no device to prune later, so an unplaceable one is dropped.
        if (ticket.id && message) {
          outcomes[message.push].tickets.push({
            id: ticket.id,
            token: message.token,
          });
        }
        return;
      }

      if (ticket.details?.error === DEVICE_GONE) {
        // Without a token we cannot say *which* device died, and guessing
        // would delete a working one. Logged and left for the next send,
        // which will report it again.
        if (token && message) outcomes[message.push].invalidTokens.push(token);
        else this.logger.warn('DeviceNotRegistered with no token to match');
        return;
      }
      this.logger.warn(
        `Expo push ticket error for ${token ? maskToken(token) : 'unknown token'}: ${
          ticket.details?.error ?? ticket.message
        }`,
      );
    });
  }
}

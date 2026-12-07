import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import type { NotificationDelivery } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  PUSH_TRANSPORT,
  type OutgoingPush,
  type PushTransport,
} from './push/push-transport.js';
import { templates } from './templates/index.js';
import { reportError } from '../common/error-reporter.js';
import * as Sentry from '@sentry/nestjs';

/**
 * What the app reads on tap to open the thing the notification is about.
 *
 * The board id alone would only ever land someone on the board root, which for
 * a mention is the one place the comment *isn't*. The entity id is already in
 * the snapshotted payload, so it costs nothing to pass through.
 *
 * Whitelisted rather than spread: the payload is a template's render snapshot
 * and can hold a comment excerpt or a task title, none of which belongs in a
 * push payload that the OS logs.
 */
const DEEP_LINK_KEYS = ['taskId', 'eventId', 'entryId', 'pollId'] as const;

function deepLinkData(row: NotificationDelivery): Record<string, string> {
  const payload = (row.payload ?? {}) as Record<string, unknown>;
  const data: Record<string, string> = {
    boardId: row.boardId,
    template: row.template,
  };
  for (const key of DEEP_LINK_KEYS) {
    if (typeof payload[key] === 'string' && payload[key]) {
      data[key] = payload[key];
    }
  }
  return data;
}

/** Waits between retries. Index by attempts-so-far; past the end, give up. */
const BACKOFF_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 60 * 60_000];
/**
 * Rows claimed at once. A hundred rows is usually one Expo request (Expo takes
 * up to 100 messages, one per device), plus five reads for the whole batch.
 */
export const BATCH = 100;
/**
 * Batches one drain may take before it lets the next tick carry on. Bounds a
 * single tick, so the stale sweep still runs every so often under a backlog.
 */
export const MAX_BATCHES = 50;
/**
 * How long a row may sit in SENDING before it counts as abandoned. A batch is
 * five database reads and an Expo request or two (each times out after 30 s),
 * so five minutes is far past any live send, and short enough that a push
 * dropped by a deploy goes out within minutes rather than never.
 */
export const STALE_CLAIM_MS = 5 * 60_000;

/** What a batch's recipients look like right now, read once for the batch. */
interface BatchContext {
  users: Set<string>;
  /** `boardId:userId` */
  members: Set<string>;
  /** `boardId:userId:category` for every muted category. */
  muted: Set<string>;
  tokens: Map<string, string[]>;
  boards: Map<string, { name: string; timezone: string }>;
}

/**
 * Drains the outbox. Runs on every API instance, which is the point: rows are
 * claimed with `FOR UPDATE SKIP LOCKED`, so instances waking together each take
 * different rows instead of queueing behind one another.
 */
@Injectable()
export class DispatcherService {
  private readonly logger = new Logger(DispatcherService.name);
  /** A drain is running on this instance. */
  private running = false;
  /** Someone asked for a drain while one was running: go round once more. */
  private again = false;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PUSH_TRANSPORT) private readonly push: PushTransport,
  ) {}

  @Interval(10_000)
  async tick(): Promise<void> {
    await this.kick();
  }

  /**
   * Drains now, so whoever just queued rows (the reminder job) doesn't wait for
   * the next tick. Never overlaps itself on one instance: a kick during a drain
   * makes that drain go round once more instead, so rows queued mid-drain are
   * not left for the next tick. Never throws.
   */
  async kick(): Promise<void> {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.again = false;
        try {
          // Own scope, so a tick's breadcrumbs never leak into an HTTP error.
          // No cron monitor: every 10 s is past Sentry's check-in rate limit.
          await Sentry.withIsolationScope(() => this.drain());
        } catch (error) {
          // A tick must never throw — the next one has to keep trying.
          this.logger.error('Dispatcher tick failed', error as Error);
          reportError(error, { job: 'notification-dispatcher' });
        }
      } while (this.again);
    } finally {
      this.running = false;
    }
  }

  /** Sends batches until nothing is due, or MAX_BATCHES have gone. */
  async drain(batchSize = BATCH, maxBatches = MAX_BATCHES): Promise<number> {
    await this.requeueStale();

    let sent = 0;
    for (let i = 0; i < maxBatches; i += 1) {
      const rows = await this.claimBatch(batchSize);
      if (rows.length > 0) sent += await this.deliverBatch(rows);
      // A short batch means the queue is empty: no need to ask again.
      if (rows.length < batchSize) break;
    }
    return sent;
  }

  /**
   * Puts back rows an instance claimed and never finished. Claiming marks a row
   * SENDING before Expo is called, so an API that stops mid-send (a Railway
   * deploy, a crash) leaves it there, and nothing else would ever look at it
   * again.
   *
   * A requeued row keeps its attempts: the claim already counted the lost try.
   * One that has used all of them fails, as it would after a send error. Both
   * writes filter on SENDING and the old claim time, so an instance that does
   * finish the send in the meantime wins, and two instances requeueing at once
   * can't both count the same row.
   *
   * The push may in fact have gone out before the instance stopped. Sending it
   * again replaces the first on the phone (same collapse id), which beats a
   * push that never arrives.
   */
  async requeueStale(): Promise<number> {
    const cutoff = new Date(Date.now() - STALE_CLAIM_MS);
    const stale = { status: 'SENDING' as const, claimedAt: { lt: cutoff } };
    const lastError = 'stopped while sending; requeued';

    const failed = await this.prisma.notificationDelivery.updateMany({
      where: { ...stale, attempts: { gt: BACKOFF_MS.length } },
      data: {
        status: 'FAILED',
        lastError: 'stopped while sending, out of retries',
      },
    });
    const requeued = await this.prisma.notificationDelivery.updateMany({
      where: stale,
      data: { status: 'QUEUED', lastError, sendAfter: new Date() },
    });

    if (failed.count + requeued.count > 0) {
      const summary = `Found ${failed.count + requeued.count} notification(s) stuck in SENDING: requeued ${requeued.count}, failed ${failed.count}`;
      this.logger.warn(summary);
      // Reported because it means a send was cut off: once in a while is a
      // deploy, often is something killing the API mid-tick.
      reportError(new Error(summary), {
        job: 'notification-dispatcher',
        requeued: requeued.count,
        failed: failed.count,
      });
    }
    return requeued.count;
  }

  /**
   * Claims up to `limit` due rows in one statement. `SKIP LOCKED` is what lets
   * several instances drain together: each takes rows nobody else has locked,
   * rather than all reading the same oldest rows and racing for them.
   *
   * Times are compared in UTC because the columns are `timestamp without time
   * zone` holding UTC, whatever the session's time zone is.
   */
  async claimBatch(limit: number): Promise<NotificationDelivery[]> {
    const rows = await this.prisma.$queryRaw<NotificationDelivery[]>`
      UPDATE "NotificationDelivery"
      SET "status" = 'SENDING',
          "claimedAt" = now() AT TIME ZONE 'UTC',
          "attempts" = "attempts" + 1
      WHERE "id" IN (
        SELECT "id" FROM "NotificationDelivery"
        WHERE "status" = 'QUEUED' AND "sendAfter" <= now() AT TIME ZONE 'UTC'
        ORDER BY "createdAt"
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING *`;
    // RETURNING comes back in no particular order; send oldest first.
    return rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  /**
   * Checks, renders and sends a claimed batch. Suppression is read for the
   * whole batch in five queries, and every push goes out in as few Expo
   * requests as fit, rather than a round of reads and a request per row.
   */
  private async deliverBatch(rows: NotificationDelivery[]): Promise<number> {
    // Notification emails were retired on 2026-11-23. A row queued before
    // then is let go rather than sent.
    const push = rows.filter((row) => row.channel === 'PUSH');
    const suppressed = new Map<string, string[]>();
    const suppress = (row: NotificationDelivery, reason: string) =>
      suppressed.set(reason, [...(suppressed.get(reason) ?? []), row.id]);
    for (const row of rows) {
      if (row.channel !== 'PUSH')
        suppress(row, 'email notifications are retired');
    }

    const context = push.length > 0 ? await this.loadContext(push) : null;
    const outgoing: { row: NotificationDelivery; push: OutgoingPush }[] = [];

    for (const row of push) {
      const reason = this.suppressionReason(row, context!);
      if (reason) {
        suppress(row, reason);
        continue;
      }
      try {
        const render = templates[row.template];
        if (!render) throw new Error(`Unknown template "${row.template}"`);
        const board = context!.boards.get(row.boardId)!;
        const rendered = render(row.payload as Record<string, unknown>, {
          boardName: board.name,
          timezone: board.timezone,
        });
        outgoing.push({
          row,
          push: {
            tokens: context!.tokens.get(row.userId)!,
            title: rendered.title,
            body: rendered.body,
            data: deepLinkData(row),
            idempotencyKey: row.dedupeKey,
          },
        });
      } catch (error) {
        await this.recordFailure(row, error);
      }
    }

    for (const [reason, ids] of suppressed) {
      await this.prisma.notificationDelivery.updateMany({
        where: { id: { in: ids } },
        data: { status: 'SUPPRESSED', lastError: reason },
      });
    }

    if (outgoing.length === 0) return 0;
    return this.send(outgoing);
  }

  /**
   * Sends, then records each row by how its own push went. A dead token is
   * deleted, not retried — it is permanent, and retrying would burn the row's
   * attempts and eventually fail a delivery that actually succeeded on the
   * person's other devices.
   */
  private async send(
    outgoing: { row: NotificationDelivery; push: OutgoingPush }[],
  ): Promise<number> {
    const outcomes = await this.push.sendBatch(outgoing.map((o) => o.push));

    const sentIds: string[] = [];
    const invalidTokens: string[] = [];
    const tickets: { id: string; deliveryId: string; token: string }[] = [];

    for (const [index, { row }] of outgoing.entries()) {
      const outcome = outcomes[index];
      if (outcome.error) {
        await this.recordFailure(row, new Error(outcome.error));
        continue;
      }
      sentIds.push(row.id);
      invalidTokens.push(...outcome.invalidTokens);
      for (const ticket of outcome.tickets) {
        tickets.push({ ...ticket, deliveryId: row.id });
      }
    }

    // SENT first: it is the write that keeps a push from going out twice.
    if (sentIds.length > 0) {
      await this.prisma.notificationDelivery.updateMany({
        where: { id: { in: sentIds } },
        data: { status: 'SENT', sentAt: new Date(), lastError: null },
      });
    }
    if (tickets.length > 0) {
      await this.prisma.pushTicket.createMany({
        data: tickets,
        skipDuplicates: true,
      });
    }
    if (invalidTokens.length > 0) {
      await this.prisma.deviceToken.deleteMany({
        where: { token: { in: invalidTokens } },
      });
      this.logger.log(`Pruned ${invalidTokens.length} dead device token(s)`);
    }
    return sentIds.length;
  }

  /**
   * Everything suppression and rendering need, for every row in the batch at
   * once. Read at send time, not at queue time: someone can leave the board or
   * mute a category in the seconds between.
   */
  private async loadContext(
    rows: NotificationDelivery[],
  ): Promise<BatchContext> {
    const userIds = [...new Set(rows.map((r) => r.userId))];
    const boardIds = [...new Set(rows.map((r) => r.boardId))];

    const [users, memberships, mutes, devices, boards] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true },
      }),
      // A superset (every recipient on every board in the batch); the set
      // lookup below picks the pairs that matter.
      this.prisma.membership.findMany({
        where: { userId: { in: userIds }, boardId: { in: boardIds } },
        select: { boardId: true, userId: true },
      }),
      // The band's mute setting for each category. It is stored with channel
      // EMAIL, from when notifications also went by email (see
      // NotificationsService.preferences). A missing row means enabled.
      this.prisma.notificationPreference.findMany({
        where: {
          userId: { in: userIds },
          boardId: { in: boardIds },
          channel: 'EMAIL',
          enabled: false,
        },
        select: { boardId: true, userId: true, category: true },
      }),
      this.prisma.deviceToken.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, token: true },
      }),
      this.prisma.board.findMany({
        where: { id: { in: boardIds } },
        select: { id: true, name: true, timezone: true },
      }),
    ]);

    const tokens = new Map<string, string[]>();
    for (const { userId, token } of devices) {
      tokens.set(userId, [...(tokens.get(userId) ?? []), token]);
    }
    return {
      users: new Set(users.map((u) => u.id)),
      members: new Set(memberships.map((m) => `${m.boardId}:${m.userId}`)),
      muted: new Set(
        mutes.map((m) => `${m.boardId}:${m.userId}:${m.category}`),
      ),
      tokens,
      boards: new Map(boards.map((b) => [b.id, b])),
    };
  }

  private suppressionReason(
    row: NotificationDelivery,
    context: BatchContext,
  ): string | null {
    if (!context.users.has(row.userId)) return 'recipient no longer exists';
    if (!context.boards.has(row.boardId)) return 'board no longer exists';
    if (!context.members.has(`${row.boardId}:${row.userId}`)) {
      return 'recipient is no longer a board member';
    }
    if (context.muted.has(`${row.boardId}:${row.userId}:${row.category}`)) {
      return 'category muted';
    }
    // Nothing to deliver to. Suppressed rather than retried, because no
    // amount of waiting creates a device.
    if (!context.tokens.get(row.userId)?.length) {
      return 'recipient has no registered device';
    }
    return null;
  }

  private async recordFailure(
    row: NotificationDelivery,
    error: unknown,
  ): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    const backoff = BACKOFF_MS[row.attempts - 1];

    if (backoff === undefined) {
      this.logger.error(`Giving up on ${row.dedupeKey}: ${message}`);
      reportError(new Error(`Notification gave up: ${message}`), {
        job: 'notification-dispatcher',
        dedupeKey: row.dedupeKey,
      });
      await this.prisma.notificationDelivery.update({
        where: { id: row.id },
        data: { status: 'FAILED', lastError: message },
      });
      return;
    }

    this.logger.warn(`Retrying ${row.dedupeKey} in ${backoff}ms: ${message}`);
    await this.prisma.notificationDelivery.update({
      where: { id: row.id },
      data: {
        status: 'QUEUED',
        lastError: message,
        sendAfter: new Date(Date.now() + backoff),
      },
    });
  }
}

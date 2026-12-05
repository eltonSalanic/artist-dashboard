/** A push notification ready to leave the building, already addressed. */
export interface OutgoingPush {
  /** Every live Expo token for the recipient — one person can have several installs. */
  tokens: string[];
  title: string;
  body: string;
  /**
   * Payload the app reads on tap to deep-link straight to the thing this is
   * about, rather than dumping the user on the board root.
   */
  data?: Record<string, string>;
  /**
   * The delivery's `dedupeKey`, passed to Expo as `collapseId`.
   *
   * Named for what it is used for, not for a guarantee it provides: Expo's
   * message format has no idempotency key, so this does not prevent a repeat
   * send — it only makes the repeat replace the earlier notification on the
   * device instead of stacking beside it.
   */
  idempotencyKey: string;
}

/** Expo's receipt for one ticket: whether Apple or Google took the push. */
export interface PushReceipt {
  status: 'ok' | 'error';
  /** Expo's error code, e.g. DeviceNotRegistered or MessageTooBig. */
  error?: string;
  message?: string;
}

/**
 * How one push in a batch went. The batch as a whole never fails: a request
 * that errors marks only the pushes it carried, so the rest are still
 * recorded as sent.
 */
export interface PushOutcome {
  /** Set when the request carrying this push failed. The dispatcher retries it. */
  error?: string;
  /**
   * Tokens Expo told us are dead. The dispatcher deletes these rather than
   * retrying: unlike a bounced address, an unregistered device is permanent and
   * the row would only make every later send slower.
   */
  invalidTokens: string[];
  /** One per device Expo accepted, kept until its receipt has been read. */
  tickets: { id: string; token: string }[];
}

/**
 * The push counterpart to MailTransport. Kept as its own interface rather than
 * one generic Transport because the two have genuinely different shapes — mail
 * has a subject, HTML and an unsubscribe header; push is sent in batches and
 * reports back which tokens died.
 */
export interface PushTransport {
  /** Sends every push, as few requests as possible. One outcome per push, in order. */
  sendBatch(pushes: OutgoingPush[]): Promise<PushOutcome[]>;
  /**
   * Receipts by ticket id. A ticket missing from the map has no receipt yet.
   * Throws when the request itself fails, so the caller tries again later.
   */
  getReceipts(ticketIds: string[]): Promise<Map<string, PushReceipt>>;
}

export const PUSH_TRANSPORT = Symbol('PUSH_TRANSPORT');

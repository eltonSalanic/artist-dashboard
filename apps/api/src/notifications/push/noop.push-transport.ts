import { Logger } from '@nestjs/common';
import type {
  OutgoingPush,
  PushOutcome,
  PushReceipt,
  PushTransport,
} from './push-transport.js';

/**
 * Records instead of sending. Used in tests, and in dev until an Expo project
 * is configured — the mail pipeline has the same arrangement with Mailpit, and
 * a silent no-op beats a dev crash on a missing credential.
 *
 * Returns no tickets, so in dev there are never receipts to check.
 */
export class NoopPushTransport implements PushTransport {
  private readonly logger = new Logger(NoopPushTransport.name);
  readonly sent: OutgoingPush[] = [];

  // Not `async`: there is nothing to await, and the lint rule is right that
  // marking it so implies IO that does not happen.
  sendBatch(pushes: OutgoingPush[]): Promise<PushOutcome[]> {
    return Promise.resolve(
      pushes.map((push) => {
        this.sent.push(push);
        this.logger.debug(
          `[noop push] ${push.title} -> ${push.tokens.length} device(s)`,
        );
        return { invalidTokens: [], tickets: [] };
      }),
    );
  }

  getReceipts(): Promise<Map<string, PushReceipt>> {
    return Promise.resolve(new Map<string, PushReceipt>());
  }
}

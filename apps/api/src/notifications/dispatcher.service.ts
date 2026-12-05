import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import type { NotificationDelivery } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PUSH_TRANSPORT, type PushTransport } from './push/push-transport.js';
import { templates, type RenderedNotification } from './templates/index.js';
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
const DEEP_LINK_KEYS = ['taskId', 'eventId', 'entryId'] as const;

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
/** Rows claimed per tick. */
const BATCH = 40;
/**
 * How long a row may sit in SENDING before it counts as abandoned. A send is a
 * few database reads and one Expo request (which times out after 30 s), so
 * five minutes is far past any live send, and short enough that a push dropped
 * by a deploy goes out within minutes rather than never.
 */
export const STALE_CLAIM_MS = 5 * 60_000;

/**
 * Drains the outbox. Runs on every API instance, which is the point: claiming
 * is a conditional update, so two instances waking together can't both send the
 * same row.
 */
@Injectable()
export class DispatcherService {
  private readonly logger = new Logger(DispatcherService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PUSH_TRANSPORT) private readonly push: PushTransport,
  ) {}

  @Interval(10_000)
  async tick(): Promise<void> {
    try {
      // Own scope, so a tick's breadcrumbs never leak into an HTTP error.
      // No cron monitor: every 10 s is past Sentry's check-in rate limit.
      await Sentry.withIsolationScope(() => this.drain());
    } catch (error) {
      // A tick must never throw — the next one has to keep trying.
      this.logger.error('Dispatcher tick failed', error as Error);
      reportError(error, { job: 'notification-dispatcher' });
    }
  }

  async drain(limit = BATCH): Promise<number> {
    await this.requeueStale();

    const due = await this.prisma.notificationDelivery.findMany({
      where: { status: 'QUEUED', sendAfter: { lte: new Date() } },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: { id: true },
    });

    let sent = 0;
    for (const { id } of due) {
      const row = await this.claim(id);
      // Claimed by another instance between the read and the update.
      if (!row) continue;
      if (await this.deliver(row)) sent += 1;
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
   * `updateMany` filtered on the status we expect, so the write itself is the
   * lock: exactly one caller sees count === 1.
   */
  private async claim(id: string): Promise<NotificationDelivery | null> {
    const { count } = await this.prisma.notificationDelivery.updateMany({
      where: { id, status: 'QUEUED' },
      data: {
        status: 'SENDING',
        claimedAt: new Date(),
        attempts: { increment: 1 },
      },
    });
    if (count === 0) return null;
    return this.prisma.notificationDelivery.findUnique({ where: { id } });
  }

  private async deliver(row: NotificationDelivery): Promise<boolean> {
    try {
      const reason = await this.suppressionReason(row);
      if (reason) {
        await this.prisma.notificationDelivery.update({
          where: { id: row.id },
          data: { status: 'SUPPRESSED', lastError: reason },
        });
        return false;
      }

      const render = templates[row.template];
      if (!render) throw new Error(`Unknown template "${row.template}"`);

      const board = await this.prisma.board.findUniqueOrThrow({
        where: { id: row.boardId },
      });
      const rendered = render(row.payload as Record<string, unknown>, {
        boardName: board.name,
        timezone: board.timezone,
      });
      await this.deliverPush(row, rendered);

      await this.prisma.notificationDelivery.update({
        where: { id: row.id },
        data: { status: 'SENT', sentAt: new Date(), lastError: null },
      });
      return true;
    } catch (error) {
      await this.recordFailure(row, error);
      return false;
    }
  }

  /**
   * Sends to every device the recipient has registered, then deletes any token
   * Expo reports as gone. A dead token is permanent — retrying it would burn
   * the row's attempts and eventually fail a delivery that actually succeeded
   * on the person's other devices.
   */
  private async deliverPush(
    row: NotificationDelivery,
    rendered: RenderedNotification,
  ): Promise<void> {
    const devices = await this.prisma.deviceToken.findMany({
      where: { userId: row.userId },
      select: { token: true },
    });
    // suppressionReason() already rejected the no-device case, so an empty list
    // here means the last device was unregistered between that check and this
    // read. Thrown rather than returned: returning would let deliver() stamp
    // the row SENT and record a delivery that never happened.
    if (devices.length === 0) {
      throw new Error('recipient has no registered device');
    }

    const { invalidTokens } = await this.push.send({
      tokens: devices.map((d) => d.token),
      title: rendered.title,
      body: rendered.body,
      data: deepLinkData(row),
      idempotencyKey: row.dedupeKey,
    });

    if (invalidTokens.length > 0) {
      await this.prisma.deviceToken.deleteMany({
        where: { token: { in: invalidTokens } },
      });
      this.logger.log(`Pruned ${invalidTokens.length} dead device token(s)`);
    }
  }

  /**
   * Re-checked at send time, not at queue time: someone can leave the board or
   * mute a category in the seconds between.
   */
  private async suppressionReason(
    row: NotificationDelivery,
  ): Promise<string | null> {
    // Notification emails were retired on 2026-11-23. A row queued before
    // then is let go rather than sent.
    if (row.channel !== 'PUSH') return 'email notifications are retired';

    const [user, membership, preference, devices] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: row.userId },
        select: { id: true },
      }),
      this.prisma.membership.findUnique({
        where: { boardId_userId: { boardId: row.boardId, userId: row.userId } },
        select: { id: true },
      }),
      // The band's mute setting for this category. It is stored with channel
      // EMAIL, from when notifications also went by email (see
      // NotificationsService.preferences).
      this.prisma.notificationPreference.findUnique({
        where: {
          boardId_userId_category_channel: {
            boardId: row.boardId,
            userId: row.userId,
            category: row.category,
            channel: 'EMAIL',
          },
        },
        select: { enabled: true },
      }),
      this.prisma.deviceToken.count({ where: { userId: row.userId } }),
    ]);

    if (!user) return 'recipient no longer exists';
    if (!membership) return 'recipient is no longer a board member';
    // A missing preference row means enabled — nothing to backfill.
    if (preference && !preference.enabled) return 'category muted';
    return devices === 0 ? 'recipient has no registered device' : null;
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

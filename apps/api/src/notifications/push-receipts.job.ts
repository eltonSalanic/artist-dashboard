import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import * as Sentry from '@sentry/nestjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { PUSH_TRANSPORT, type PushTransport } from './push/push-transport.js';
import { DEVICE_GONE } from './push/expo.push-transport.js';
import { reportError } from '../common/error-reporter.js';

/**
 * Expo's advice is to wait about 15 minutes before asking: a receipt only
 * exists once Apple or Google has answered.
 */
export const RECEIPT_DELAY_MS = 15 * 60_000;
/** Expo keeps receipts for a day. After that a ticket can never be read. */
export const RECEIPT_TTL_MS = 24 * 60 * 60_000;
/** Tickets read per pass; Expo takes 300 ids a request, so one to four requests. */
const PAGE = 1000;
/** Pages one run may read, so a backlog is worked off over a few runs. */
const MAX_PAGES = 20;

/**
 * Reads Expo's receipts for the pushes the dispatcher sent.
 *
 * A ticket only says Expo accepted the push. The receipt says whether Apple or
 * Google did, and it is the only place some failures show up: an app deleted
 * from the phone (DeviceNotRegistered, whose token is then pruned here),
 * a payload that was too big, or credentials that stopped working. Before
 * this job nothing read them, so those tokens were never cleaned up and those
 * failures were invisible.
 *
 * Safe on every instance: two runs reading the same tickets prune the same
 * tokens and delete the same rows.
 */
@Injectable()
export class PushReceiptsJob {
  private readonly logger = new Logger(PushReceiptsJob.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PUSH_TRANSPORT) private readonly push: PushTransport,
  ) {}

  @Cron('*/15 * * * *')
  async tick(): Promise<void> {
    try {
      await Sentry.withIsolationScope(() => this.run());
    } catch (error) {
      this.logger.error('Push receipt check failed', error as Error);
      reportError(error, { job: 'push-receipts' });
    }
  }

  /** Returns how many tickets were settled (read or expired). */
  async run(now = new Date()): Promise<number> {
    // Unreadable now: past the day Expo keeps them.
    const expired = await this.prisma.pushTicket.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - RECEIPT_TTL_MS) } },
    });

    const errors = new Map<string, number>();
    let settled = expired.count;
    let cursor: Date | undefined;

    for (let page = 0; page < MAX_PAGES; page += 1) {
      const tickets = await this.prisma.pushTicket.findMany({
        where: {
          createdAt: {
            lte: new Date(now.getTime() - RECEIPT_DELAY_MS),
            ...(cursor ? { gt: cursor } : {}),
          },
        },
        orderBy: { createdAt: 'asc' },
        take: PAGE,
        select: { id: true, token: true, createdAt: true },
      });
      if (tickets.length === 0) break;
      cursor = tickets[tickets.length - 1].createdAt;

      const receipts = await this.push.getReceipts(tickets.map((t) => t.id));
      const done: string[] = [];
      const dead: string[] = [];

      for (const ticket of tickets) {
        const receipt = receipts.get(ticket.id);
        // Not ready yet: left for the next run, until it expires.
        if (!receipt) continue;
        done.push(ticket.id);
        if (receipt.status === 'ok') continue;

        const code = receipt.error ?? 'unknown';
        if (code === DEVICE_GONE) dead.push(ticket.token);
        else errors.set(code, (errors.get(code) ?? 0) + 1);
      }

      if (dead.length > 0) {
        await this.prisma.deviceToken.deleteMany({
          where: { token: { in: dead } },
        });
        this.logger.log(`Pruned ${dead.length} dead device token(s)`);
      }
      if (done.length > 0) {
        await this.prisma.pushTicket.deleteMany({
          where: { id: { in: done } },
        });
      }
      settled += done.length;
      if (tickets.length < PAGE) break;
    }

    if (errors.size > 0) {
      // One report per run, not per push: these are usually one cause (bad
      // credentials, an oversized payload) hitting many sends.
      const summary = [...errors]
        .map(([code, count]) => `${code} x${count}`)
        .join(', ');
      this.logger.warn(`Push receipts reported errors: ${summary}`);
      reportError(new Error(`Push receipts reported errors: ${summary}`), {
        job: 'push-receipts',
        ...Object.fromEntries(errors),
      });
    }
    return settled;
  }
}

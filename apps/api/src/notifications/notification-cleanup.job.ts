import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import * as Sentry from '@sentry/nestjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { reportError } from '../common/error-reporter.js';

/**
 * How long a finished delivery is kept. Nothing reads old rows: they exist to
 * dedupe a trigger that fires twice, and every trigger fires within seconds of
 * its cause (the reminder job looks back a day at most). A week leaves room
 * to look into a delivery someone asks about.
 */
export const RETENTION_DAYS = 7;
/** Rows per delete, so one statement never holds locks for long. */
const CHUNK = 5000;
/** Chunks per run: a backlog bigger than this is finished on later nights. */
const MAX_CHUNKS = 200;

/**
 * Trims the outbox. Without it the table only grows: every push ever sent, and
 * every suppressed one, kept forever and walked by the dispatcher's indexes.
 * Only finished rows go (SENT, SUPPRESSED, FAILED); a queued or sending row is
 * never touched, however old. A deleted row's push tickets go with it.
 */
@Injectable()
export class NotificationCleanupJob {
  private readonly logger = new Logger(NotificationCleanupJob.name);

  constructor(private readonly prisma: PrismaService) {}

  /** 11:00 UTC: the small hours across the Americas, where the bands are. */
  @Cron('0 11 * * *')
  async tick(): Promise<void> {
    try {
      await Sentry.withIsolationScope(() => this.run());
    } catch (error) {
      this.logger.error('Notification cleanup failed', error as Error);
      reportError(error, { job: 'notification-cleanup' });
    }
  }

  /**
   * Filters on `sendAfter`, not `createdAt`: a row is never due before it is
   * created, so an old `sendAfter` means an old row, and `(status, sendAfter)`
   * is already indexed for the dispatcher.
   */
  async run(): Promise<number> {
    let deleted = 0;
    for (let i = 0; i < MAX_CHUNKS; i += 1) {
      const count = await this.prisma.$executeRaw`
        DELETE FROM "NotificationDelivery"
        WHERE "id" IN (
          SELECT "id" FROM "NotificationDelivery"
          WHERE "status" IN ('SENT', 'SUPPRESSED', 'FAILED')
            AND "sendAfter" < (now() AT TIME ZONE 'UTC') - make_interval(days => ${RETENTION_DAYS})
          LIMIT ${CHUNK}
        )`;
      deleted += count;
      if (count < CHUNK) break;
    }
    if (deleted > 0) {
      this.logger.log(
        `Deleted ${deleted} notification(s) older than ${RETENTION_DAYS} days`,
      );
    }
    return deleted;
  }
}

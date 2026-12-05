import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from './notifications.service.js';
import { DispatcherService } from './dispatcher.service.js';
import { reportError } from '../common/error-reporter.js';
import * as Sentry from '@sentry/nestjs';
import { parseAppEnv } from '@artist/shared';

// Only deployed APIs check in: a laptop that's switched off would otherwise
// raise "missed check-in" alerts all night.
const MONITORED = parseAppEnv(process.env.APP_ENV) !== 'development';

const REMINDER_MONITOR = {
  schedule: { type: 'crontab', value: '* * * * *' },
  checkinMargin: 2,
  maxRuntime: 4,
  // One bad tick is noise; two in a row is a problem.
  failureIssueThreshold: 2,
  recoveryThreshold: 1,
} as const;

/**
 * How far back a due reminder still counts. Without it, a first deploy — or a
 * restart after a long outage — would queue every reminder the board has ever
 * set, all at once. Anything older than this was missed, and staying missed is
 * the kinder failure.
 */
const BACKFILL_WINDOW_MS = 24 * 60 * 60_000;

/**
 * Runs at the top of every minute (a cron, not an interval counted from boot),
 * so a "Remind me at 3:00" is picked up at 3:00:00 rather than somewhere up to
 * a minute later, and kicks the dispatcher as soon as it has queued anything
 * rather than leaving the push for its next tick.
 *
 * Each reminder is handled once: once queued, its `queuedFor` is set to the
 * `remindAt` it was queued for, and the scan skips rows where the two match.
 * Before that, a due reminder was re-read and re-queued (as a dedupe no-op)
 * every minute for the whole 24-hour window.
 *
 * Trigger 6. The only clock-driven trigger, and the simplest kind: `remindAt`
 * is an absolute instant, so there is no board-local hour to select on and no
 * DST edge — the board's timezone only decides how the time is rendered.
 *
 * Reminders have no owner column, so the whole board is notified. A to-do's
 * "Remind me at" (`TaskReminder`) is personal and goes only to whoever set
 * it. Safe to run
 * on every instance: `queue()` writes through a unique `dedupeKey`, so a second
 * instance waking at the same moment adds nothing.
 */
@Injectable()
export class ReminderDueJob {
  private readonly logger = new Logger(ReminderDueJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly dispatcher: DispatcherService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    let queued = 0;
    try {
      // Own scope, so this job's breadcrumbs never leak into an HTTP error;
      // the monitor tells Sentry the job ran, so a job that silently stops
      // (or keeps failing) raises an alert, not just one that throws.
      queued = await Sentry.withIsolationScope(() =>
        MONITORED
          ? Sentry.withMonitor(
              'reminder-due',
              () => this.run(),
              REMINDER_MONITOR,
            )
          : this.run(),
      );
    } catch (error) {
      // Same rule as the dispatcher: a tick must never throw, or the next one
      // never happens.
      this.logger.error('Reminder job failed', error as Error);
      reportError(error, { job: 'reminder-due' });
    }
    // Not awaited: the send is the dispatcher's job and its own failures are
    // its own, so it must not hold up or fail this job's check-in.
    if (queued > 0) void this.dispatcher.kick();
  }

  async run(now = new Date()): Promise<number> {
    return (
      (await this.boardReminders(now)) +
      (await this.taskReminders(now)) +
      (await this.eventReminders(now))
    );
  }

  private async boardReminders(now: Date): Promise<number> {
    const due = await this.prisma.reminder.findMany({
      where: {
        done: false,
        archivedAt: null,
        remindAt: {
          // `null` is excluded by the range itself: an undated reminder is a
          // note, not an alarm.
          lte: now,
          gte: new Date(now.getTime() - BACKFILL_WINDOW_MS),
        },
        ...this.notYetQueued(this.prisma.reminder.fields.remindAt),
      },
      // The first note stands in for the old description in the message.
      include: {
        notes: {
          orderBy: { sortOrder: 'asc' },
          take: 1,
          select: { body: true },
        },
      },
    });

    let queued = 0;
    for (const reminder of due) {
      const recipients = await this.notifications.boardRecipients(
        this.prisma,
        reminder.boardId,
      );
      if (recipients.length === 0) continue;

      await this.notifications.queue(
        this.prisma,
        recipients.map((userId) => ({
          boardId: reminder.boardId,
          userId,
          category: 'REMINDERS' as const,
          template: 'reminder-due',
          // The reminder's own time, so rescheduling it notifies again while
          // the next tick over the same due reminder does not.
          dedupeKey: `reminder:${reminder.id}:${reminder.remindAt!.getTime()}:${userId}`,
          payload: {
            reminderId: reminder.id,
            title: reminder.title,
            description: reminder.notes[0]?.body || null,
            remindAt: reminder.remindAt!.toISOString(),
          },
        })),
      );
      queued += recipients.length;
    }

    // Every reminder read is handled, including one on a board with nobody
    // left to tell.
    await this.markQueued(due, (rows, remindAt) =>
      this.prisma.reminder.updateMany({
        where: { id: { in: rows.map((r) => r.id) }, remindAt },
        data: { queuedFor: remindAt },
      }),
    );
    return queued;
  }

  /**
   * Personal to-do reminders. The task's state is read now, so a to-do that
   * was finished or archived before its time stays quiet, and someone who has
   * left the band is not pinged about its work.
   */
  private async taskReminders(now: Date): Promise<number> {
    const due = await this.prisma.taskReminder.findMany({
      where: {
        remindAt: {
          lte: now,
          gte: new Date(now.getTime() - BACKFILL_WINDOW_MS),
        },
        task: { archivedAt: null, status: { isDone: false } },
        ...this.notYetQueued(this.prisma.taskReminder.fields.remindAt),
      },
      select: {
        taskId: true,
        userId: true,
        remindAt: true,
        task: {
          select: {
            id: true,
            boardId: true,
            title: true,
            dueDate: true,
            board: {
              select: {
                memberships: { select: { userId: true } },
              },
            },
          },
        },
      },
    });

    const inputs = due
      .filter((row) =>
        row.task.board.memberships.some((m) => m.userId === row.userId),
      )
      .map((row) => ({
        boardId: row.task.boardId,
        userId: row.userId,
        category: 'REMINDERS' as const,
        template: 'task-reminder-due',
        dedupeKey: `task-reminder:${row.task.id}:${row.remindAt.getTime()}:${row.userId}`,
        payload: {
          taskId: row.task.id,
          taskTitle: row.task.title,
          dueDate: row.task.dueDate?.toISOString() ?? null,
          remindAt: row.remindAt.toISOString(),
        },
      }));

    await this.notifications.queue(this.prisma, inputs);
    // Including the rows skipped for someone who has left: nothing to send
    // them, now or on the next tick.
    await this.markQueued(due, (rows, remindAt) =>
      this.prisma.taskReminder.updateMany({
        where: {
          OR: rows.map((r) => ({ taskId: r.taskId, userId: r.userId })),
          remindAt,
        },
        data: { queuedFor: remindAt },
      }),
    );
    return inputs.length;
  }

  /**
   * Personal event reminders, the event twin of `taskReminders`: only the
   * person who set it, and not for an archived event or after they left.
   */
  private async eventReminders(now: Date): Promise<number> {
    const due = await this.prisma.eventReminder.findMany({
      where: {
        remindAt: {
          lte: now,
          gte: new Date(now.getTime() - BACKFILL_WINDOW_MS),
        },
        event: { archivedAt: null },
        ...this.notYetQueued(this.prisma.eventReminder.fields.remindAt),
      },
      select: {
        eventId: true,
        userId: true,
        remindAt: true,
        event: {
          select: {
            id: true,
            boardId: true,
            type: true,
            title: true,
            location: true,
            startsAt: true,
            board: { select: { memberships: { select: { userId: true } } } },
          },
        },
      },
    });

    const inputs = due
      .filter((row) =>
        row.event.board.memberships.some((m) => m.userId === row.userId),
      )
      .map((row) => ({
        boardId: row.event.boardId,
        userId: row.userId,
        category: 'REMINDERS' as const,
        template: 'event-reminder-due',
        dedupeKey: `event-reminder:${row.event.id}:${row.remindAt.getTime()}:${row.userId}`,
        payload: {
          eventId: row.event.id,
          type: row.event.type,
          title: row.event.title,
          location: row.event.location,
          startsAt: row.event.startsAt.toISOString(),
          remindAt: row.remindAt.toISOString(),
        },
      }));

    await this.notifications.queue(this.prisma, inputs);
    await this.markQueued(due, (rows, remindAt) =>
      this.prisma.eventReminder.updateMany({
        where: {
          OR: rows.map((r) => ({ eventId: r.eventId, userId: r.userId })),
          remindAt,
        },
        data: { queuedFor: remindAt },
      }),
    );
    return inputs.length;
  }

  /**
   * Rows whose current `remindAt` has not been queued yet: never queued, or
   * queued for a time it has since been moved from. `queuedFor` is compared
   * against the row's own `remindAt` (a field reference). Prisma takes field
   * references in `lt`/`gt` but not in `not`, hence the pair; and the null
   * case is spelled out because `NULL < x` is not true in SQL.
   */
  private notYetQueued<Ref>(remindAt: Ref) {
    return {
      OR: [
        { queuedFor: null },
        { queuedFor: { lt: remindAt } },
        { queuedFor: { gt: remindAt } },
      ],
    };
  }

  /**
   * Marks rows as queued for the time they were read with. Grouped by that
   * time (most reminders in a run share the minute) and filtered on it, so a
   * reminder moved since it was read keeps its new time unmarked and still
   * fires. Runs after the queue write: if it fails, the next tick queues
   * again, which the dedupe key makes harmless.
   */
  private async markQueued<Row extends { remindAt: Date | null }>(
    rows: Row[],
    mark: (rows: Row[], remindAt: Date) => Promise<unknown>,
  ): Promise<void> {
    const byTime = new Map<number, Row[]>();
    for (const row of rows) {
      if (!row.remindAt) continue;
      const at = row.remindAt.getTime();
      byTime.set(at, [...(byTime.get(at) ?? []), row]);
    }
    for (const [at, group] of byTime) await mark(group, new Date(at));
  }
}

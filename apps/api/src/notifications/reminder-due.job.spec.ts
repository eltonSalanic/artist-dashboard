import type { Mock } from 'vitest';
import { ReminderDueJob } from './reminder-due.job.js';
import { NotificationsService } from './notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const NOW = new Date('2026-09-05T18:00:00.000Z');

const reminder = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'r1',
  boardId: 'b1',
  title: 'Load in at 4',
  notes: [] as { body: string }[],
  remindAt: new Date('2026-09-05T17:58:00.000Z'),
  done: false,
  archivedAt: null,
  ...overrides,
});

const taskReminder = (overrides: Partial<Record<string, unknown>> = {}) => ({
  userId: 'u1',
  remindAt: new Date('2026-09-05T17:59:00.000Z'),
  task: {
    id: 't1',
    boardId: 'b1',
    title: 'Send the rider',
    dueDate: null as Date | null,
    board: { memberships: [{ userId: 'u1' }, { userId: 'u2' }] },
  },
  ...overrides,
});

const eventReminder = (overrides: Partial<Record<string, unknown>> = {}) => ({
  userId: 'u1',
  remindAt: new Date('2026-09-05T17:59:00.000Z'),
  event: {
    id: 'e1',
    boardId: 'b1',
    type: 'SHOW',
    title: 'Bowery Ballroom',
    location: 'NYC',
    startsAt: new Date('2026-09-06T03:00:00.000Z'),
    board: { memberships: [{ userId: 'u1' }, { userId: 'u2' }] },
  },
  ...overrides,
});

function setup(
  rows: ReturnType<typeof reminder>[],
  members = ['u1', 'u2'],
  taskRows: ReturnType<typeof taskReminder>[] = [],
  eventRows: ReturnType<typeof eventReminder>[] = [],
) {
  const prisma = {
    reminder: { findMany: vi.fn().mockResolvedValue(rows) },
    taskReminder: { findMany: vi.fn().mockResolvedValue(taskRows) },
    eventReminder: { findMany: vi.fn().mockResolvedValue(eventRows) },
    membership: {
      findMany: vi
        .fn()
        .mockResolvedValue(members.map((userId) => ({ userId }))),
    },
    notificationDelivery: { createMany: vi.fn() },
  };
  const notifications = new NotificationsService(
    prisma as unknown as PrismaService,
  );
  const job = new ReminderDueJob(
    prisma as unknown as PrismaService,
    notifications,
  );
  return { job, prisma };
}

/** Queued push rows: who gets told and how often. */
const queuedRows = (prisma: {
  notificationDelivery: {
    createMany: Mock<
      (args: {
        data: { userId: string; dedupeKey: string; channel: string }[];
      }) => unknown
    >;
  };
}) =>
  prisma.notificationDelivery.createMany.mock.calls
    .flatMap(
      ([args]: [
        { data: { userId: string; dedupeKey: string; channel: string }[] },
      ]) => args.data,
    )
    .filter((row) => row.channel === 'PUSH');

describe('ReminderDueJob', () => {
  it('notifies every board member — reminders have no owner', async () => {
    const { job, prisma } = setup([reminder()]);

    await expect(job.run(NOW)).resolves.toBe(2);
    expect(queuedRows(prisma).map((r) => r.userId)).toEqual(['u1', 'u2']);
  });

  it('selects only reminders that are due, undone and unarchived', async () => {
    const { job, prisma } = setup([reminder()]);
    await job.run(NOW);

    const [args] = prisma.reminder.findMany.mock.calls[0] as [
      { where: { done: boolean; archivedAt: null; remindAt: { lte: Date } } },
    ];
    expect(args.where.done).toBe(false);
    expect(args.where.archivedAt).toBeNull();
    expect(args.where.remindAt.lte).toEqual(NOW);
  });

  it('ignores anything more than 24h overdue, so a first deploy does not fire the backlog', async () => {
    const { job, prisma } = setup([reminder()]);
    await job.run(NOW);

    const [args] = prisma.reminder.findMany.mock.calls[0] as [
      { where: { remindAt: { gte: Date } } },
    ];
    expect(NOW.getTime() - args.where.remindAt.gte.getTime()).toBe(
      24 * 60 * 60_000,
    );
  });

  // A null remindAt is a note, not an alarm — the range excludes it in SQL,
  // so the guarantee lives in the `where` above rather than in a filter here.
  it('keys on the reminder time, so the next tick over the same reminder is a no-op', async () => {
    const { job, prisma } = setup([reminder()]);

    await job.run(NOW);
    await job.run(new Date(NOW.getTime() + 5 * 60_000));

    const at = reminder().remindAt.getTime();
    const keys = queuedRows(prisma).map((r) => r.dedupeKey);
    expect(keys).toEqual([
      `reminder:r1:${at}:u1`,
      `reminder:r1:${at}:u2`,
      `reminder:r1:${at}:u1`,
      `reminder:r1:${at}:u2`,
    ]);
    // Identical keys — `queue()` writes with skipDuplicates, so the second run
    // adds no rows.
  });

  it('rescheduling a reminder notifies again', async () => {
    const { job, prisma } = setup([reminder()]);
    await job.run(NOW);
    prisma.reminder.findMany.mockResolvedValue([
      reminder({ remindAt: new Date('2026-09-05T17:59:00.000Z') }),
    ]);
    await job.run(NOW);

    const keys = new Set(queuedRows(prisma).map((r) => r.dedupeKey));
    expect(keys.size).toBe(4);
  });

  it('queues nothing when a board has no members', async () => {
    const { job, prisma } = setup([reminder()], []);

    await expect(job.run(NOW)).resolves.toBe(0);
    expect(prisma.notificationDelivery.createMany).not.toHaveBeenCalled();
  });

  it('never throws out of the tick', async () => {
    const { job, prisma } = setup([reminder()]);
    prisma.reminder.findMany.mockRejectedValue(new Error('db down'));

    await expect(job.tick()).resolves.toBeUndefined();
  });
});

describe('ReminderDueJob — "Remind me at" on a to-do', () => {
  it('pings only the person who set it, deep-linked to the task', async () => {
    const { job, prisma } = setup([], ['u1', 'u2'], [taskReminder()]);

    await expect(job.run(NOW)).resolves.toBe(1);
    const [args] = prisma.notificationDelivery.createMany.mock.calls[0] as [
      {
        data: {
          userId: string;
          template: string;
          payload: { taskId: string };
        }[];
      },
    ];
    expect(args.data.map((r) => r.userId)).toEqual(['u1']);
    expect(args.data[0].template).toBe('task-reminder-due');
    expect(args.data[0].payload.taskId).toBe('t1');
  });

  it('selects only due reminders on open, unarchived tasks', async () => {
    const { job, prisma } = setup([], ['u1'], []);
    await job.run(NOW);

    const [args] = prisma.taskReminder.findMany.mock.calls[0] as [
      {
        where: {
          remindAt: { lte: Date; gte: Date };
          task: { archivedAt: null; status: { isDone: boolean } };
        };
      },
    ];
    expect(args.where.remindAt.lte).toEqual(NOW);
    expect(NOW.getTime() - args.where.remindAt.gte.getTime()).toBe(
      24 * 60 * 60_000,
    );
    expect(args.where.task.archivedAt).toBeNull();
    expect(args.where.task.status.isDone).toBe(false);
  });

  it('skips someone who has left the band since setting it', async () => {
    const left = taskReminder({ userId: 'gone' });
    const { job, prisma } = setup([], ['u1'], [left]);

    await expect(job.run(NOW)).resolves.toBe(0);
    expect(prisma.notificationDelivery.createMany).not.toHaveBeenCalled();
  });

  it('keys on the reminder time, so a new time notifies again', async () => {
    const { job, prisma } = setup([], ['u1'], [taskReminder()]);
    await job.run(NOW);
    await job.run(NOW);
    prisma.taskReminder.findMany.mockResolvedValue([
      taskReminder({ remindAt: new Date('2026-09-05T17:59:30.000Z') }),
    ]);
    await job.run(NOW);

    const keys = new Set(queuedRows(prisma).map((r) => r.dedupeKey));
    expect(keys.size).toBe(2);
  });
});

describe('ReminderDueJob — "Remind me at" on an event', () => {
  it('pings only the person who set it, deep-linked to the event', async () => {
    const { job, prisma } = setup([], ['u1', 'u2'], [], [eventReminder()]);

    await expect(job.run(NOW)).resolves.toBe(1);
    const [args] = prisma.notificationDelivery.createMany.mock.calls[0] as [
      {
        data: {
          userId: string;
          template: string;
          payload: { eventId: string };
        }[];
      },
    ];
    expect(args.data.map((r) => r.userId)).toEqual(['u1']);
    expect(args.data[0].template).toBe('event-reminder-due');
    expect(args.data[0].payload.eventId).toBe('e1');
  });

  it('selects only due reminders on unarchived events', async () => {
    const { job, prisma } = setup([], ['u1'], [], []);
    await job.run(NOW);

    const [args] = prisma.eventReminder.findMany.mock.calls[0] as [
      { where: { remindAt: { lte: Date }; event: { archivedAt: null } } },
    ];
    expect(args.where.remindAt.lte).toEqual(NOW);
    expect(args.where.event.archivedAt).toBeNull();
  });

  it('skips someone who has left the band since setting it', async () => {
    const { job, prisma } = setup(
      [],
      ['u1'],
      [],
      [eventReminder({ userId: 'gone' })],
    );

    await expect(job.run(NOW)).resolves.toBe(0);
    expect(prisma.notificationDelivery.createMany).not.toHaveBeenCalled();
  });
});

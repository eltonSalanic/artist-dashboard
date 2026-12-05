import { DispatcherService, STALE_CLAIM_MS } from './dispatcher.service.js';
import { setErrorReporter } from '../common/error-reporter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NoopPushTransport } from './push/noop.push-transport.js';
import type { PushOutcome } from './push/push-transport.js';

type Row = Record<string, unknown> & { id: string; userId: string };

describe('DispatcherService', () => {
  const row = {
    id: 'd1',
    boardId: 'b1',
    userId: 'u1',
    category: 'MENTIONS' as const,
    channel: 'PUSH' as const,
    template: 'diagnostic',
    dedupeKey: 'mention:m1',
    payload: { note: 'hello' },
    status: 'SENDING' as const,
    attempts: 1,
    lastError: null,
    sendAfter: new Date(),
    claimedAt: new Date(),
    sentAt: null,
    createdAt: new Date('2026-12-05T10:00:00Z'),
  };

  const prisma = {
    $queryRaw: vi.fn(),
    notificationDelivery: {
      updateMany: vi.fn(),
      update: vi.fn(),
    },
    pushTicket: { createMany: vi.fn() },
    user: { findMany: vi.fn() },
    board: { findMany: vi.fn() },
    membership: { findMany: vi.fn() },
    notificationPreference: { findMany: vi.fn() },
    deviceToken: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  let pushTransport: NoopPushTransport;
  let service: DispatcherService;

  /** Makes the next claim return these rows, then the queue is empty. */
  const claimOnce = (...rows: Row[]) =>
    prisma.$queryRaw
      .mockReset()
      .mockResolvedValueOnce(rows)
      .mockResolvedValue([]);

  /** The SQL text of the first claim. */
  const claimSql = () =>
    (prisma.$queryRaw.mock.calls[0][0] as TemplateStringsArray).join('?');

  type Write = {
    where: { id?: string | { in: string[] } };
    data: { status?: string; sendAfter?: Date; lastError?: string | null };
  };

  /** Every status write, by row id, whether single or batched. */
  const writesFor = (id: string) =>
    [
      ...(prisma.notificationDelivery.update.mock.calls as [Write][]),
      ...(prisma.notificationDelivery.updateMany.mock.calls as [Write][]),
    ]
      .map(([args]) => args)
      .filter((args) =>
        typeof args.where.id === 'string'
          ? args.where.id === id
          : args.where.id?.in.includes(id),
      )
      .map((args) => args.data);

  /** The `data` of the last status write on the delivery row. */
  const lastUpdate = (id = 'd1') => {
    const writes = writesFor(id);
    return writes[writes.length - 1];
  };

  beforeEach(() => {
    vi.clearAllMocks();
    pushTransport = new NoopPushTransport();
    service = new DispatcherService(
      prisma as unknown as PrismaService,
      pushTransport,
    );

    claimOnce(row);
    // The stale sweep finds nothing unless a test says otherwise.
    prisma.notificationDelivery.updateMany.mockResolvedValue({ count: 0 });
    prisma.user.findMany.mockResolvedValue([{ id: 'u1' }, { id: 'u2' }]);
    prisma.board.findMany.mockResolvedValue([
      { id: 'b1', name: 'Neon Harbor', timezone: 'America/Los_Angeles' },
    ]);
    prisma.membership.findMany.mockResolvedValue([
      { boardId: 'b1', userId: 'u1' },
      { boardId: 'b1', userId: 'u2' },
    ]);
    prisma.notificationPreference.findMany.mockResolvedValue([]);
    prisma.deviceToken.findMany.mockResolvedValue([
      { userId: 'u1', token: 'tok-a' },
      { userId: 'u1', token: 'tok-b' },
      { userId: 'u2', token: 'tok-c' },
    ]);
    prisma.deviceToken.deleteMany.mockResolvedValue({ count: 0 });
    prisma.pushTicket.createMany.mockResolvedValue({ count: 0 });
  });

  it('sends to every device the recipient registered and marks it sent', async () => {
    expect(await service.drain()).toBe(1);

    expect(pushTransport.sent).toHaveLength(1);
    expect(pushTransport.sent[0].tokens).toEqual(['tok-a', 'tok-b']);
    expect(pushTransport.sent[0].title).toBe('Band Wall test');
    // The dedupe key becomes the collapse id, so a repeat replaces the first.
    expect(pushTransport.sent[0].idempotencyKey).toBe('mention:m1');
    expect(lastUpdate().status).toBe('SENT');
  });

  // One claim, five reads and one transport call for the whole batch, rather
  // than a round of each per row.
  it('sends a whole batch in one transport call', async () => {
    claimOnce(row, { ...row, id: 'd2', userId: 'u2', dedupeKey: 'mention:m2' });
    const sendBatch = vi.spyOn(pushTransport, 'sendBatch');

    expect(await service.drain()).toBe(2);

    expect(sendBatch).toHaveBeenCalledTimes(1);
    expect(sendBatch.mock.calls[0][0].map((p) => p.tokens)).toEqual([
      ['tok-a', 'tok-b'],
      ['tok-c'],
    ]);
    expect(prisma.deviceToken.findMany).toHaveBeenCalledTimes(1);
    expect(lastUpdate('d1').status).toBe('SENT');
    expect(lastUpdate('d2').status).toBe('SENT');
  });

  it('claims with SKIP LOCKED, so instances take different rows', async () => {
    await service.drain();

    expect(claimSql()).toMatch(/FOR UPDATE SKIP LOCKED/);
    expect(claimSql()).toMatch(/"status" = 'QUEUED'/);
  });

  it('keeps claiming until a batch comes back short', async () => {
    prisma.$queryRaw
      .mockReset()
      .mockResolvedValueOnce([row, { ...row, id: 'd2' }])
      .mockResolvedValueOnce([{ ...row, id: 'd3' }])
      .mockResolvedValue([]);

    expect(await service.drain(2)).toBe(3);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('stops after the batch limit and leaves the rest for the next tick', async () => {
    prisma.$queryRaw.mockReset().mockResolvedValue([row]);

    await service.drain(1, 3);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(3);
  });

  it('does nothing when the queue is empty', async () => {
    prisma.$queryRaw.mockReset().mockResolvedValue([]);

    expect(await service.drain()).toBe(0);
    expect(pushTransport.sent).toHaveLength(0);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  // Notification emails were retired; a row queued before then is let go.
  it('lets an old email row go instead of sending it', async () => {
    claimOnce({ ...row, channel: 'EMAIL' });

    await service.drain();

    expect(pushTransport.sent).toHaveLength(0);
    expect(lastUpdate().status).toBe('SUPPRESSED');
    expect(lastUpdate().lastError).toMatch(/retired/);
  });

  // The mute row is stored with channel EMAIL, from before notifications were
  // push only. It must still silence the push.
  it('suppresses when the category is muted', async () => {
    prisma.notificationPreference.findMany.mockResolvedValue([
      { boardId: 'b1', userId: 'u1', category: 'MENTIONS' },
    ]);

    await service.drain();

    expect(pushTransport.sent).toHaveLength(0);
    expect(lastUpdate().status).toBe('SUPPRESSED');
    expect(lastUpdate().lastError).toMatch(/muted/);
    const [args] = prisma.notificationPreference.findMany.mock.calls[0] as [
      { where: { channel: string; enabled: boolean } },
    ];
    expect(args.where.channel).toBe('EMAIL');
    expect(args.where.enabled).toBe(false);
  });

  it('mutes only the category that was muted', async () => {
    prisma.notificationPreference.findMany.mockResolvedValue([
      { boardId: 'b1', userId: 'u1', category: 'REMINDERS' },
    ]);

    await service.drain();

    expect(lastUpdate().status).toBe('SENT');
  });

  it('suppresses when the recipient has left the board', async () => {
    prisma.membership.findMany.mockResolvedValue([]);

    await service.drain();

    expect(pushTransport.sent).toHaveLength(0);
    expect(lastUpdate().status).toBe('SUPPRESSED');
  });

  // Nothing to deliver to. Suppressed rather than retried, because no amount
  // of waiting creates a device.
  it('suppresses when the recipient has no registered device', async () => {
    prisma.deviceToken.findMany.mockResolvedValue([]);

    await service.drain();

    expect(pushTransport.sent).toHaveLength(0);
    expect(lastUpdate().status).toBe('SUPPRESSED');
    expect(lastUpdate().lastError).toMatch(/no registered device/);
  });

  it('suppresses one row without holding up the rest of the batch', async () => {
    claimOnce(row, { ...row, id: 'd2', userId: 'u2' });
    prisma.membership.findMany.mockResolvedValue([
      { boardId: 'b1', userId: 'u2' },
    ]);

    await service.drain();

    expect(lastUpdate('d1').status).toBe('SUPPRESSED');
    expect(lastUpdate('d2').status).toBe('SENT');
  });

  it('requeues with backoff when the transport fails', async () => {
    vi.spyOn(pushTransport, 'sendBatch').mockResolvedValue([
      { error: 'expo down', invalidTokens: [], tickets: [] },
    ]);

    await service.drain();

    const data = lastUpdate();
    expect(data.status).toBe('QUEUED');
    expect(data.sendAfter?.getTime()).toBeGreaterThan(Date.now());
  });

  it('retries only the rows whose request failed', async () => {
    claimOnce(row, { ...row, id: 'd2', userId: 'u2' });
    vi.spyOn(pushTransport, 'sendBatch').mockResolvedValue([
      { error: 'expo down', invalidTokens: [], tickets: [] },
      { invalidTokens: [], tickets: [] },
    ]);

    expect(await service.drain()).toBe(1);

    expect(lastUpdate('d1').status).toBe('QUEUED');
    expect(lastUpdate('d2').status).toBe('SENT');
  });

  it('gives up once the backoff schedule is exhausted', async () => {
    claimOnce({ ...row, attempts: 5 });
    vi.spyOn(pushTransport, 'sendBatch').mockResolvedValue([
      { error: 'expo down', invalidTokens: [], tickets: [] },
    ]);

    await service.drain();

    expect(lastUpdate().status).toBe('FAILED');
  });

  it('fails a delivery naming a template that does not exist', async () => {
    claimOnce({ ...row, template: 'nope' });

    await service.drain();

    expect(pushTransport.sent).toHaveLength(0);
    expect(lastUpdate().status).toBe('QUEUED');
  });

  it('carries deep-link data so a tap lands somewhere specific', async () => {
    await service.drain();
    expect(pushTransport.sent[0].data).toEqual({
      boardId: 'b1',
      template: 'diagnostic',
    });
  });

  // Without the entity id a tap can only ever open the board root, which for
  // a mention is the one place the comment is not.
  it('passes the entity id through from the payload', async () => {
    claimOnce({
      ...row,
      template: 'comment-mention',
      payload: { taskId: 't7', excerpt: 'check the mix', actorName: 'Dana' },
    });

    await service.drain();

    expect(pushTransport.sent[0].data).toMatchObject({
      boardId: 'b1',
      taskId: 't7',
    });
  });

  // The payload is a render snapshot and can hold a comment excerpt or task
  // title. None of that belongs in a push payload the OS logs.
  it('passes through only whitelisted ids, not the whole payload', async () => {
    claimOnce({
      ...row,
      template: 'comment-mention',
      payload: { taskId: 't7', excerpt: 'check the mix', actorName: 'Dana' },
    });

    await service.drain();

    expect(pushTransport.sent[0].data).not.toHaveProperty('excerpt');
    expect(pushTransport.sent[0].data).not.toHaveProperty('actorName');
  });

  it('deletes tokens Expo reports as gone', async () => {
    vi.spyOn(pushTransport, 'sendBatch').mockResolvedValue([
      { invalidTokens: ['tok-b'], tickets: [] },
    ]);

    await service.drain();

    expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
      where: { token: { in: ['tok-b'] } },
    });
    // A dead token is not a delivery failure — the other device got it.
    expect(lastUpdate().status).toBe('SENT');
  });

  it('keeps the tickets Expo returned, for the receipt check', async () => {
    const outcome: PushOutcome = {
      invalidTokens: [],
      tickets: [{ id: 'T1', token: 'tok-a' }],
    };
    vi.spyOn(pushTransport, 'sendBatch').mockResolvedValue([outcome]);

    await service.drain();

    expect(prisma.pushTicket.createMany).toHaveBeenCalledWith({
      data: [{ id: 'T1', token: 'tok-a', deliveryId: 'd1' }],
      skipDuplicates: true,
    });
  });

  describe('kick', () => {
    it('never runs two drains at once on one instance', async () => {
      let release!: () => void;
      const drain = vi
        .spyOn(service, 'drain')
        .mockImplementationOnce(
          () => new Promise<number>((r) => (release = () => r(0))),
        )
        .mockResolvedValue(0);

      const first = service.kick();
      await service.kick();
      await service.kick();
      // Still inside the first drain: nothing else started.
      expect(drain).toHaveBeenCalledTimes(1);

      release();
      await first;
      // Kicked while busy, so it went round exactly once more.
      expect(drain).toHaveBeenCalledTimes(2);
    });

    it('never throws', async () => {
      setErrorReporter(() => {});
      vi.spyOn(service, 'drain').mockRejectedValue(new Error('db down'));

      await expect(service.kick()).resolves.toBeUndefined();
    });
  });

  describe('rows stuck in SENDING', () => {
    const reported: { error: unknown; context: Record<string, unknown> }[] = [];

    /** The updateMany calls the stale sweep made (the ones on SENDING rows). */
    const sweepCalls = () =>
      (
        prisma.notificationDelivery.updateMany.mock.calls as [
          {
            where: {
              status: string;
              claimedAt?: { lt: Date };
              attempts?: { gt: number };
            };
            data: { status: string; sendAfter?: Date };
          },
        ][]
      )
        .map(([args]) => args)
        .filter((args) => args.where.status === 'SENDING');

    beforeEach(() => {
      reported.length = 0;
      setErrorReporter((error, context) => reported.push({ error, context }));
    });
    afterEach(() => setErrorReporter(() => {}));

    it('stamps claimedAt when it claims a row', async () => {
      await service.drain();

      expect(claimSql()).toMatch(/"claimedAt" = now\(\)/);
    });

    it('only touches rows claimed longer ago than the stale window', async () => {
      const before = Date.now();
      await service.requeueStale();

      const calls = sweepCalls();
      expect(calls).toHaveLength(2);
      for (const call of calls) {
        const cutoff = call.where.claimedAt!.lt.getTime();
        expect(cutoff).toBeLessThanOrEqual(Date.now() - STALE_CLAIM_MS);
        expect(cutoff).toBeGreaterThanOrEqual(before - STALE_CLAIM_MS);
      }
    });

    it('puts abandoned rows back in the queue, due now', async () => {
      prisma.notificationDelivery.updateMany.mockImplementation(
        ({ where }: { where: { status: string; attempts?: unknown } }) =>
          Promise.resolve({
            count: where.status === 'SENDING' && !where.attempts ? 2 : 0,
          }),
      );

      expect(await service.requeueStale()).toBe(2);

      const requeue = sweepCalls().find((c) => c.data.status === 'QUEUED');
      expect(requeue?.where.attempts).toBeUndefined();
      expect(requeue?.data.sendAfter!.getTime()).toBeLessThanOrEqual(
        Date.now(),
      );
    });

    it('fails abandoned rows that have used every retry', async () => {
      await service.requeueStale();

      const fail = sweepCalls().find((c) => c.data.status === 'FAILED');
      // One first try plus one per backoff step.
      expect(fail?.where.attempts).toEqual({ gt: 4 });
      // Failed first, so the requeue that follows can't pick these rows up.
      expect(sweepCalls()[0].data.status).toBe('FAILED');
    });

    it('reports a requeue to the error reporter', async () => {
      prisma.notificationDelivery.updateMany.mockImplementation(
        ({ where }: { where: { status: string; attempts?: unknown } }) =>
          Promise.resolve({
            count: where.status !== 'SENDING' ? 1 : where.attempts ? 1 : 3,
          }),
      );

      await service.requeueStale();

      expect(reported).toHaveLength(1);
      expect(reported[0].context).toMatchObject({
        job: 'notification-dispatcher',
        requeued: 3,
        failed: 1,
      });
    });

    it('reports nothing when nothing is stuck', async () => {
      await service.drain();

      expect(reported).toHaveLength(0);
    });

    it('sweeps before it claims, so a requeued row can go out the same tick', async () => {
      await service.drain();

      expect(
        prisma.notificationDelivery.updateMany.mock.invocationCallOrder[1],
      ).toBeLessThan(prisma.$queryRaw.mock.invocationCallOrder[0]);
    });
  });
});

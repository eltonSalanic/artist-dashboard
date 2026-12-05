import { DispatcherService, STALE_CLAIM_MS } from './dispatcher.service.js';
import { setErrorReporter } from '../common/error-reporter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NoopPushTransport } from './push/noop.push-transport.js';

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
    createdAt: new Date(),
  };

  const prisma = {
    notificationDelivery: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    user: { findUnique: vi.fn() },
    board: { findUniqueOrThrow: vi.fn() },
    membership: { findUnique: vi.fn() },
    notificationPreference: { findUnique: vi.fn() },
    deviceToken: {
      findMany: vi.fn(),
      count: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  let pushTransport: NoopPushTransport;
  let service: DispatcherService;

  /** The `data` of the last status write on the delivery row. */
  const lastUpdate = (): {
    status?: string;
    sendAfter?: Date;
    lastError?: string | null;
  } => {
    const calls = prisma.notificationDelivery.update.mock.calls as [
      {
        data: { status?: string; sendAfter?: Date; lastError?: string | null };
      },
    ][];
    return calls[calls.length - 1][0].data;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    pushTransport = new NoopPushTransport();
    service = new DispatcherService(
      prisma as unknown as PrismaService,
      pushTransport,
    );

    prisma.notificationDelivery.findMany.mockResolvedValue([{ id: 'd1' }]);
    // Claims (status QUEUED) succeed; the stale sweep (status SENDING) finds
    // nothing unless a test says otherwise.
    prisma.notificationDelivery.updateMany.mockImplementation(
      ({ where }: { where: { status: string } }) =>
        Promise.resolve({ count: where.status === 'SENDING' ? 0 : 1 }),
    );
    prisma.notificationDelivery.findUnique.mockResolvedValue(row);
    prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
    prisma.board.findUniqueOrThrow.mockResolvedValue({
      name: 'Neon Harbor',
      timezone: 'America/Los_Angeles',
    });
    prisma.membership.findUnique.mockResolvedValue({ id: 'm1' });
    prisma.notificationPreference.findUnique.mockResolvedValue(null);
    prisma.deviceToken.count.mockResolvedValue(1);
    prisma.deviceToken.findMany.mockResolvedValue([
      { token: 'tok-a' },
      { token: 'tok-b' },
    ]);
    prisma.deviceToken.deleteMany.mockResolvedValue({ count: 0 });
  });

  it('sends to every device the recipient registered and marks it sent', async () => {
    expect(await service.drain()).toBe(1);

    expect(pushTransport.sent).toHaveLength(1);
    expect(pushTransport.sent[0].tokens).toEqual(['tok-a', 'tok-b']);
    expect(pushTransport.sent[0].title).toBe('Band Wall test');
    // The dedupe key doubles as the provider's idempotency key — that is what
    // covers a crash between a successful send and recording it.
    expect(pushTransport.sent[0].idempotencyKey).toBe('mention:m1');
    expect(lastUpdate().status).toBe('SENT');
  });

  it('skips a row another instance already claimed', async () => {
    prisma.notificationDelivery.updateMany.mockResolvedValue({ count: 0 });

    expect(await service.drain()).toBe(0);
    expect(pushTransport.sent).toHaveLength(0);
    expect(prisma.notificationDelivery.update).not.toHaveBeenCalled();
  });

  // Notification emails were retired; a row queued before then is let go.
  it('lets an old email row go instead of sending it', async () => {
    prisma.notificationDelivery.findUnique.mockResolvedValue({
      ...row,
      channel: 'EMAIL',
    });

    await service.drain();

    expect(pushTransport.sent).toHaveLength(0);
    expect(lastUpdate().status).toBe('SUPPRESSED');
    expect(lastUpdate().lastError).toMatch(/retired/);
  });

  // The mute row is stored with channel EMAIL, from before notifications were
  // push only. It must still silence the push.
  it('suppresses when the category is muted', async () => {
    prisma.notificationPreference.findUnique.mockResolvedValue({
      enabled: false,
    });

    await service.drain();

    expect(pushTransport.sent).toHaveLength(0);
    expect(lastUpdate().status).toBe('SUPPRESSED');
    expect(lastUpdate().lastError).toMatch(/muted/);
    const [args] = prisma.notificationPreference.findUnique.mock.calls[0] as [
      { where: { boardId_userId_category_channel: { channel: string } } },
    ];
    expect(args.where.boardId_userId_category_channel.channel).toBe('EMAIL');
  });

  it('suppresses when the recipient has left the board', async () => {
    prisma.membership.findUnique.mockResolvedValue(null);

    await service.drain();

    expect(pushTransport.sent).toHaveLength(0);
    expect(lastUpdate().status).toBe('SUPPRESSED');
  });

  // Nothing to deliver to. Suppressed rather than retried, because no amount
  // of waiting creates a device.
  it('suppresses when the recipient has no registered device', async () => {
    prisma.deviceToken.count.mockResolvedValue(0);

    await service.drain();

    expect(pushTransport.sent).toHaveLength(0);
    expect(lastUpdate().status).toBe('SUPPRESSED');
    expect(lastUpdate().lastError).toMatch(/no registered device/);
  });

  it('requeues with backoff when the transport fails', async () => {
    vi.spyOn(pushTransport, 'send').mockRejectedValue(new Error('expo down'));

    await service.drain();

    const data = lastUpdate();
    expect(data.status).toBe('QUEUED');
    expect(data.sendAfter?.getTime()).toBeGreaterThan(Date.now());
  });

  it('gives up once the backoff schedule is exhausted', async () => {
    prisma.notificationDelivery.findUnique.mockResolvedValue({
      ...row,
      attempts: 5,
    });
    vi.spyOn(pushTransport, 'send').mockRejectedValue(new Error('expo down'));

    await service.drain();

    expect(lastUpdate().status).toBe('FAILED');
  });

  it('fails a delivery naming a template that does not exist', async () => {
    prisma.notificationDelivery.findUnique.mockResolvedValue({
      ...row,
      template: 'nope',
    });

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
    prisma.notificationDelivery.findUnique.mockResolvedValue({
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
    prisma.notificationDelivery.findUnique.mockResolvedValue({
      ...row,
      template: 'comment-mention',
      payload: { taskId: 't7', excerpt: 'check the mix', actorName: 'Dana' },
    });

    await service.drain();

    expect(pushTransport.sent[0].data).not.toHaveProperty('excerpt');
    expect(pushTransport.sent[0].data).not.toHaveProperty('actorName');
  });

  it('deletes tokens Expo reports as gone', async () => {
    vi.spyOn(pushTransport, 'send').mockResolvedValue({
      invalidTokens: ['tok-b'],
    });

    await service.drain();

    expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
      where: { token: { in: ['tok-b'] } },
    });
    // A dead token is not a delivery failure — the other device got it.
    expect(lastUpdate().status).toBe('SENT');
  });

  // The device list is read after suppressionReason() has already checked it,
  // so an empty list here means a race. It must not be recorded as delivered.
  it('does not record SENT when the last device vanishes mid-flight', async () => {
    prisma.deviceToken.findMany.mockResolvedValue([]);

    await service.drain();

    expect(pushTransport.sent).toHaveLength(0);
    expect(lastUpdate().status).not.toBe('SENT');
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

      const claim = (
        prisma.notificationDelivery.updateMany.mock.calls as [
          { where: { status: string }; data: { claimedAt?: Date } },
        ][]
      ).find(([args]) => args.where.status === 'QUEUED');
      expect(claim?.[0].data.claimedAt).toBeInstanceOf(Date);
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

      const statuses = (
        prisma.notificationDelivery.updateMany.mock.calls as [
          { where: { status: string } },
        ][]
      ).map(([args]) => args.where.status);
      expect(statuses).toEqual(['SENDING', 'SENDING', 'QUEUED']);
      expect(
        prisma.notificationDelivery.updateMany.mock.invocationCallOrder[1],
      ).toBeLessThan(
        prisma.notificationDelivery.findMany.mock.invocationCallOrder[0],
      );
    });
  });
});

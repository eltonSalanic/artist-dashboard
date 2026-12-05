import {
  PushReceiptsJob,
  RECEIPT_DELAY_MS,
  RECEIPT_TTL_MS,
} from './push-receipts.job.js';
import { setErrorReporter } from '../common/error-reporter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NoopPushTransport } from './push/noop.push-transport.js';
import type { PushReceipt } from './push/push-transport.js';

const NOW = new Date('2026-12-05T12:00:00.000Z');

describe('PushReceiptsJob', () => {
  const ticket = (id: string, token = `tok-${id}`) => ({
    id,
    token,
    createdAt: new Date(NOW.getTime() - 20 * 60_000),
  });

  const prisma = {
    pushTicket: { findMany: vi.fn(), deleteMany: vi.fn() },
    deviceToken: { deleteMany: vi.fn() },
  };
  const reported: { error: unknown; context: Record<string, unknown> }[] = [];
  let transport: NoopPushTransport;
  let job: PushReceiptsJob;

  const receipts = (entries: Record<string, PushReceipt>) =>
    vi
      .spyOn(transport, 'getReceipts')
      .mockResolvedValue(new Map(Object.entries(entries)));

  beforeEach(() => {
    vi.clearAllMocks();
    reported.length = 0;
    setErrorReporter((error, context) => reported.push({ error, context }));
    transport = new NoopPushTransport();
    job = new PushReceiptsJob(prisma as unknown as PrismaService, transport);
    prisma.pushTicket.findMany
      .mockReset()
      .mockResolvedValueOnce([ticket('T1'), ticket('T2'), ticket('T3')])
      .mockResolvedValue([]);
    prisma.pushTicket.deleteMany.mockResolvedValue({ count: 0 });
    prisma.deviceToken.deleteMany.mockResolvedValue({ count: 0 });
  });
  afterEach(() => setErrorReporter(() => {}));

  it('only asks about tickets old enough to have a receipt', async () => {
    receipts({});
    await job.run(NOW);

    const [args] = prisma.pushTicket.findMany.mock.calls[0] as [
      { where: { createdAt: { lte: Date } } },
    ];
    expect(NOW.getTime() - args.where.createdAt.lte.getTime()).toBe(
      RECEIPT_DELAY_MS,
    );
  });

  it('prunes the device of a DeviceNotRegistered receipt', async () => {
    receipts({
      T1: { status: 'ok' },
      T2: { status: 'error', error: 'DeviceNotRegistered' },
    });

    await job.run(NOW);

    expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
      where: { token: { in: ['tok-T2'] } },
    });
  });

  it('deletes the tickets it read and keeps the ones without a receipt yet', async () => {
    receipts({
      T1: { status: 'ok' },
      T2: { status: 'error', error: 'DeviceNotRegistered' },
    });

    await expect(job.run(NOW)).resolves.toBe(2);

    expect(prisma.pushTicket.deleteMany).toHaveBeenLastCalledWith({
      where: { id: { in: ['T1', 'T2'] } },
    });
  });

  it('drops tickets older than Expo keeps receipts', async () => {
    receipts({});
    await job.run(NOW);

    const [args] = prisma.pushTicket.deleteMany.mock.calls[0] as [
      { where: { createdAt: { lt: Date } } },
    ];
    expect(NOW.getTime() - args.where.createdAt.lt.getTime()).toBe(
      RECEIPT_TTL_MS,
    );
  });

  // Errors that are not a dead device mean something is wrong for many sends
  // at once (credentials, payload size): one report, with counts.
  it('reports other receipt errors once per run, with counts', async () => {
    receipts({
      T1: { status: 'error', error: 'MessageTooBig' },
      T2: { status: 'error', error: 'MessageTooBig' },
      T3: { status: 'error', error: 'InvalidCredentials' },
    });

    await job.run(NOW);

    expect(reported).toHaveLength(1);
    expect(reported[0].context).toMatchObject({
      job: 'push-receipts',
      MessageTooBig: 2,
      InvalidCredentials: 1,
    });
    expect(prisma.deviceToken.deleteMany).not.toHaveBeenCalled();
  });

  it('reports nothing when every receipt is fine', async () => {
    receipts({ T1: { status: 'ok' } });
    await job.run(NOW);

    expect(reported).toHaveLength(0);
  });

  // Tickets stay for the next run, which asks again.
  it('never throws out of the tick when Expo is down', async () => {
    vi.spyOn(transport, 'getReceipts').mockRejectedValue(new Error('503'));

    await expect(job.tick()).resolves.toBeUndefined();
    expect(prisma.pushTicket.deleteMany).toHaveBeenCalledTimes(1); // expiry only
  });
});

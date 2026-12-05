import {
  NotificationCleanupJob,
  RETENTION_DAYS,
} from './notification-cleanup.job.js';
import { setErrorReporter } from '../common/error-reporter.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('NotificationCleanupJob', () => {
  const prisma = { $executeRaw: vi.fn() };
  let job: NotificationCleanupJob;

  const sql = (call = 0) =>
    (prisma.$executeRaw.mock.calls[call][0] as TemplateStringsArray).join('?');

  beforeEach(() => {
    vi.clearAllMocks();
    job = new NotificationCleanupJob(prisma as unknown as PrismaService);
  });

  // Queued and sending rows are still work to do, however old.
  it('deletes only finished rows past the retention window', async () => {
    prisma.$executeRaw.mockResolvedValue(3);

    await expect(job.run()).resolves.toBe(3);

    expect(sql()).toMatch(/"status" IN \('SENT', 'SUPPRESSED', 'FAILED'\)/);
    expect(sql()).toMatch(/make_interval\(days => \?\)/);
    expect(prisma.$executeRaw.mock.calls[0][1]).toBe(RETENTION_DAYS);
  });

  it('deletes in chunks until one comes back short', async () => {
    prisma.$executeRaw
      .mockResolvedValueOnce(5000)
      .mockResolvedValueOnce(5000)
      .mockResolvedValueOnce(12);

    await expect(job.run()).resolves.toBe(10_012);
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(3);
  });

  it('never throws out of the tick', async () => {
    setErrorReporter(() => {});
    prisma.$executeRaw.mockRejectedValue(new Error('db down'));

    await expect(job.tick()).resolves.toBeUndefined();
    setErrorReporter(() => {});
  });
});

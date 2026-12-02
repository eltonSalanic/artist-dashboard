import { ConflictException } from '@nestjs/common';
import { InvitesService } from './invites.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { InviteMailer } from './invite-mailer.service.js';

describe('InvitesService', () => {
  const prisma = {
    membership: { findFirst: vi.fn() },
    invite: {
      upsert: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      delete: vi.fn(),
    },
  };
  const mailer = { inviteByEmail: vi.fn() };
  const service = new InvitesService(
    prisma as unknown as PrismaService,
    mailer as unknown as InviteMailer,
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects inviting an existing board member', async () => {
    prisma.membership.findFirst.mockResolvedValue({ id: 'm1' });
    await expect(
      service.create('b1', 'admin1', { email: 'mike@band.com', role: 'USER' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(mailer.inviteByEmail).not.toHaveBeenCalled();
  });

  it('normalizes the email, upserts the invite, and sends the email', async () => {
    prisma.membership.findFirst.mockResolvedValue(null);
    prisma.invite.upsert.mockResolvedValue({
      id: 'i1',
      email: 'mike@band.com',
    });
    mailer.inviteByEmail.mockResolvedValue('sent');

    const result = await service.create('b1', 'admin1', {
      email: 'Mike@Band.com',
      role: 'USER',
    });

    expect(prisma.invite.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { boardId_email: { boardId: 'b1', email: 'mike@band.com' } },
      }),
    );
    expect(result.delivery).toBe('sent');
  });

  it('re-inviting resets a previous invite to PENDING with the new role', async () => {
    prisma.membership.findFirst.mockResolvedValue(null);
    prisma.invite.upsert.mockResolvedValue({ id: 'i1' });
    mailer.inviteByEmail.mockResolvedValue('already_registered');

    const result = await service.create('b1', 'admin1', {
      email: 'mike@band.com',
      role: 'ADMIN',
    });

    expect(prisma.invite.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { role: 'ADMIN', status: 'PENDING' },
      }),
    );
    expect(result.delivery).toBe('already_registered');
  });
});

import type { PrismaService } from '../prisma/prisma.service.js';
import type { Auth } from '../auth/auth.tokens.js';
import { InviteMailer } from './invite-mailer.service.js';

describe('InviteMailer', () => {
  const prisma = { authUser: { findUnique: vi.fn() } };
  const sendVerificationOTP = vi.fn();
  const auth = { api: { sendVerificationOTP } } as unknown as Auth;
  const mailer = new InviteMailer(prisma as unknown as PrismaService, auth);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mails a code to someone with no account', async () => {
    prisma.authUser.findUnique.mockResolvedValue(null);

    await expect(mailer.inviteByEmail('mia@band.com')).resolves.toBe('sent');
    expect(sendVerificationOTP).toHaveBeenCalledWith({
      body: { email: 'mia@band.com', type: 'sign-in' },
    });
  });

  it('mails a code to an account whose email is unverified', async () => {
    // Their invite only converts once the email is proven, which the code does.
    prisma.authUser.findUnique.mockResolvedValue({ emailVerified: false });

    await expect(mailer.inviteByEmail('mia@band.com')).resolves.toBe('sent');
    expect(sendVerificationOTP).toHaveBeenCalled();
  });

  it('sends nothing to a verified account', async () => {
    prisma.authUser.findUnique.mockResolvedValue({ emailVerified: true });

    await expect(mailer.inviteByEmail('mia@band.com')).resolves.toBe(
      'already_registered',
    );
    expect(sendVerificationOTP).not.toHaveBeenCalled();
  });

  it('says to wait when the address was just sent too many codes', async () => {
    prisma.authUser.findUnique.mockResolvedValue(null);
    sendVerificationOTP.mockRejectedValue(
      Object.assign(new Error('Too many'), {
        status: 'TOO_MANY_REQUESTS',
        body: { code: 'TOO_MANY_CODE_REQUESTS' },
      }),
    );

    await expect(mailer.inviteByEmail('mia@band.com')).rejects.toMatchObject({
      status: 429,
      response: { code: 'TOO_MANY_CODE_REQUESTS' },
    });
  });
});

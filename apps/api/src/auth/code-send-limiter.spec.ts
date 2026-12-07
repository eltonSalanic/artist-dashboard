import { ThrottlerStorageService } from '@nestjs/throttler';
import { CODE_LIMITS, CodeSendLimiter } from './code-send-limiter.js';

describe('CodeSendLimiter', () => {
  let storage: ThrottlerStorageService;
  const isUnverified = vi.fn<(email: string) => Promise<boolean>>();
  let limiter: CodeSendLimiter;

  beforeEach(() => {
    storage = new ThrottlerStorageService();
    isUnverified.mockReset().mockResolvedValue(false);
    limiter = new CodeSendLimiter(storage, isUnverified);
  });
  afterEach(() => storage.onApplicationShutdown());

  const ask = (
    ip: string | undefined,
    email: string,
    path = '/email-otp/send-verification-otp',
  ) => limiter.check({ path, email, ip });

  it('allows 5 code requests a minute from one IP and refuses the 6th', async () => {
    for (let i = 0; i < 5; i++) {
      // A different address each time, so only the per-IP limit is in play.
      await expect(ask('203.0.113.7', `fan${i}@band.com`)).resolves.toEqual({
        allowed: true,
      });
    }
    const sixth = await ask('203.0.113.7', 'fan5@band.com');
    expect(sixth.allowed).toBe(false);
    expect(sixth).toMatchObject({ retryAfterSeconds: 60 });
  });

  it('counts each visitor on their own', async () => {
    for (let i = 0; i < 5; i++) await ask('203.0.113.7', `fan${i}@band.com`);
    await expect(ask('198.51.100.2', 'other@band.com')).resolves.toEqual({
      allowed: true,
    });
  });

  it('caps one address at 5 codes per 10 minutes, whatever the IP', async () => {
    for (let i = 0; i < 5; i++) {
      await expect(ask(`198.51.100.${i}`, 'mia@band.com')).resolves.toEqual({
        allowed: true,
      });
    }
    const sixth = await ask('198.51.100.99', 'MIA@band.com ');
    expect(sixth).toEqual({
      allowed: false,
      retryAfterSeconds: CODE_LIMITS.perEmail.ttlMs / 1000,
    });
  });

  it('counts a server-side invite (no IP) against the address', async () => {
    for (let i = 0; i < 5; i++) await ask(undefined, 'mia@band.com');
    expect((await ask(undefined, 'mia@band.com')).allowed).toBe(false);
  });

  it('counts every code-sending route in one per-IP bucket', async () => {
    await ask('203.0.113.7', 'a@band.com', '/sign-up/email');
    await ask('203.0.113.7', 'b@band.com', '/sign-up/email');
    await ask('203.0.113.7', 'c@band.com', '/email-otp/send-verification-otp');
    await ask('203.0.113.7', 'd@band.com', '/send-verification-email');
    await ask('203.0.113.7', 'e@band.com', '/email-otp/request-password-reset');
    expect(
      (await ask('203.0.113.7', 'f@band.com', '/sign-up/email')).allowed,
    ).toBe(false);
  });

  it('never counts routes that send no email', async () => {
    for (let i = 0; i < 10; i++) {
      await expect(
        ask('203.0.113.7', 'mia@band.com', '/sign-in/email-otp'),
      ).resolves.toEqual({ allowed: true });
    }
  });

  it('leaves an ordinary sign-in alone', async () => {
    for (let i = 0; i < 10; i++) {
      await expect(
        ask('203.0.113.7', 'mia@band.com', '/sign-in/email'),
      ).resolves.toEqual({ allowed: true });
    }
    expect(isUnverified).toHaveBeenCalledWith('mia@band.com');
  });

  it('counts a sign-in that mails a fresh confirmation code', async () => {
    isUnverified.mockResolvedValue(true);
    for (let i = 0; i < 5; i++)
      await ask('203.0.113.7', 'mia@band.com', '/sign-in/email');
    expect(
      (await ask('203.0.113.7', 'mia@band.com', '/sign-in/email')).allowed,
    ).toBe(false);
  });
});

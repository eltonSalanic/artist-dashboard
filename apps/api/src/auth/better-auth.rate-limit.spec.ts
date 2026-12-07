import { ThrottlerStorageService } from '@nestjs/throttler';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { createAuth } from './better-auth.js';
import {
  CodeSendLimiter,
  TOO_MANY_CODE_REQUESTS,
} from './code-send-limiter.js';

/**
 * The real Better Auth handler, wired the way AuthModule wires it, so the
 * paths, the parsed body and the X-Real-IP header the limiter sees are the
 * ones a phone's request produces. The database is a stub that finds nothing:
 * the limiter answers the 6th request before Better Auth touches it.
 */
const emptyPrisma = new Proxy(
  {},
  {
    get: (_target, model) =>
      typeof model === 'string' && model.startsWith('$')
        ? async (fn: unknown) =>
            typeof fn === 'function' ? fn(emptyPrisma) : undefined
        : new Proxy(
            {},
            {
              get: (_m, method) => async (args?: { data?: unknown }) => {
                if (method === 'findMany') return [];
                if (method === 'count') return 0;
                if (method === 'create') return args?.data ?? {};
                return null;
              },
            },
          ),
  },
) as unknown as PrismaClient;

describe('Better Auth code-email limits', () => {
  let storage: ThrottlerStorageService;
  const sendInviteCode = vi.fn(async () => {});
  const sendVerifyEmailCode = vi.fn(async () => {});
  let auth: ReturnType<typeof createAuth>;

  beforeEach(() => {
    vi.clearAllMocks();
    storage = new ThrottlerStorageService();
    const limiter = new CodeSendLimiter(storage, async () => false);
    auth = createAuth({
      prisma: emptyPrisma,
      secret: 'test-secret-that-is-at-least-32-characters-long',
      baseURL: 'http://localhost:3001',
      trustedOrigins: ['http://localhost:3000'],
      sendInviteCode,
      sendVerifyEmailCode,
      limitCodeSends: (attempt) => limiter.check(attempt),
      apple: { bundleId: 'com.bandwall.app' },
      google: { clientIds: [] },
    });
  });
  afterEach(() => storage.onApplicationShutdown());

  const post = (path: string, body: unknown, ip = '203.0.113.7') =>
    auth.handler(
      new Request(`http://localhost:3001/api/auth${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-real-ip': ip },
        body: JSON.stringify(body),
      }),
    );

  it('answers the 6th code request in a minute from one IP with a 429', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await post('/email-otp/send-verification-otp', {
        email: `fan${i}@band.com`,
        type: 'email-verification',
      });
      expect(res.status).not.toBe(429);
    }
    const sixth = await post('/email-otp/send-verification-otp', {
      email: 'fan5@band.com',
      type: 'email-verification',
    });
    expect(sixth.status).toBe(429);
    expect(sixth.headers.get('retry-after')).toBe('60');
    await expect(sixth.json()).resolves.toMatchObject({
      code: TOO_MANY_CODE_REQUESTS,
    });

    // Someone else on another network is unaffected.
    const other = await post(
      '/email-otp/send-verification-otp',
      { email: 'other@band.com', type: 'email-verification' },
      '198.51.100.2',
    );
    expect(other.status).not.toBe(429);
  });

  it('answers the 6th sign-up in a minute from one IP with a 429', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await post('/sign-up/email', {
        email: `fan${i}@band.com`,
        password: 'correct-horse',
        name: 'Fan',
      });
      expect(res.status).not.toBe(429);
    }
    const sixth = await post('/sign-up/email', {
      email: 'fan5@band.com',
      password: 'correct-horse',
      name: 'Fan',
    });
    expect(sixth.status).toBe(429);
  });

  it('answers the 6th invite code for one address with a 429, even from new IPs', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await post(
        '/email-otp/send-verification-otp',
        { email: 'mia@band.com', type: 'sign-in' },
        `198.51.100.${i}`,
      );
      expect(res.status).not.toBe(429);
    }
    const sixth = await post(
      '/email-otp/send-verification-otp',
      { email: 'mia@band.com', type: 'sign-in' },
      '198.51.100.200',
    );
    expect(sixth.status).toBe(429);
  });

  it('applies the per-address cap to a server-side invite too', async () => {
    const invite = () =>
      auth.api.sendVerificationOTP({
        body: { email: 'mia@band.com', type: 'sign-in' },
      });
    for (let i = 0; i < 5; i++) await invite();
    await expect(invite()).rejects.toMatchObject({
      body: { code: TOO_MANY_CODE_REQUESTS },
    });
  });
});

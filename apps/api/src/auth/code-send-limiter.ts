import type { ThrottlerStorage } from '@nestjs/throttler';

/**
 * The public auth routes that can make the API email a code. Each one costs a
 * Resend send, so a script hammering them would run up the bill and burn the
 * sending domain's reputation.
 *
 * `/sign-in/email` only sends when the account exists and isn't verified yet
 * (Better Auth mails a fresh confirmation code); an ordinary sign-in is left
 * to Better Auth's own per-path limit and never counts here.
 */
export const CODE_SENDING_PATHS = new Set([
  '/sign-up/email',
  '/sign-in/email',
  '/email-otp/send-verification-otp',
  '/send-verification-email',
  '/email-otp/request-password-reset',
  '/forget-password/email-otp',
  '/request-password-reset',
]);

const MINUTE_MS = 60_000;

/** The error code that comes with the 429 when too many codes were asked for. */
export const TOO_MANY_CODE_REQUESTS = 'TOO_MANY_CODE_REQUESTS';

/**
 * How many code emails one visitor (IP) or one address may trigger. The 6th
 * in the window is refused with a 429. Generous for a person (sign up,
 * resend twice, mistype the email, try again) and tight for a script.
 *
 * Per address the window is longer: an attacker with many IPs can still
 * only send a given inbox 5 codes every 10 minutes.
 */
export const CODE_LIMITS = {
  perIp: { limit: 5, ttlMs: MINUTE_MS },
  perEmail: { limit: 5, ttlMs: 10 * MINUTE_MS },
} as const;

export interface CodeSendAttempt {
  path: string;
  /** From the request body; missing or not a string means nothing to count. */
  email: unknown;
  /** The visitor's address; undefined for a server-side call (an invite). */
  ip: string | undefined;
}

export type CodeSendVerdict =
  { allowed: true } | { allowed: false; retryAfterSeconds: number };

/**
 * Counts code emails per IP and per address in Nest's throttler storage, the
 * same in-memory store the global ThrottlerGuard uses (so it resets on a
 * deploy, and each API instance counts on its own; fine for one instance).
 */
export class CodeSendLimiter {
  constructor(
    private readonly storage: ThrottlerStorage,
    /** True when the address has an account whose email isn't confirmed. */
    private readonly isUnverified: (email: string) => Promise<boolean>,
  ) {}

  async check(attempt: CodeSendAttempt): Promise<CodeSendVerdict> {
    if (!CODE_SENDING_PATHS.has(attempt.path)) return { allowed: true };
    const email =
      typeof attempt.email === 'string'
        ? attempt.email.trim().toLowerCase()
        : undefined;

    if (attempt.path === '/sign-in/email') {
      if (!email || !(await this.isUnverified(email))) return { allowed: true };
    }

    if (attempt.ip) {
      const verdict = await this.hit(`ip:${attempt.ip}`, CODE_LIMITS.perIp);
      if (!verdict.allowed) return verdict;
    }
    if (email) {
      return this.hit(`email:${email}`, CODE_LIMITS.perEmail);
    }
    return { allowed: true };
  }

  private async hit(
    key: string,
    { limit, ttlMs }: { limit: number; ttlMs: number },
  ): Promise<CodeSendVerdict> {
    const record = await this.storage.increment(
      `auth-code:${key}`,
      ttlMs,
      limit,
      ttlMs,
      'auth-code',
    );
    if (!record.isBlocked) return { allowed: true };
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil(record.timeToBlockExpire)),
    };
  }
}

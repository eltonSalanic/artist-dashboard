import type { ThrottlerOptions } from '@nestjs/throttler';

/**
 * The global limit on every Nest route, per visitor IP (client-ip.ts).
 * Deliberately generous: the phone app fires a burst of queries when it opens
 * a board, and a band on one venue Wi-Fi shares an address. It is there to
 * stop a runaway script, not to shape normal use. 600 a minute is 10 a second
 * held for a whole minute.
 *
 * The tight limits on the code-sending auth routes live in
 * auth/code-send-limiter.ts, because Better Auth answers those routes outside
 * Nest's guards.
 */
export const GLOBAL_THROTTLE: ThrottlerOptions = {
  // 'default' is the name @SkipThrottle() skips when given no options.
  name: 'default',
  ttl: 60_000,
  limit: 600,
};

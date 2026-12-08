import { z } from 'zod';
import { parseAppEnv } from '@artist/shared';

/**
 * Checked once at boot by ConfigModule. A deploy missing a variable used to
 * start fine and fail later and quietly: invite emails redirecting to a dev
 * server. Now it refuses to start and says which variable is missing.
 *
 * Only what the app can't run without is required everywhere; the public URLs
 * are required only outside development, where the localhost fallbacks would
 * be wrong. Everything else passes through untouched.
 */
const LOG_LEVELS = ['error', 'warn', 'log', 'debug', 'verbose'] as const;
export type LogLevelSetting = (typeof LOG_LEVELS)[number];

const base = z
  .object({
    APP_ENV: z.enum(['development', 'staging', 'production']).optional(),
    LOG_LEVEL: z.enum(LOG_LEVELS).optional(),
    LOG_FORMAT: z.enum(['pretty', 'json']).optional(),
    DATABASE_URL: z.string().min(1),
    // Only the Prisma CLI reads DIRECT_URL (prisma.config.ts); listed so a
    // typo'd value is caught. Pool size per process (docs/database.md).
    DIRECT_URL: z.string().min(1).optional(),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).optional(),
    // Attachments live on Cloudflare R2 everywhere; local dev has its own
    // bucket (docs/storage.md). STORAGE_PROVIDER is gone: a leftover value is
    // ignored.
    R2_ACCOUNT_ID: z.string().min(1),
    R2_ACCESS_KEY_ID: z.string().min(1),
    R2_SECRET_ACCESS_KEY: z.string().min(1),
    R2_BUCKET: z.string().min(1),
    // Signs Better Auth's session tokens and codes. Rotating it signs everyone out.
    BETTER_AUTH_SECRET: z.string().min(32),
    WEB_URL: z.url().optional(),
    API_URL: z.url().optional(),
    // Pay what you want (docs/billing.md). BILLING_ENFORCED is gone: Band
    // Wall is free, and a leftover value is ignored.
    REVENUECAT_WEBHOOK_AUTH: z.string().min(16).optional(),
    REVENUECAT_SECRET_API_KEY: z.string().min(1).optional(),
  })
  .loose();

/** Thrown at boot; the logger prints just its message (config/logger.ts). */
export class InvalidEnvironmentError extends Error {
  override name = 'InvalidEnvironmentError';
}

export function validateEnv(raw: Record<string, unknown>) {
  // `LOG_LEVEL=` in a .env file means "unset", not "the empty level".
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== ''),
  );
  const result = base.safeParse(cleaned);
  const problems = result.success
    ? []
    : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);

  if (parseAppEnv(cleaned.APP_ENV as string | undefined) !== 'development') {
    for (const key of ['WEB_URL', 'API_URL'] as const) {
      if (!cleaned[key]) problems.push(`${key}: required when APP_ENV is set`);
    }
  }

  if (problems.length > 0) {
    throw new InvalidEnvironmentError(
      `Invalid environment:\n  ${problems.join('\n  ')}`,
    );
  }
  return raw;
}

/** Log levels at and above the given one, as Nest's logger wants them. */
export function logLevelsFrom(level: LogLevelSetting): LogLevelSetting[] {
  return LOG_LEVELS.slice(0, LOG_LEVELS.indexOf(level) + 1);
}

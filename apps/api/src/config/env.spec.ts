import { logLevelsFrom, validateEnv } from './env.js';

const minimal = {
  DATABASE_URL: 'postgres://x',
  R2_ACCOUNT_ID: 'acct',
  R2_ACCESS_KEY_ID: 'id',
  R2_SECRET_ACCESS_KEY: 'secret',
  R2_BUCKET: 'bandwall-attachments-dev',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('accepts a local dev setup without public URLs', () => {
    expect(() => validateEnv(minimal)).not.toThrow();
  });

  it('names every missing required variable', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL[\s\S]*R2_ACCOUNT_ID[\s\S]*R2_BUCKET/);
  });

  it('ignores a leftover STORAGE_PROVIDER', () => {
    expect(() =>
      validateEnv({ ...minimal, STORAGE_PROVIDER: 'supabase' }),
    ).not.toThrow();
  });

  it('accepts a pool size and rejects one that is not a whole number', () => {
    expect(() =>
      validateEnv({ ...minimal, DATABASE_POOL_MAX: '10' }),
    ).not.toThrow();
    expect(() => validateEnv({ ...minimal, DATABASE_POOL_MAX: '0' })).toThrow(
      /DATABASE_POOL_MAX/,
    );
    expect(() =>
      validateEnv({ ...minimal, DATABASE_POOL_MAX: 'lots' }),
    ).toThrow(/DATABASE_POOL_MAX/);
  });

  it('requires public URLs on staging and production', () => {
    expect(() => validateEnv({ ...minimal, APP_ENV: 'staging' })).toThrow(
      /WEB_URL[\s\S]*API_URL/,
    );
    expect(() =>
      validateEnv({
        ...minimal,
        APP_ENV: 'production',
        WEB_URL: 'https://bandwall.app',
        API_URL: 'https://api.bandwall.app',
      }),
    ).not.toThrow();
  });

  it('treats an empty value as unset', () => {
    expect(() => validateEnv({ ...minimal, LOG_LEVEL: '' })).not.toThrow();
  });

  it('rejects an unknown log level', () => {
    expect(() => validateEnv({ ...minimal, LOG_LEVEL: 'loud' })).toThrow(
      /LOG_LEVEL/,
    );
  });
});

describe('logLevelsFrom', () => {
  it('includes the level and everything more severe', () => {
    expect(logLevelsFrom('warn')).toEqual(['error', 'warn']);
    expect(logLevelsFrom('debug')).toEqual(['error', 'warn', 'log', 'debug']);
  });
});

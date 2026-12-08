import { PrismaPg } from '@prisma/adapter-pg';
import { Pool, type PoolClient } from 'pg';

/**
 * A `$transaction` pins one pg connection for its whole body, and Prisma 7's
 * query interpreter fans a single query's relation loads out concurrently — so
 * one `findUnique` with several `include`s puts three or more queries on that
 * one connection at once. pg copes by queueing them, but warns that it will
 * stop doing so in pg@9:
 *
 *   Calling client.query() when the client is already executing a query is
 *   deprecated and will be removed in pg@9.0.
 *
 * Queueing them ourselves is that "external async flow control mechanism": the
 * same FIFO order pg's internal queue would have produced, off the deprecated
 * path, and still correct once pg@9 drops the queue entirely.
 */
const serialized = new WeakSet<PoolClient>();

/** Exported for its unit test; the pool below is the only real caller. */
export function serializeQueries(client: PoolClient): void {
  // Pooled clients are handed out many times; patch each physical one once.
  if (serialized.has(client)) return;
  serialized.add(client);

  const original = client.query.bind(client) as (
    ...args: unknown[]
  ) => Promise<unknown>;
  let tail: Promise<unknown> = Promise.resolve();

  client.query = ((...args: unknown[]) => {
    // Callback form is pg's own `pool.query` path, which holds the client
    // exclusively for one query. Nothing to serialize against.
    if (typeof args[args.length - 1] === 'function') return original(...args);

    const result = tail.then(() => original(...args));
    // A rejected query must not poison the ones queued behind it.
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }) as typeof client.query;
}

/** pg's own default, and what the API runs with when DATABASE_POOL_MAX is unset. */
export const DEFAULT_POOL_MAX = 10;

/**
 * How many connections this process may hold at once. Each process (the API,
 * a later worker, a seed script) opens its own pool, so their sizes add up
 * against the database's connection limit (docs/database.md).
 */
export function poolMaxFrom(raw = process.env.DATABASE_POOL_MAX): number {
  if (raw === undefined || raw === '') return DEFAULT_POOL_MAX;
  const max = Number(raw);
  if (!Number.isInteger(max) || max < 1) {
    throw new Error(
      `DATABASE_POOL_MAX must be a whole number of 1 or more, got "${raw}"`,
    );
  }
  return max;
}

/**
 * The one place the app's Postgres pool is built — see the note above.
 *
 * DATABASE_URL is Postgres directly today, but may be a transaction pooler
 * (PgBouncer, Supavisor). That is safe because PrismaPg only names (and so
 * caches) a prepared statement when given a `statementNameGenerator`, and we
 * never give it one: every query goes out unnamed, which a transaction-mode
 * pooler can run on any server connection. Don't add one.
 */
export function createPgAdapter(
  connectionString = process.env.DATABASE_URL,
  max = poolMaxFrom(),
): PrismaPg {
  const pool = new Pool({ connectionString, max });
  pool.on('connect', serializeQueries);
  return new PrismaPg(pool);
}

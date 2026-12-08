# Database connections

How the API and the Prisma CLI reach Postgres, and what to set on each host.

Status: merged into `main` (2026-12-07). Staging runs on it since 2026-12-08:
`DATABASE_URL` on the transaction pooler (6543, `?pgbouncer=true`),
`DIRECT_URL` on the session pooler (5432) and `DATABASE_POOL_MAX=10`; the
pre-deploy migrations run over 5432 and the API's traffic goes to 6543. Prod
will start on this setup.

## Two connection strings

| Variable | Used by | Points at |
|---|---|---|
| `DATABASE_URL` | The running API, seed scripts (`createPgAdapter` in `apps/api/src/prisma/pg-adapter.ts`) | Supabase's **transaction pooler**, port **6543**, with `?pgbouncer=true` |
| `DIRECT_URL` | The Prisma CLI only: `migrate deploy`, `migrate dev`, `migrate status`, `db pull` (`apps/api/prisma.config.ts`) | A **session** connection, port **5432** |

On your Mac you don't need `DIRECT_URL`: the CLI falls back to `DATABASE_URL`,
which is the local database directly (`127.0.0.1:54322`).

### Why the API goes through the transaction pooler

In transaction mode Supavisor lends the API a real database connection for one
transaction at a time, then hands it to someone else. Many API processes can
share a small number of database connections, so a second API instance or a
worker doesn't run Postgres out of connections.

It only works if no query depends on state left on the connection. The one
that matters for Prisma is **prepared statements**. We're safe because
`PrismaPg` names (and caches) a prepared statement only when it is given a
`statementNameGenerator`, and we never give it one, so every query goes out
unnamed. Don't add one while `DATABASE_URL` is the transaction pooler.

`?pgbouncer=true` is what Supabase and Prisma's docs put on the pooled string.
Through the `pg` driver adapter it changes nothing (pg ignores it), but keep it:
it marks the string as the pooled one and is right if anything ever reads it
with Prisma's own engine.

### Why migrations need a session connection

`prisma migrate deploy` takes an advisory lock and runs DDL across several
statements on one connection. A transaction pooler can move it to another
connection mid-way, which fails with errors like
`prepared statement "s0" already exists`. So the CLI uses `DIRECT_URL`.

On Supabase there are two session connections. Use the **session pooler**
(the pooler host, port 5432) on Railway: the plain direct connection
(`db.<ref>.supabase.co`) is IPv6 only unless the project has the IPv4 add-on.

## Pool size: `DATABASE_POOL_MAX`

Each process opens its own `pg` pool. `DATABASE_POOL_MAX` caps how many
connections that pool holds (default 10, pg's own default). The API refuses to
start if it isn't a whole number of 1 or more.

| Process | Value |
|---|---|
| API (each instance) | 10 |
| A background worker, when there is one | 5 |
| Seed and test-push scripts | unset (10) |

These are connections to the **pooler**, not to Postgres. Supavisor's own
"Pool Size" (Supabase dashboard → Database → Connection pooling) decides how
many real Postgres connections they share. Keep the sum of every process's
`DATABASE_POOL_MAX` under the pooler's client limit for the project's compute
size, which the same page shows.

## What to set on a host

Copy both strings from Supabase → **Connect** (top of the project dashboard).

```
DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-<n>-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true
DIRECT_URL=postgresql://postgres.<ref>:<password>@aws-<n>-<region>.pooler.supabase.com:5432/postgres
DATABASE_POOL_MAX=10
```

The Railway pre-deploy command (`cd apps/api && npx prisma migrate deploy`)
doesn't change: it reads `DIRECT_URL` through `prisma.config.ts`.

### Moving an existing host over (staging)

Test on staging first. The order matters, because a `DATABASE_URL` on 6543
without `DIRECT_URL` would send migrations through the transaction pooler.

1. Deploy a commit that includes this change, with the variables unchanged
   (on staging this happens on its own when `main` is pushed).
   Nothing changes yet: `DIRECT_URL` is unset, so the CLI keeps using
   `DATABASE_URL`.
2. Add `DIRECT_URL` (session pooler, 5432) and `DATABASE_POOL_MAX=10`.
3. Change `DATABASE_URL` to the transaction pooler (6543, `?pgbouncer=true`).
4. Press **Deploy**. The pre-deploy `migrate deploy` should say there's
   nothing to apply (or apply what's pending) through `DIRECT_URL`.
5. Check: sign in on a `preview` build, open a band, create and edit a task,
   answer a poll, and leave the API idle for a few minutes so the reminder
   job runs. Railway's logs should show no `prepared statement` errors.

To roll back, set `DATABASE_URL` back to the old string and redeploy.
`DIRECT_URL` can stay.

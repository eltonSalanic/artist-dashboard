# Database connections

How the API and the Prisma CLI reach Postgres, and what to set on each host.

Status: staging and prod run on **Railway Postgres** since 2026-12-08
(services "Postgres Staging" and "Postgres Prod", Postgres 18, region sfo, next
to the API services in the Railway project "bandwall"). Staging moved off
Supabase that day, with its data copied over; prod started on Railway.
Supabase is no longer used on any hosted environment.

## One connection string

| Variable | Used by | Points at |
|---|---|---|
| `DATABASE_URL` | The running API, the Prisma CLI (`migrate deploy`, `migrate dev`, `migrate status`), seed scripts | Postgres directly. On Railway, the database's **private** URL (`*.railway.internal:5432`) |
| `DIRECT_URL` | The Prisma CLI only, when set (`apps/api/prisma.config.ts`) | Leave unset. It exists for a host whose `DATABASE_URL` is a transaction pooler; none is today |

On Railway the API's `DATABASE_URL` is a reference variable, so it follows
the database if its password or host ever changes:

```
DATABASE_URL=${{Postgres Prod.DATABASE_URL}}      # API Prod
DATABASE_URL=${{Postgres Staging.DATABASE_URL}}   # API Staging
DATABASE_POOL_MAX=10
```

The private network needs no TLS and no pooler: the API and the database are
in the same Railway project and region. The pre-deploy
`cd apps/api && npx prisma migrate deploy` runs inside Railway too, so it
reaches the private URL.

**Never point `DIRECT_URL` at another database.** The CLI prefers it over
`DATABASE_URL`, so a stale `DIRECT_URL` makes the pre-deploy migrate a
different database from the one the API reads.

### If a pooler comes back

`PrismaPg` only names (and caches) a prepared statement when it is given a
`statementNameGenerator`, and we never give it one, so every query goes out
unnamed and the API works through a transaction-mode pooler (PgBouncer,
Supavisor). Migrations don't: `migrate deploy` takes an advisory lock and runs
DDL across several statements on one connection. So with a transaction pooler
as `DATABASE_URL`, set `DIRECT_URL` to a session (direct) connection.

## Pool size: `DATABASE_POOL_MAX`

Each process opens its own `pg` pool. `DATABASE_POOL_MAX` caps how many
connections that pool holds (default 10, pg's own default). The API refuses to
start if it isn't a whole number of 1 or more.

| Process | Value |
|---|---|
| API (each instance) | 10 |
| A background worker, when there is one | 5 |
| Seed and test-push scripts | unset (10) |

Railway's Postgres allows 100 connections by default. Keep the sum of every
process's `DATABASE_POOL_MAX` well under it.

## On your Mac

`npm run db:up` starts Postgres 18 (the same major as Railway's) and Mailpit
from `docker-compose.yml`. The database is on `127.0.0.1:5434` (5432 is often
taken by a Postgres you already run), database `bandwall`, user and password
`postgres`:

```
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5434/bandwall
```

`prisma migrate dev` creates its shadow database on the same server.
`docker compose down -v` wipes the data for a fresh start.

## Reaching a hosted database from your Mac

The databases have no public endpoint. For a one-off job (a dump, a restore,
`psql`), add a TCP proxy to the database service (Railway → the database →
Settings → Networking → TCP Proxy, port 5432), use the host and port it shows
with the service's `PGUSER`/`PGPASSWORD`/`PGDATABASE` and `sslmode=require`,
then **delete the proxy** when done. Keep passwords out of the terminal's
output: build the URL in a script from `railway variable list --json`.

No `pg_dump` on the Mac? Run it from Docker with the same major version as the
server: `docker run --rm postgres:18 pg_dump …`.

## Backups

Railway's scheduled volume backups are a Pro plan feature, so prod is backed
up by its own cron job instead (since 2026-12-08):

- **"DB Backup Prod"**, a Railway cron service built from
  [infra/db-backup](../infra/db-backup) (Postgres 18 + rclone), runs daily at
  10:00 UTC. It `pg_dump`s "Postgres Prod" (custom format) and uploads it to
  the prod R2 bucket as `db-backups/prod/<UTC timestamp>.dump`, using API
  Prod's R2 keys through reference variables.
- A lifecycle rule on `bandwall-attachments-prod` deletes `db-backups/` objects
  after 30 days.
- The R2 token is limited to that one bucket, so `backup.sh` sets rclone's
  `no_check_bucket` (otherwise rclone tries to create the bucket and gets
  `403`).
- A failed run shows as a failed deployment on the service in Railway. The
  first run (2026-12-08) wrote a 131 KB dump.
- **Cost.** R2 storage is $0.015 per GB-month after the first 10 GB, which
  the attachments share; writes and deletes cost next to nothing. Thirty
  dumps of today's database are a few MB. At about 10 GB of data (roughly
  3 GB per compressed dump) the 30 copies would cost about $1.20 a month;
  keep fewer (say 14 daily plus weekly) if that ever matters. The cron
  service is billed only for the seconds it runs, well under a cent a month.
- Staging has no backups: its data is throwaway.

**Restoring.** Download a dump (Cloudflare dashboard → R2 → the bucket →
`db-backups/prod/`), then restore it into an empty database with
`pg_restore --no-owner --no-acl -d <url> <file>` through a temporary TCP proxy
(see above). To roll prod back in place, restore into a new Postgres service,
check it, then point API Prod's `DATABASE_URL` at it.

Take a manual dump before any migration that rewrites or deletes data
([release-workflow.md](release-workflow.md#migrations-are-the-risky-part)):
run "DB Backup Prod" from its Railway page (**Run now**).

## How staging moved off Supabase (2026-12-08)

For the record, and as the recipe if a database ever moves again:

1. Deploy the Postgres template into the project and rename it.
2. Dump the old database's `public` schema with `pg_dump -n public -Fc
   --no-owner --no-acl` (`_prisma_migrations` comes with it, so nothing is
   re-applied).
3. Restore into the new one with `pg_restore --no-owner --no-acl` through a
   temporary TCP proxy. The only expected error is `schema "public" already
   exists`. Compare row counts of `_prisma_migrations`, `User`, `Board` and
   `AuthUser` on both sides.
4. Set the API's `DATABASE_URL` to the reference variable, **delete
   `DIRECT_URL`**, redeploy. The pre-deploy migrate should apply nothing.
5. Delete the TCP proxy.

The Supabase-only migrations (`lock_down_data_api`, `import_supabase_users`)
check for Supabase's roles and `auth.users` first, so they do nothing on plain
Postgres and Prisma's shadow database.

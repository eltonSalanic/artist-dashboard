# `apps/api` — the Band Wall API

NestJS 11 + Prisma 7 (the `prisma-client` generator with the `@prisma/adapter-pg`
driver adapter). It owns the `public` schema, including Better Auth's `Auth*`
tables. Files go to Cloudflare R2 in every environment (a dev bucket locally),
and the local database is Postgres 18 from `docker-compose.yml`. Setup, commands and the migration rules are in the root
[README.md](../../README.md) and [CLAUDE.md](../../CLAUDE.md).

## Running it

```bash
cp .env.example .env     # BETTER_AUTH_SECRET + the dev R2 bucket's keys
npm run db:up            # from the repo root: Postgres + Mailpit
npm run dev              # watch mode on PORT (3001), or `npm run dev` from the repo root for api + web
```

[`src/config/env.ts`](src/config/env.ts) refuses to boot when a required
variable is missing, and outside development also requires `WEB_URL` and
`API_URL`. Every variable is described in [`.env.example`](.env.example).

## ES modules

The package is `"type": "module"` (since 2026-12-02), so ESM-only packages
such as `better-auth`, `expo-server-sdk` and `svix` import like any other.

- **Relative imports carry `.js`** (`import { X } from './x.js'`, a folder as
  `./dir/index.js`), as nodenext requires. `tsc --noEmit` fails on a missing one.
- **`nest build`** bundles with webpack ([`webpack.config.cjs`](webpack.config.cjs),
  `.cjs` because Nest's CLI `require()`s it) into an ES-module `dist/main.js`;
  `npm run start:prod` runs `node dist/main.js`. The bundle includes
  `@artist/shared`, which is TypeScript source.
- **Prisma** generates the client with `moduleFormat = "esm"`.
- **Scripts** in `prisma/` (`db:seed`, `db:seed:finances`, `push:test`) run with `tsx`. `@artist/shared` is a CommonJS package as
  far as Node is concerned, so a script imports it whole
  (`import shared from '@artist/shared'`) rather than by name.

## Layout

- **One module per feature** under `src/`: `tasks`, `statuses`, `events`,
  `show-statuses`, `goals`, `focus`, `reminders`, `calendar`, `notes`,
  `links`, `finances`, `polls`, `comments`, `mentions`, `attachments`,
  `activity`, `archive`, `layouts`, `boards`, `invites`, `users`,
  `notifications`, `billing`, `health`. Almost every route is board-scoped,
  `/boards/:boardId/<resource>`. `src/storage` is the R2 file store behind
  the `ObjectStorage` interface ([docs/storage.md](../../docs/storage.md)),
  `src/prisma` the Prisma service and `src/config` the env check and logger.
- **`src/auth`** runs sign-in: Better Auth mounted at `/api/auth` (users and
  sessions in the `Auth*` tables), and `SessionAuthGuard`, which checks the
  bearer session token on every route not marked `@Public()`. Invites mail a
  6-digit code through `src/invites/invite-code.mail.ts`. **`src/common`** holds the board
  role and user-boards guards, the Zod validation pipe, the global exception
  filter, the request-id middleware and log redaction (see
  [docs/error-handling.md](../../docs/error-handling.md)).
- **Permissions** come from the shared `can()` map in
  `packages/shared/src/permissions.ts`, never a hardcoded role check.
- **`prisma/`** holds the schema, migrations, the destructive demo seed
  (`npm run db:seed`) and the diagnostic push script (`npm run push:test`).

## Tests

```bash
npm test              # tsc --noEmit, then Vitest
npm run test:watch
npm run test:cov
```

Vitest units only, with Prisma mocked (see the `*.spec.ts` beside each service).
There are no e2e or supertest HTTP tests, by design. Vitest compiles the specs
with SWC (`unplugin-swc` in `vitest.config.ts`) because Nest's dependency
injection needs the decorator metadata esbuild doesn't emit. The `vi`,
`describe` and `expect` globals are on; Vitest calls a function returned from
`beforeEach` as a teardown, so give hooks a block body
(`beforeEach(() => { vi.clearAllMocks(); })`) rather than returning a mock.

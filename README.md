# Band Wall

A shared workspace for a band or artist to run the business side of making music: a customizable dashboard of tasks, goals, shows, rehearsals, reminders, and notes, scoped to a band (board) the whole group shares. One account can be in several bands.

npm-workspaces monorepo: NestJS API + Next.js web app + Expo mobile app + shared TypeScript packages, backed in development by Postgres 18 and Mailpit in Docker Compose (`docker-compose.yml`), with files on a dev Cloudflare R2 bucket. Sign-in is [Better Auth](https://www.better-auth.com), running inside the API. On staging and prod the API and its Postgres 18 database both run on Railway ([docs/database.md](docs/database.md)) and files go to Cloudflare R2; staging deploys itself on every push to `main`, prod (`api.bandwall.app`) on every push to the `release` branch ([docs/release-workflow.md](docs/release-workflow.md)).

```
apps/api            NestJS 11 + Prisma 7
apps/web            Next.js 16 (client-only; Next is used for routing/SEO metadata, not RSC)
apps/mobile         Expo 57 / React Native (in progress — see docs/mobile-app.md)
packages/shared     Zod DTOs, the permission map and layout logic, consumed as TS source
packages/api-client apiFetch + the React Query hooks, shared by web and mobile
docker-compose.yml  local stack: Postgres 18 (port 5434) + Mailpit (SMTP 1025, inbox 8025)
```

## What it does

- **Boards & membership** — email and password sign-in (a new account confirms its email with a 6-digit code first; plus Sign in with Apple and Continue with Google on the phone, see [docs/sign-in.md](docs/sign-in.md)), with invites arriving as an email with a link for the web and a 6-digit code for the phone; each board has ADMIN and USER roles. Anyone in more than one band switches between them with the band picker in the web header or the band list on the phone, and every item's detail view shows which band it belongs to. Admins invite members (by email), manage the board, change a member's role (on the phone: Settings, Members), and remove members (never the owner, who can only hand the band over or delete it); a single shared `can()` map (`packages/shared/src/permissions.ts`) is the source of truth for every permission, enforced server-side and mirrored in the UI. On the phone, You → Delete account deletes the account for good, once any band it owns with other people in it has been handed over or deleted ([docs/account-deletion.md](docs/account-deletion.md)).
- **Tasks** — statuses (customizable per board), priorities, due dates, assignees, nested subtasks, and per-task checklists. Members can only restatus tasks assigned to them; admins edit everything. Anyone can set a personal **"Remind me at"** time on a to-do or an event (phone app), which pings only them.
- **Planning** — goals (yearly/monthly/daily), events (shows, rehearsals, meetings), reminders, and per-period focus pins, all surfaced on a combined month **calendar** with type filters. On the phone the calendar spans every band you're in. An event has a venue name and, separately, an optional street address: lists and the calendar show the venue's name, and only the address opens a map (Apple Maps on iPhone, the maps app on Android, Google Maps on the web), from the underlined address in the Venue tile or the Directions button on the phone's show screen (the phone shows the name and address together in one Venue tile, and its event form edits them together in one Location tile). No address, no map.
- **Show statuses** — each show has a status (Hold, Details pending, Confirmed, Cancelled by default), and admins add their own steps, the same way as task statuses. Cancelled shows are struck through and left out of counts, and a past booked show reads as Played. On the phone a new show's status can be picked on its form (it starts in the first non-cancelled status otherwise). See [docs/plans/show-statuses.md](docs/plans/show-statuses.md).
- **Finances** — a band ledger in US dollars of income and expenses, with receipts, notes, built-in and the band's own expense and income categories, search, filters, CSV export and reports. A member is owed only for what they paid out of pocket, until an admin pays them back from the band fund (each expense says Owed back or Paid back, locks once paid back, and admins and the member are told by push and inbox). Each member has an overview of everything they paid, and removing a member offers to pay them back (`/finances` on web, the Finances widget on the phone). See [docs/finances.md](docs/finances.md).
- **Availability polls** (phone) — an admin asks the band if they're free on a day (Confirm Availability, Yes or No) or finds a day and time that works for everyone (Find Availability: a span of up to 31 days, and with Find Time on, the times each person is free). Pushes and inbox rows go to the people picked; the Availability card shows who has answered; Find polls show Recommended Meet Times (with a minimum-length slider) and a two-day heat map of everyone's availability. Admins nudge, close, and turn a poll into a rehearsal, meeting or show with the form filled in. See [docs/availability-polls.md](docs/availability-polls.md). People outside the band (fill-ins) can be asked too: they answer from a texted link, with no app or account. Under each event's title, **who can go**: a line of counts (can go, can't, pending) that opens a sheet of the band and fill-ins with a tick and a cross each, set by each person (admins set anyone), filled in from Confirm polls asked from the event.
- **Item details** — tasks, events, goals and reminders carry titled notes (formatted like band notes, below) and named web links. On the phone, the form for a new show, rehearsal or meeting has a Notes box, saved as its first note (titled "Notes").
- **Band notes** — the Notes widget is a ledger of the band's own titled notes, attached to no item: last edited first, searchable by title and text, readable by everyone and written by admins. Notes (band or item) take bold, italic, bullet and numbered lists and links, edited on the phone in a rich editor (TenTap) with a formatting bar and stored as a small Markdown subset; addresses typed in a note are tappable links too. See [docs/mobile-app.md](docs/mobile-app.md#notes-ledger).
- **Customizable dashboard** — a drag-and-drop widget grid (react-grid-layout). Each member arranges their own layout; admins set the board default; the phone has its own arrangement. Widgets: Focus, To-Dos, My Tasks, Goals, Shows, Next Rehearsals, Next Meetings, Reminders, Activity, Finances, Availability (phone only for now), and Notes (the band's notes ledger). Board palettes set the widget colours.
- **Home screen widgets** — 13 widgets for the iPhone (home and lock screen) and Android: Next show, Up next, My tasks, Reminders, Focus, Goals, Band money, Activity, Inbox, Band notes, Band at a glance, Next rehearsal and Mascot. They show the band you last opened in its colours, with your mascot standing in the corner of the large ones. See [docs/home-widgets.md](docs/home-widgets.md).
- **Collaboration** — comments with @mentions (and a persistent mentions notification indicator), file attachments via signed URLs (a private Cloudflare R2 bucket per environment, local dev included; see [docs/storage.md](docs/storage.md)), and a boardwide activity feed logging every meaningful change.
- **In-app help** — the phone explains the rules where they matter: a one-time card telling you your role, (i) sheets on roles and finances, a "How Band Wall works" page on the You tab, and blocked screens that name the admins to ask. The words live beside the permission map in `packages/shared/src/help.ts`. See [docs/in-app-help.md](docs/in-app-help.md).
- **Rate limits** — a generous per-visitor limit on the whole API, and a tight one on the routes that email a code (5 a minute per visitor, 5 per 10 minutes per address) so nobody can run up the email bill. Visitors are told apart by Railway's `X-Real-IP` header. See [docs/rate-limits.md](docs/rate-limits.md).
- **Notifications** — push to the phone app, with a mute setting per category per band. The only email the app sends is account mail (invites, sign-up codes) via Resend, or Mailpit in dev. See [docs/notifications.md](docs/notifications.md).
- **Mascots** — the phone app's two characters, dez and bunz, as looping Lottie animations, sitting out empty lists under hand-lettered lines ("NO GIGS YET."), cheering on "You're live" and "You're in", leaning on the logo at sign-in, playing along with the "Just kidding" welcome, wearing a crown on the Support sheet, and on the error screens. Each phone picks its mascot on the You tab. See [apps/mobile/README.md](apps/mobile/README.md#mascots).
- **Archive** — archived items can be restored or deleted for good from the Archive page.
- **Pay what you want** — Band Wall is free: no paywall, no locked bands, start as many as you like. On the phone, You → Support Band Wall opens a sheet to tip once ($3–$100) or support monthly ($5–$50) through RevenueCat in-app purchase. Supporters get their name in gold with a passing shine (monthly ones a small gold heart on their avatar too), a "Your support" history of what they've paid, and an optional spot on the Thanks list on the home page. A once-per-person "Just kidding" welcome introduces it. Owners can still hand a band over or delete it. See [docs/billing.md](docs/billing.md).

## Prerequisites

- **Node 24+** and npm 11+
- **Docker Desktop** — Postgres and Mailpit run in containers (`docker-compose.yml`), so the daemon must be running before anything else
- **The dev R2 bucket's keys** — files go to Cloudflare R2 even locally (bucket `bandwall-attachments-dev`, see [docs/storage.md](docs/storage.md))

## First-time setup

```bash
npm install
```

Ensure env variables are in place. See the example files — copy `apps/api/.env.example` to `apps/api/.env` and `apps/web/.env.example` to `apps/web/.env.local`, then fill in the values (`BETTER_AUTH_SECRET` is any 32+ random characters, e.g. `openssl rand -base64 32`; the `R2_*` variables are the dev bucket's token). For the phone app, copy `apps/mobile/.env.example` to `apps/mobile/.env`; see [apps/mobile/README.md](apps/mobile/README.md). `APP_ENV`, `LOG_LEVEL` and the Sentry DSNs are optional locally; [docs/error-handling.md](docs/error-handling.md) explains them. Apple and Google sign-in need `GOOGLE_CLIENT_IDS` in the API and the `EXPO_PUBLIC_GOOGLE_*` client IDs in the phone's env, see [docs/sign-in.md](docs/sign-in.md). The billing variables (`REVENUECAT_WEBHOOK_AUTH`, `REVENUECAT_SECRET_API_KEY` and the phone's RevenueCat SDK keys) are optional too; [docs/billing.md](docs/billing.md) lists them per environment.

Then apply the schema:

```bash
npm run db:up      # Postgres 18 + Mailpit (docker compose up -d --wait)
cd apps/api && npx prisma migrate deploy && npx prisma generate
```

To keep the data from the old local Supabase stack, copy its `public` schema
across once, while both are running (the dump carries `_prisma_migrations`, so
skip `migrate deploy` afterwards):

```bash
docker compose exec -T db pg_dump "postgresql://postgres:postgres@host.docker.internal:54322/postgres" \
  --schema=public --no-owner --no-privileges -Fc -f /tmp/local.dump
docker compose exec -T db pg_restore -U postgres -d bandwall --no-owner --no-privileges /tmp/local.dump
```

`pg_restore` reports one ignored error (`schema "public" already exists`); that
is expected. Then `npx supabase stop` for good.

## Running day to day

Start Docker Desktop first, then:

```bash
npm run db:up      # idempotent; safe to run when already up
npm run dev        # concurrently runs api (3001) and web (3000)
npm run db:down    # stops the containers; the data stays in the db volume
```

`docker compose down -v` wipes the local database for a fresh start.

### Logging in

Sign in on `/login` with an email and password, or create an account there (`/login?mode=signup`, where the landing page's Create account goes). A new account confirms its email with the 6-digit code mailed to it (in Mailpit locally), then names its band and picks its colour next, and the band opens: see [docs/onboarding.md](docs/onboarding.md). Invites arrive in **Mailpit** at http://localhost:8025 (no real mail is sent): the link signs the invited person in on the web and asks for a password, or they enter the email's 6-digit code under "Join with an invite code" on the phone. Codes last an hour and work once. Accounts made before the switch to Better Auth keep their passwords (they were imported). Both apps sign in through the shared `AuthClient` (`packages/api-client/src/auth`), backed by Better Auth in the API at `/api/auth`; sessions last 30 days and extend while used. First login calls `POST /me/bootstrap`, which creates the user, and activates any email-matched invites once the email is verified (entering the sign-up code or signing in with an invite code verifies it). With no band yet you land on "You haven't joined any bands yet", where Create A Band sets one up with default task statuses, show statuses and layout.

## Database changes

```bash
cd apps/api
npx prisma migrate dev --name <change_name>   # create + apply a migration
npx prisma migrate status                     # check for drift
npx prisma studio                             # browse data
```

The CLI and the API share `DATABASE_URL` everywhere. Staging and prod run on Railway Postgres: see [docs/database.md](docs/database.md).

`npx prisma generate` regenerates the client into `apps/api/generated/prisma` (gitignored) — rerun it after pulling schema changes.

### Demo data

```bash
npm run db:seed -w apps/api
```

Fills a board with rich, lived-in demo data — synthetic bandmates, tasks across every status with checklists and subtasks, goals, shows in every show status (plus a custom "Advanced" one), rehearsals and meetings, reminders, a finance ledger, comments with a mention, and a full activity feed.

The seed targets a real account so you land on the data when you log in. By default it looks for `elton.salanic@gmail.com`; point it at your own account with `DEMO_OWNER_EMAIL=you@example.com npm run db:seed -w apps/api` (log in once first so the user and their board exist). It then **fills that user's existing board** (renaming it "Neon Harbor") rather than creating a second board they'd never see. If no matching account exists, it builds a standalone synthetic board instead.

It's **idempotent but destructive to that board's content**: each run wipes the board's tasks/goals/events/reminders/focus/comments/activity/band notes/finances (memberships, task and show statuses, and personal layouts are preserved) and repopulates — so reseed freely, but don't point it at a board holding real data you care about.

### Finance test band

```bash
npm run db:seed:finances -w apps/api
```

Builds a separate band, "Velvet Static", with five accounts you can actually log in as (unlike the demo seed's bandmates): two admins and three members, each in this band only. It holds about three months of money, with an expected fee not yet received and expenses both owed back and paid back. The logins and their shared test password are printed when it runs and listed at the top of `apps/api/prisma/seed-finances.ts`. Each run deletes and rebuilds only that band; nothing else is touched. More in [docs/finances.md](docs/finances.md#test-data).

## Tests

```bash
npm test                  # shared + api-client + api + web + mobile
npm test -w packages/shared       # typecheck + Jest units
npm test -w packages/api-client   # typecheck (DOM-free) + Jest units
npm test -w apps/api      # typecheck + Vitest unit tests (no e2e/supertest by design)
npm test -w apps/web
npm test -w apps/mobile   # typecheck + Jest units
```

Lint with `npm run lint -w apps/api` / `-w apps/web` / `-w apps/mobile`. What a person has to click through per phase and feature lives on its Testing card on the [Band Board](https://trello.com/b/xsGE7BMR/band-board) in Trello.

## Troubleshooting

**Everything fails to load and the API logs Prisma connection errors.** Docker isn't running, so Postgres is down. Start Docker Desktop, then `npm run db:up`.

**Uploads or previews fail locally.** Files go to the dev R2 bucket, so the API needs the four `R2_*` variables (it refuses to start without them) and the bucket's CORS must allow `http://localhost:3000` for the web app ([docs/storage.md](docs/storage.md)).

**API returns 404 for a route you expect.** Almost all routes are board-scoped as `/boards/:boardId/<resource>` (tasks, events, goals, focus, reminders, calendar, finances, show-statuses, notes, links and so on). The root routes are `/health`, `/boards` (your bands, and creating one), `/me` (and `/me/devices`, `/me/support`), `/supporters/thanks`, the cross-band `/calendar` and `/mentions`, `/webhooks/resend` and `/billing/revenuecat/webhook`. A guarded route hit without a token returns **401**, not 404 — so a 404 means the path is wrong, not that auth failed.

**Invite link says "Link expired" straight away.** The code in the link works once and lasts an hour; opening the same link twice (or after an hour) shows this. Invite the person again for a fresh code. If no invite email reaches Mailpit at all, check the API log for `Invite email failed`.

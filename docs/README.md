# Band Wall — Feature Documentation

Reference docs for *what the product does* and the rules behind it, one file per
feature area. This is the behavioural spec: what fires when, who can do what,
and which edge cases were decided deliberately.

For the module map and stack overview read the root [README.md](../README.md);
for build conventions and skills read [CLAUDE.md](../CLAUDE.md). Those describe
*how we build*. These describe *what we built*.

## Conventions for this directory

- **One file per feature area**, named after the area (`notifications.md`,
  `permissions.md`). Cross-link rather than repeat.
- **Document decisions, not code.** If a reader can get it from the type
  signature, leave it out. If someone would reasonably ask "why does it do
  that?", write it down.
- **Mark what isn't built yet.** A spec written ahead of the code is useful; a
  spec that silently lies about what ships is not. Use a status line.
- **Keep the trigger/permission tables authoritative.** When behaviour changes,
  the table changes in the same PR.

## Contents

| Area | Status |
|---|---|
| [Plans](plans/README.md) — implementation plans, kept in the repo and openable in Obsidian, with Trello links | Live — show statuses complete, tours in draft |
| [Notifications](notifications.md) — every trigger, recipient, channel, and suppression rule | Push only (notification emails removed 2026-11-23); account email still sent. Batched sends, receipt checks and history cleanup since 2026-12-05 |
| [Mobile app](mobile-app.md) — the Expo/React Native app: phase tracker, navigation design, locked decisions | In progress — P0–P13 and P17 done; P14 and P18 not started |
| [Release workflow](release-workflow.md) — dev → staging → prod, EAS builds and updates, TestFlight and Play beta, migrations | Staging API live (`staging-api.bandwall.app`) on Railway, deploying itself on every push to `main` that touches the API; prod API (`api.bandwall.app`) live and smoke-tested, deploying from `release`, with nightly backups and webhooks; both on Railway Postgres; `preview` builds install on phone and Simulator; web hosting, EAS Update and store submission not set up yet (2026-12-08) |
| [Database connections](database.md) — Railway Postgres on staging and prod, `DATABASE_URL`, `DATABASE_POOL_MAX`, reaching a hosted database, backups, moving a database | Staging moved off Supabase to Railway Postgres and prod started there (2026-12-08); prod backed up nightly to R2 |
| [Environments](environments.md) — what `APP_ENV` and `NODE_ENV` change in the API, web and phone apps, with the code that reads them | Checked against the code 2026-12-13 |
| [Rate limits](rate-limits.md) — the global per-visitor limit, the per-IP and per-address cap on code emails, telling visitors apart behind Railway's proxy | Merged into `main` and on staging (2026-12-07); the staging check of X-Real-IP is still to do |
| [Error handling and logging](error-handling.md) — error shape, user-facing copy, dev vs staging/prod logs, Sentry | Built; Sentry on for the staging and prod APIs and `preview` phone builds, not yet for the `production` phone build or the web app |
| [Onboarding](onboarding.md) — the first run on phone and web: welcome, account, naming the band, "You're live", the setup checklist, joining with an invite | Merged into `main` (2026-11-02); the sign-up email code merged 2026-11-10; the paywall step removed when Band Wall became free (2026-12-03) |
| [In-app help](in-app-help.md) — the role card on the hub, the (i) sheets, the help page, copy that says who to ask, and changing a member's role | Built on the phone and merged into `main` (2026-11-11); no help UI on web yet |
| [Sign in with Apple and Google](sign-in.md) — the phone's native Apple and Google sheets, ID tokens checked by the API, linking to an existing account, setup | Merged into `main` (2026-11-11); needs Google client IDs and a new dev build to test |
| [Deleting your account](account-deletion.md) — You → Delete account, `DELETE /me`, the hand-over-first rule for shared bands, Former member, monthly support in the store | Merged into `main` (2026-11-12), phone only; Apple token revocation still a TODO |
| [Billing — pay what you want](billing.md) — Band Wall is free; one-time tips and monthly support through RevenueCat, the Support sheet, "Just kidding" welcome, supporters (gold name with a shine, monthly heart, Your support history, Thanks list), webhook mapping, env vars, account setup | Merged into `main` (2026-12-04) and on staging; a real purchase needs the App Store products and the RevenueCat `support` offering |
| [File storage](storage.md) — where attachments live, the `ObjectStorage` interface, R2 in every environment (local dev on a dev bucket), size caps per file type, R2 setup | Done: interface, caps, compression and thumbnails on `main`; staging stores files on R2; CORS on staging and prod to add; copying existing files not needed yet |
| Permissions — the `can()` map, role matrix, and where each action is enforced | Not yet written |
| Tasks — statuses, subtasks, assignees, checklists, ordering | Not yet written |
| Planning — goals, events, reminders, focus pins, calendar | Not yet written |
| Dashboard — the widget grid, personal vs. default layouts, the widget registry | Not yet written |
| Comments & attachments — markdown, mentions, the signed-URL upload flow | Not yet written |
| Archive — the two-tier archive/delete model and its cascade rules | Not yet written |
| Board appearance — palettes and per-widget colour slots | Not yet written |
| [Home screen widgets](home-widgets.md) — 13 iPhone and Android widgets in the band's colours, how the app feeds them, the corner mascot, what needs a rebuild | Built and tested on an iPhone dev build (2026-12-01); EAS app group setup still to do |
| [Finances](finances.md) — ledger, paying members back, member overview, search, removing a member, custom expense and income categories, USD only | Built on web and phone, all merged into `main`: paybacks, the member overview, All entries, and custom expense and income categories (the phone adds them, 2026-12-01) |
| Show statuses — per-band show steps, categories, cancelled filtering | Not yet written; see the [plan](plans/show-statuses.md) |
| Links on items — named web links on tasks, events, goals and reminders | Not yet written |
| [Availability polls](availability-polls.md) — admins ask the band if they're free on a day (Confirm) or find a day and time that works (Find): the hub card, answering, Recommended Meet Times, the heat map, nudges, fill-ins by link, making the event, who can go on an event | Merged into `main` (2026-12-07) and on staging, phone only |

# Release workflow: dev, staging and beta

> **Status:** staging API live at `https://staging-api.bandwall.app` and the
> `preview` build installs on a registered iPhone and in the Simulator
> (2026-11-16). Staging deploys itself on every push to `main` that touches the
> API, stores files on Cloudflare R2, and has pay what you want, rate limits and
> availability polls (2026-12-08). The `preview` build is its own app, "Band
> Wall (Staging)" (`com.bandwall.app.staging`), so it sits beside prod. Both
> APIs run on Railway Postgres (2026-12-08). The prod API ("API Prod",
> `https://api.bandwall.app`) is live and smoke-tested (2026-12-08): it deploys
> from the `release` branch, its database is backed up nightly to R2, and the
> RevenueCat and Resend webhooks point at it. The `production` phone build,
> the web app, EAS Update, store submission and the beta groups are not set up
> yet. See
> [What exists and what's left](#what-exists-and-whats-left).

How a change gets from this Mac to the bands using Band Wall, once friends are
beta testing. Covers the phone app (EAS Build, EAS Update, TestFlight, Google
Play), the API and web deploys they depend on, and database migrations. The
store-builds phase is [P14 in docs/mobile-app.md](mobile-app.md#p14--store-builds).

## Three environments, one beta

**Staging is an environment; beta is a group of people.** Don't mix them up.

| | Dev | Staging | Prod |
|---|---|---|---|
| What it is | Your Mac: local API, Postgres + Mailpit (Docker Compose), Metro, the dev R2 bucket | Deployed API + web + database, a copy of prod | The real API + web + database, with backups |
| Who uses it | You | You and test accounts only | Beta testers now, everyone later |
| Phone app | Dev client (`development` profile) | `preview` build | `production` build |
| Data | Seed / demo data | Throwaway test data | Real bands — never reset |

**Beta builds point at prod.** Your friends' bands are real, so their data
lives in the environment you keep and back up. Staging stays yours, for
checking a release before it reaches them. Going public on the stores later
means promoting the same prod build, not switching environments.

## Phone builds (EAS Build profiles)

[`apps/mobile/eas.json`](../apps/mobile/eas.json) has three profiles. Each is a
separate install with its own purpose:

| Profile | Built with | Talks to | How it gets to a phone |
|---|---|---|---|
| `development` | `npm run mobile:ios` (on this Mac) | Metro + local API on your Mac | Installed over USB; `mobile:tunnel:cf` when on a hotspot |
| `preview` | `eas build --profile preview` | Staging API | Ad hoc: registered phones only, installed from the build page or `devicectl` (TestFlight internal later) |
| `preview-simulator` | `eas build --profile preview-simulator` | Staging API | The same app built for the iOS Simulator |
| `production` | `eas build --profile production` then `eas submit` | Prod API | TestFlight **external** group + Google Play closed test |

**Each build has its own link scheme**, set per variant in
[`apps/mobile/app.config.js`](../apps/mobile/app.config.js): `bandwall`
(App Store), `bandwall-staging` (preview) and `bandwall-dev`
(development). With one shared scheme, iOS opens a link (a widget tap, the
tunnel's QR code) in whichever of the three apps it likes, often the wrong one.
Builds made before 2026-12-08 all share the old `artistdashboard`, so the dev and
preview builds need rebuilding once to get theirs.

**Test staging with the `preview` build, not the dev client.** The dev client
loads JS from Metro, so it can't tell you whether the real, bundled app works.
The point of staging is to run the same kind of build your testers get.

### The `preview` build today

- **Ad hoc.** `preview` uses `distribution: internal`, so it only installs on
  iPhones registered with `eas device:create` (open the link it gives on the
  phone). The registered list is baked into each build, so a phone added later
  needs a new build. The signing credentials (distribution certificate, shared
  with the team's other apps, and the ad hoc profile) are on EAS now, so
  `--non-interactive` builds work.
- **Its own app.** It's "Band Wall (Staging)", `com.bandwall.app.staging`
  (`APP_VARIANT=staging`, [apps/mobile/app.config.js](../apps/mobile/app.config.js)),
  so it installs beside prod ("Band Wall", `com.bandwall.app`) and the dev
  client ("Band Wall (Dev)", `com.bandwall.app.dev`). Its home screen widgets
  use their own app group (`group.com.bandwall.app.staging`). The staging API's
  `APPLE_BUNDLE_ID` must be `com.bandwall.app.staging`, or Sign in with Apple
  fails on it ([sign-in.md](sign-in.md)).
- **Simulator.** An ad hoc build can't run in the Simulator, so
  `preview-simulator` (`extends: preview`, `ios.simulator: true`) builds the
  same app for it.
- **Installing.**
  - Phone: open the build's expo.dev page on the iPhone, or download the
    `.ipa` and run `xcrun devicectl device install app --device <id> <file>.ipa`
    (`xcrun devicectl list devices` gives the id; Wi-Fi works once the phone is
    paired, no cable needed).
  - Simulator: `eas build:run --platform ios --profile preview-simulator --latest`,
    or untar the build and `xcrun simctl install booted <BandWall.app>`.
    `eas build:run` needs macOS to let the terminal control System Events
    (Privacy & Security → Automation).
- **Buying is off.** The EAS `preview` environment has no
  `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, so staging builds hide the Support sheet.
  RevenueCat's App Store app is tied to `com.bandwall.app`; buying on staging
  needs an App Store Connect app for `com.bandwall.app.staging` with the
  products, a matching RevenueCat app, and its `appl_…` key back in `preview`.
  It can't use the Test Store key: RevenueCat crashes any Release build that
  has one. Test tips on the dev build meanwhile.
- **Checking a build end to end.** The You tab has **Send test error** in dev
  and preview builds (not production). Its event should reach Sentry tagged
  with the build's environment and a readable stack trace.

## Distributing to testers

### iOS: TestFlight

One App Store Connect app holds every build uploaded under its bundle ID.
Who sees a build is decided by group:

- **Internal testers** — people on your App Store Connect team (up to 100).
  They can see every build as soon as it's processed. Put yourself here and use
  it for `preview` (staging) builds.
- **External testers** — anyone, by email or a public link (up to 10,000).
  They see only the builds you add to their group, and the first build of each
  version goes through a short Apple beta review. Your friends go here, and you
  only ever add `production` builds to their group.

Testers install Apple's free TestFlight app and tap the invite. TestFlight
builds expire after 90 days, so ship at least that often during the beta.

Staging (`com.bandwall.app.staging`) is a different app from prod, so it
never shows up in the prod app's TestFlight groups. Install it as an ad hoc
`preview` build; it only needs its own App Store Connect app if you want it on
TestFlight or want real sandbox purchases on it.

### Android: Google Play closed test

Upload the `production` build to a **closed testing** track and add testers by
email list or share the opt-in link. They install from the Play Store like any
app. Use the **internal testing** track for your own staging checks.

Google requires a new personal developer account to run a closed test with
**at least 12 testers for 14 continuous days** before it can publish publicly.
Starting the Android beta early runs that clock down.

The first Android upload has to be done by hand in the Play Console; after
that `eas submit -p android` works with a Google service account key.

### Web

Nothing to install: share the prod URL.

## Shipping a change

1. **Dev.** Build and test on your Mac as now: a feature branch, the dev
   client, `/feature-test`, the feature's Testing card in Trello.
2. **Merge to `main`.**
3. **Staging.**
   - The staging API deploys itself: Railway builds every push to `main` that
     touches `apps/api/` or `packages/shared/`, and its pre-deploy command runs
     `npx prisma migrate deploy` against the **staging** database first. (There
     is no staging web app yet.)
   - Ship the phone app to staging the same way it'll go to prod (step 5): an
     EAS Update to the `staging` channel, or a new `preview` build if native
     code changed.
   - Check it yourself on the `preview` build and the staging web app.
4. **Prod.** `git push origin main:release`: "API Prod" builds the `release`
   branch and runs `prisma migrate deploy` against the prod database before
   it starts. Deploy the web app too once it has a host. Deploy the API
   **before** the app update, so the app never calls an endpoint that isn't
   there yet.
   - **The first time pay what you want goes out**, follow [billing.md → Deploying it](billing.md#deploying-it):
     1. In App Store Connect, the Paid Apps agreement must be **Active** (bank
        account and tax form in), and the tip and monthly products ready, or
        StoreKit returns no products.
     2. In RevenueCat: the products in the `support` offering, and a webhook
        for that API's host.
     3. On the API host: `REVENUECAT_WEBHOOK_AUTH` (the same value goes in the
        webhook's Authorization field in RevenueCat) and
        `REVENUECAT_SECRET_API_KEY` (a V1 secret key). Add secrets in the
        dashboards, not in chat. Remove `BILLING_ENFORCED`; nothing reads it.
     4. The phone keys in that EAS environment, then a new build.
   - **The first time file storage moves to R2**, follow [storage.md → Setting up R2](storage.md#setting-up-r2)
     on staging first, then prod:
     - Each bucket needs a **CORS policy** listing that environment's web
       origin exactly (staging's web URL, `https://bandwall.app` for prod), or
       uploads from the web app fail. The phone doesn't use CORS, so a phone
       test won't catch it: always test a web upload.
     - Ship the app update that sends the signed upload headers (`eas update`
       is enough) **before** setting `STORAGE_PROVIDER=r2`. Older builds don't
       send `Cache-Control`, so their uploads to R2 would be refused.
     - Copy existing files across before switching ([plans/storage-r2.md](plans/storage-r2.md), STO-004).
5. **Phone app to the beta.** Pick by what changed:

   | What changed | How it ships | Review / wait |
   |---|---|---|
   | JS/TS only (screens, logic, copy, styles) | `eas update --channel production` | None — testers get it on next launch or two |
   | Native: a new Expo module or config plugin, `app.json` change, Expo SDK upgrade, permissions, icon/splash | New `production` build + `eas submit` to TestFlight and Play | Apple beta review for a new version; Play review for the closed test |

   An update only reaches builds with the same **runtime version**, so a JS
   change that needs native code it doesn't have can't crash an old build — it
   just won't be delivered to it. When unsure, make a build.
6. **Feedback.** Testers report through TestFlight's screenshot feedback, the
   app's **Report a problem** (You tab, goes to Sentry), or the group chat.
   Turn each into a Trello card.

### Migrations are the risky part

Once real bands are on prod, a bad migration loses their data, and an EAS
Update can be rolled back but a dropped column can't.

- **Every migration runs on staging first,** against data shaped like prod's.
- `prisma migrate deploy` only applies pending migrations; it never resets.
  `prisma migrate dev` and `db reset` are for your Mac only.
- Prefer **additive** changes (add a column, backfill, switch the code over,
  drop the old column in a later release). Old builds stay installed on
  testers' phones for a while and still call the API the old way.
- Take a backup (or check point-in-time restore is on) before a migration that
  rewrites or deletes data.

## What exists and what's left

Checked against the repo and the hosted services on 2026-12-08.

**Already in place**

- `eas.json` has `development`, `preview` and `production` profiles, each
  setting `EXPO_PUBLIC_APP_ENV` (`development` / `staging` / `production`) so
  logs and Sentry events say where they came from
  ([error-handling.md](error-handling.md#environments)).
- `production` auto-increments the build number, with the version source on
  EAS (`appVersionSource: remote`).
- The EAS project (`@eltons/artist-dashboard`), bundle ID and Android package
  `com.bandwall.app` (staging: `com.bandwall.app.staging`, dev:
  `com.bandwall.app.dev`), Apple team `242S9Y93M9`.
- `APP_ENV` on the API and `NEXT_PUBLIC_APP_ENV` on web already distinguish
  staging from prod, and staging runs with `NODE_ENV=production` so mail and
  push are real.
- **The staging API is live** at `https://staging-api.bandwall.app` (a CNAME to
  Railway). Railway project "bandwall" holds four services: "API Staging",
  "Postgres Staging", "API Prod" and "Postgres Prod" (see below).
  The project's one Railway environment is named "production" but holds both:
  "API Staging" runs with
  `APP_ENV=staging`, `NODE_ENV=production`, with the RevenueCat webhook value
  and secret key, `GOOGLE_CLIENT_IDS`, and the `R2_*` keys for file storage
  set. Leftovers nothing reads any more: `BILLING_ENFORCED` (the old
  subscription), `UNSUBSCRIBE_SECRET` (notification emails, removed
  2026-11-23), `STORAGE_PROVIDER`, `SUPABASE_URL` and
  `SUPABASE_SERVICE_ROLE_KEY` (storage is R2-only since 2026-12-08); they can
  be deleted. `API_URL` must match the custom
  domain, because Better Auth builds its links from it.
  Rate limits tell visitors apart by the `X-Real-IP` header Railway's edge
  sets, so the API must only be reached through that public domain, never a
  private-network or TCP-proxy path ([rate-limits.md](rate-limits.md)).
  - Database: "Postgres Staging" (Railway Postgres 18), since 2026-12-08, with
    the data copied over from the old Supabase project. `DATABASE_URL` is
    `${{Postgres Staging.DATABASE_URL}}`; no `DIRECT_URL` ([database.md](database.md)).
  - Build: `npm ci --include=dev && cd apps/api && npx prisma generate && npm run build`
  - Pre-deploy: `cd apps/api && npx prisma migrate deploy`
  - Start: `cd apps/api && npm run start:prod` (`node --enable-source-maps`)
  - **Deploys on push to `main`.** The service follows `main` on GitHub
    with watch paths `/apps/api/**` and `/packages/shared/**`, so a push that
    changes neither (docs, web, mobile) doesn't redeploy. A variable added in
    the dashboard is staged until you press **Deploy** on the banner.
  - The Railway connector shows variable names but not values, and can't run
    one-off commands. For a script against the staging database, use `railway login` then `railway run` on the Mac, or
    the pre-deploy route in billing.md.
- **The prod API** is "API Prod" at `https://api.bandwall.app`, set up
  2026-12-08 the same way as staging (same build, pre-deploy and start
  commands, watch paths, region sfo, health check on `/health`).
  - **Deploys on push to `release`.** Staging follows `main`; prod follows
    the `release` branch. To ship what's on `main` (once staging looks
    right): `git push origin main:release`.
  - Database: "Postgres Prod" (Railway Postgres 18), `DATABASE_URL` =
    `${{Postgres Prod.DATABASE_URL}}`. Backed up nightly to R2 by the cron
    service "DB Backup Prod" ([database.md → Backups](database.md#backups)).
  - `APP_ENV=production`, `NODE_ENV=production`, `API_URL=https://api.bandwall.app`,
    `WEB_URL=https://bandwall.app`, its own `BETTER_AUTH_SECRET` and
    `REVENUECAT_WEBHOOK_AUTH`, `R2_BUCKET=bandwall-attachments-prod` with its
    own R2 token, `MAIL_FROM=Band Wall <no-reply@mail.bandwall.app>` with a
    Resend key restricted to `mail.bandwall.app`, `APPLE_BUNDLE_ID=com.bandwall.app`.
    `GOOGLE_CLIENT_IDS`, `SENTRY_DSN` and `REVENUECAT_SECRET_API_KEY` are the
    same values as staging (one Google project, one Sentry project tagged by
    environment, one RevenueCat project).
  - Sentry alert "Prod API: email on new or returning issues" emails on new,
    regressed or reappearing issues with `environment:production`.
  - **Webhooks.** RevenueCat's "Production API" webhook posts to
    `https://api.bandwall.app/billing/revenuecat/webhook` for all apps and
    both environments (TestFlight purchases are sandbox), with
    `REVENUECAT_WEBHOOK_AUTH` as its Authorization value
    ([billing.md](billing.md#webhook)). Resend's webhook posts `email.bounced`
    and `email.complained` to `https://api.bandwall.app/webhooks/resend`,
    checked with `RESEND_WEBHOOK_SECRET` ([notifications.md](notifications.md)).
    Staging has its own RevenueCat webhook (sandbox only) and no Resend one.
  - **Setting secrets without showing them.** Two scripts in
    [scripts/prod](../scripts/prod) run on a Mac where the `railway` CLI is
    signed in. They put values into "API Prod" from hidden prompts or the
    clipboard, so no value is printed or saved anywhere else:
    - `set-secrets.sh` sets `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` (the
      S3 pair from the R2 token page, 32 and 64 hex characters, not the
      "Token value"; the script refuses anything else) and `RESEND_API_KEY`.
      It uses `--skip-deploys`, so redeploy API Prod afterwards.
    - `webhooks.sh` copies `REVENUECAT_WEBHOOK_AUTH` to the clipboard for the
      RevenueCat webhook, then reads the Resend webhook's `whsec_` signing
      secret from the clipboard into `RESEND_WEBHOOK_SECRET` (that one
      redeploys).
    The values themselves are only in Railway (and the services that issued
    them); the docs name variables, never values.
- **Domains.** `api.bandwall.app` (prod API) and `staging-api.bandwall.app`
  (staging API) are CNAMEs to Railway at Porkbun. Planned: `bandwall.app` and
  `staging.bandwall.app` for the web app. Each
  environment gets its own database and its own `BETTER_AUTH_SECRET`, so a
  staging session can never pass on prod.
- **EAS environment variables.** Variables live in EAS environments named after
  the profiles (`development`, `preview`, `production`). `preview` has
  `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_SENTRY_DSN`, and no RevenueCat key
  ([buying is off](#the-preview-build-today)); `SENTRY_AUTH_TOKEN` is a
  secret in all three. Add
  or change one with `eas env:set` (`env:create` is deprecated in eas-cli 27).
  `EXPO_PUBLIC_*` values are inlined, so a change needs a new build.
- **Sentry source maps.**
  - Phone: uploaded during EAS builds by the `@sentry/react-native` plugin
    (checked: a preview build's test error had a readable trace).
  - API: nothing to upload. The source maps point at absolute `src/` paths
    and Sentry reads the code from the container.
  - Web: the build uploads maps with `apps/web/scripts/sentry-sourcemaps.mjs`
    when `SENTRY_AUTH_TOKEN` is set, then deletes them so they're never served.

**Still to set up**

- **The web app, staging and prod.** Both APIs and databases are up; there
  is no web deploy yet (no Vercel project). Until the staging web app is up, the staging API's
  `WEB_URL` isn't `https://staging.bandwall.app`, so browser requests from it
  get "Invalid origin".
- **RevenueCat keys and Google sign-in for `preview`.** None is set in the
  EAS `preview` environment, so buying (iPhone and Android) and Google sign-in
  are hidden in the `preview` build. The iOS key waits for staging's own App
  Store app ([The `preview` build today](#the-preview-build-today)).
- **Check the web CSP on staging.** `apps/web/security-headers.ts` sets it.
  Once the staging web app is up, upload a file and sign in with the browser
  console open, and add any host a "violates the following Content Security
  Policy directive" error names (R2 is already allowed).
- **API URL for the `production` build.** `production` has no
  `EXPO_PUBLIC_API_URL` yet, and without it `lib/env.ts` throws at launch.
  Set it to `https://api.bandwall.app` in the EAS `production` environment,
  with `EXPO_PUBLIC_SENTRY_DSN` (as in `preview`) and the RevenueCat
  `appl_…` key for `com.bandwall.app` ([billing.md](billing.md)). (A
  leftover `EXPO_PUBLIC_SUPABASE_URL` in an EAS environment is no longer read
  and can be deleted.)
- **EAS Update.** `expo-updates` isn't installed. `npx expo install
  expo-updates` then `eas update:configure` adds the updates URL and a
  `runtimeVersion` policy; then give each profile a `channel` (`development`,
  `staging`, `production`).
- **`preview` can't go to TestFlight as it is.** It is ad hoc (see
  [The `preview` build today](#the-preview-build-today)). For TestFlight it needs store distribution, its own App Store Connect app
  for `com.bandwall.app.staging`, and `autoIncrement`.
- **Store submission.** `submit.production` is empty. iOS needs the App Store
  Connect app record (`ascAppId`); Android needs the Play Console app, the
  first manual upload and a service account key.
- **Push in store builds** needs the APNs key in EAS credentials
  (`eas credentials -p ios`), as noted in P13.
- **Beta groups.** An external TestFlight group for your friends, the Play
  closed test track and its tester list.

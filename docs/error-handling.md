# Error handling and logging

Status: built on `feat/error-handling` (Oct 2026). Sentry reports from the staging and prod APIs and from `preview` phone builds; the `production` phone build and the web app (no host yet) have no DSN yet.

How failures reach users, logs and error reports, in all three apps.

## One error shape

Every API error response is an `ApiErrorBody` (`packages/shared/src/errors.ts`):
`statusCode`, a user-safe `message`, an optional `code`, field `issues` for validation, and the `requestId`.

- `apps/api/src/common/all-exceptions.filter.ts` produces it for every error. Prisma `P2002` maps to 409 and `P2025` to 404. Anything unexpected becomes a 500 with "Internal server error", logged with its stack and sent to the reporter.
- The raw Prisma, Supabase or stack text never reaches a client.

## What users see

All copy comes from `toUserMessage(error, fallback)` in `packages/api-client/src/messages.ts`. Hooks, inline errors and alerts never show `error.message` directly.

| Failure | User sees |
|---|---|
| Offline / API unreachable (`NetworkError`) | "Can't reach Band Wall. Check your connection and try again." |
| Validation (400 with `issues`) | The first field problem, e.g. "Title: Required" |
| Session gone (401) | Signed out, then "Your session expired. Please sign in again." |
| 403 / 404 with only Nest's default text | "You don't have permission…" / "That item no longer exists…" |
| 5xx | "Something went wrong on our end. Try again in a moment." |
| A specific API message ("That person is already a board member") | That message |
| Sign-in errors | `authErrorMessage()`, mapped by Better Auth error code (`INVALID_EMAIL_OR_PASSWORD`, `INVALID_OTP`…); `AUTH_REJECTED` from the API carries its own wording |

Safety nets:

- **Web:** `app/(app)/error.tsx`, `app/global-error.tsx` and `app/not-found.tsx`. A failed first load of any query shows one "Couldn't load…" toast with Retry, so empty-looking screens no longer hide failures. The dashboard, the app shell and the detail modals have their own retryable error states.
- **Mobile:** `ErrorBoundary` exported from the root and tabs layouts (`components/crash-screen.tsx`). The launch screen has Try again and Sign out. Alerts use the friendly message as their title.

## Environments

`APP_ENV` (`development` | `staging` | `production`) is separate from `NODE_ENV`, because staging runs with `NODE_ENV=production` so real mail and push work.
The full list of what each setting changes is in [environments.md](environments.md).

| | API | Web | Mobile |
|---|---|---|---|
| Variable | `APP_ENV` | `NEXT_PUBLIC_APP_ENV` | `EXPO_PUBLIC_APP_ENV` (set per profile in `eas.json`) |
| Logs | Readable coloured lines locally; JSON on Railway (`RAILWAY_PROJECT_ID` set). `LOG_FORMAT=pretty\|json` overrides. Level: debug and up in dev, `log` and up on staging/prod; `LOG_LEVEL` overrides. A bad environment at boot prints just the list of problems. | Dev console only | Dev Metro only |
| Startup checks | `config/env.ts` refuses to boot without required vars; `WEB_URL`/`API_URL` are required outside dev | Production build fails without `NEXT_PUBLIC_API_URL` | `lib/env.ts` throws on missing vars |

Every API request gets an `x-request-id` (kept from a proxy, or minted). It is returned as a header and in error bodies, and each request logs one line with method, path, status, duration, user id and request id. Emails and push tokens are masked in logs (`common/redact.ts`).

## Error reporting (Sentry)

Org `elton-salanic`, one project per app: `band-wall-api`, `band-wall-web`, `band-wall-mobile`. Off until a DSN is set: `SENTRY_DSN` (API), `NEXT_PUBLIC_SENTRY_DSN` (web), `EXPO_PUBLIC_SENTRY_DSN` (mobile). Every event is tagged with the environment.

- **Reported:** API 500s and background-job failures (by the API), including pushes the dispatcher requeues after an API stopped mid-send ([notifications](notifications.md#delivery-retries-and-failure)), render crashes and unexpected client bugs (by web and mobile `reportError`). Web and mobile skip 5xx responses, because the API already reported them (`isReportedByServer`).
- **Not reported:** offline users, validation and other expected 4xx.
- **Who and which release:** events carry the user id only (no email or name). The API's release is the Railway commit, the web's its deploy's commit (no web host yet), and mobile's the app version + build.
- **Privacy:** the API sends no request bodies, cookies or auto-collected user info (`dataCollection` in `instrument.ts`). Replays mask all text and media.
- **Tracing:** on in all three apps at full sampling (fine for the free plan's 5M spans at current traffic). A web page load and its API calls share one trace. `/health` is excluded.
- **Replays:** web and mobile record only sessions that hit an error (free plan: 50 a month).
- **Cron monitor:** the reminder job (top of every minute) checks in as `reminder-due` from staging and production only, so a missed or failing run raises an issue. The 10-second dispatcher isn't monitored (too frequent). The 15-minute push receipt check and the nightly notification cleanup have no monitor either; a failed run is reported as an error, and receipt errors from Expo (other than a deleted app) are reported once per run ([notifications](notifications.md#delivery-retries-and-failure)).
- **Feedback:** the phone's You tab has "Report a problem", which opens Sentry's form linked to recent errors.
- **Alerts:** each project has Sentry's default "high priority issues" email alert.
- **Mobile** needs a native build made after the `@sentry/react-native` plugin was added. The SDK loads lazily, so older dev builds keep working without it. The SDK is 7.11 (pinned by Expo SDK 57); 8.x features come with the next Expo SDK.
- **Free plan:** 1 user, 5,000 errors a month, shared between staging and prod.
- **Set up:** `SENTRY_DSN` on the staging and prod APIs (the same DSN, told apart by environment), with the prod alert "Prod API: email on new or returning issues"; `EXPO_PUBLIC_SENTRY_DSN` in the EAS `preview` environment, with source maps uploaded during EAS builds ([release-workflow.md](release-workflow.md)).
- **Not done yet:** `EXPO_PUBLIC_SENTRY_DSN` for the EAS `production` environment, and the web app's DSN once it has a host. No production phone event has been checked yet.

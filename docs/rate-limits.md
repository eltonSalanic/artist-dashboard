# Rate limits

> **Status:** merged into `main` (2026-12-07) and deployed to staging with it. The X-Real-IP check on staging is still to do (Trello card
> "Staging: check sign-in rate limiting behind Railway's proxy").

The API has four layers of rate limits. All count per visitor, and a visitor
is their IP address as Railway's edge reports it (below).

| Limit | Where | What it covers | Over the limit |
|---|---|---|---|
| **600 requests a minute** per visitor | `@nestjs/throttler`, `ClientIpThrottlerGuard` (`src/common/`) | Every Nest route except `/health` and the Resend and RevenueCat webhooks (`@SkipThrottle()`) | 429, `ThrottlerException` |
| **60 requests a minute** per visitor and route | `@Throttle` on `FillInsController` | The public fill-in pages under `/a/` ([availability-polls.md](availability-polls.md#fill-ins)) | 429 |
| **5 code emails a minute** per visitor, **5 per 10 minutes** per email address | `CodeSendLimiter` (`src/auth/code-send-limiter.ts`), run as a Better Auth `before` hook | The public auth routes that make the API send a code: sign-up, resending a code, password reset, and a sign-in that mails a fresh confirmation code. Invites count against the address too. | 429, code `TOO_MANY_CODE_REQUESTS`, a `Retry-After` header |
| Better Auth's own per-path limits | Better Auth, `production` only | 3 sign-ins or sign-ups per 10 s, 3 code requests a minute, per visitor and path | 429 |

The global limit is generous on purpose: the phone fires a burst of queries
when it opens a band, and a band on one venue Wi-Fi shares an address. It is
there to stop a runaway script.

The code-email limits are there because every code is a Resend send. A script
calling sign-up in a loop would otherwise run up the bill and hurt the sending
domain's reputation. Better Auth's own limits don't stop that: they count each
path on its own (sign-up alone allows 18 a minute) and nothing per address.

## What counts as a code email

`CODE_SENDING_PATHS` in `code-send-limiter.ts`:

- `/sign-up/email` mails the confirmation code.
- `/email-otp/send-verification-otp` is "Resend code" on the phone, and what
  `InviteMailer` calls (server-side, so only the address counts, not an IP).
- `/sign-in/email` counts **only** when the account exists and its email isn't
  confirmed, because only then does Better Auth mail a fresh code. An ordinary
  sign-in never counts here.
- `/send-verification-email`, `/email-otp/request-password-reset`,
  `/forget-password/email-otp` and `/request-password-reset` are in the list so
  a future password-reset screen is covered from day one. The app doesn't use
  them today.

All the routes share one per-visitor bucket. The per-address bucket is keyed on
the lower-cased email.

A person who signs up and taps Resend four times uses all 5; the next request
within the minute gets "Too many tries. Wait a moment and try again." on the
phone (`packages/api-client/src/messages.ts` turns any 429 into that). An admin
who re-sends an invite to the same address a 6th time in 10 minutes gets a 429
from `POST /boards/:id/invites`; the pending invite stays, so they can send it
again later.

## Telling visitors apart behind Railway

`clientIp()` in `src/common/client-ip.ts` is the one place that decides who a
visitor is:

- It reads **`X-Real-IP`**. Railway's public edge sets it to the caller's
  address and replaces any copy the caller sent, so it can't be faked from
  outside. Better Auth's own limits read the same header
  (`advanced.ipAddress.ipAddressHeaders` in `better-auth.ts`).
- It ignores **`X-Forwarded-For`**. Behind Railway (and Fastly in front of it)
  that header can be a chain of hops. Its leftmost entry is whatever the caller
  wrote, and its rightmost is a proxy that every visitor shares. Better Auth
  only trusts a single-entry X-Forwarded-For, so with a chain it used to put
  everyone in one bucket, which let anyone lock everybody out of sign-in.
- Express's `trust proxy` stays off and nothing reads `req.ip`; the throttler
  guard overrides `getTracker()` to use `clientIp()`.
- With no `X-Real-IP` (local dev) it falls back to the socket address. `main.ts`
  fills the header from the socket on auth routes so Better Auth sees the same.
  In `production` a missing header is logged once ("No x-real-ip header…"),
  because behind a proxy the socket is the proxy, shared by everyone.
- IPv6 visitors are grouped by their /64.

This only holds while the API is reached through Railway's public edge. A
request over Railway's private network or a TCP proxy skips the edge and could
carry its own `X-Real-IP`. The API has neither today; keep it that way, or
revisit this if a second service ever calls it privately.

## Storage

Counts live in memory, in the throttler's storage (the code-email limiter uses
the same store). A deploy resets them, and each API instance counts on its own.
That is fine for the one staging instance. With more than one instance, move
the throttler to a shared store (Redis via a `ThrottlerStorage` implementation)
and the code-email limits follow it.

## Checking it on staging

1. In the API logs, look for "No x-real-ip header" (ours) or "Rate limiting
   could not determine a client IP" (Better Auth's). Either means the header
   isn't arriving and every visitor shares a bucket.
2. From one phone, tap Resend code until the 429 message shows (the 6th code in
   a minute). From a second phone on another network (mobile data), sign up at
   once: it must go through.

## Tests

- `src/auth/better-auth.rate-limit.spec.ts` runs the real Better Auth handler:
  the 6th code request or sign-up in a minute from one IP gets a 429 with
  `Retry-After` and `TOO_MANY_CODE_REQUESTS`, another IP still gets through,
  and the 6th code for one address is refused even from new IPs or a
  server-side invite.
- `src/auth/code-send-limiter.spec.ts` covers the buckets, the shared
  per-visitor count across routes and the sign-in rule.
- `src/common/client-ip.spec.ts` and `client-ip-throttler.guard.spec.ts` cover
  the header rules and the global guard counting per `X-Real-IP`.

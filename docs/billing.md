# Billing — pay what you want

**Status:** built on `feat/pay-what-you-want` (2026-12-03), merged into `main` 2026-12-04, on staging since staging started deploying from `main`. Band Wall is **free**: no subscription, no paywall, no locked bands, no limit on how many bands you start. People who find it useful can **support Band Wall** with a one-time tip or a monthly amount, from the You tab. Tested with unit tests and the iOS simulator; a real purchase waits on the App Store products and the RevenueCat `support` offering ([Account setup](#account-setup-elton)).

The subscription that came before it (from 2026-10-29: $5.99 a month to own a band, enforced on staging from 2026-11-16) is retired. Its history is in git: this file before `feat/pay-what-you-want`.

## Decisions

Elton made these on 2026-12-03. Change them here and in `SUPPORT` ([packages/shared/src/billing.ts](../packages/shared/src/billing.ts)) together.

- **Free for everyone.** In the NOTAFLAF spirit of DIY shows (nobody turned away for lack of funds): no gate on creating, joining or opening a band. The band's **owner** stays (delete and hand-over), but owning costs nothing.
- **Pay what you want, two ways:**
  - **One time:** $3, $10, $20, $67, $69 or $100 (consumables).
  - **Monthly:** $5, $10, $20 or $50 a month (auto-renewing).
- **Supporters get thanks, not features:** their name in gold, with a shine passing over it every 1.5 seconds and a few tiny sparkles twinkling around it, wherever names show next to faces (their own included), a small gold heart badge on the avatar too for monthly supporters, and (if they want) their name on the Thanks list on everyone's home page. The crowned mascot appears only on the Support sheet and its thank-you. Nothing in the app is unlocked by paying.
- **One welcome, once:** the "Just kidding" modal shows each person once, ever, tracked on the server.

## Products

All in the RevenueCat offering **`support`**, which the phone reads by its identifier (`Purchases.getOfferings().all.support`), **not** as the current offering. Package ids and product ids are in `SUPPORT`:

| Mode | Amounts | Package | Product (App Store) |
|---|---|---|---|
| One time | 3, 10, 20, 67, 69, 100 | `tip_<n>` | `bandwall.tip.<n>` (consumable) |
| Monthly | 5, 10, 20, 50 | `supporter_<n>` | `bandwall.supporter.<n>` (auto-renewable, one subscription group) |

- **Entitlement `supporter`**: attach the four monthly products. Tips carry no entitlement (they're consumables), so the API counts them itself.
- **Prices shown are the store's** (`product.priceString`), so a buyer outside the US sees their own currency. When the offering doesn't load, the sheet shows the plain dollar amounts and the button says it can't take payments right now.
- The phone matches a package by its package id first, then by product id, so a package named differently still lands on its amount.
- **Store fees:** enroll in Apple's Small Business Program (15%). Android isn't connected yet.

## Who counts as a supporter

`Supporter` (one row per person) and `SupportTip` (one row per tip) hold it; monthly support reuses `UserSubscription` with entitlement `supporter`, and `MonthlySupportCharge` keeps one row per month paid (the first month and each renewal) for the history.

- **A tip** makes you a supporter for **30 days**, and tips stack: `supporterUntil = max(supporterUntil, purchasedAt) + 30 days` (`extendSupporterUntil`). It counts from when the tip was bought, not when the API heard about it, so a late restore or a replayed event doesn't hand out a fresh month.
- **Monthly support** counts while its `UserSubscription` row is active (`isMonthlySupporter`, the same rule the old subscription used: active, grace, or cancelled until the period ends).
- `isSupporterActive` is either of those. `supporterKindOf` says which: `'monthly'` while monthly support is active (even with tip time left too), else `'tip'` with tip time left, else `null`. `MySupportDto` and each `BoardMemberDto` carry it as `supporterKind` (beside `isSupporter`); the ring and the heart badge read it.
- A legacy `band_wall` subscription row is **ignored** everywhere: it doesn't make anyone a supporter.
- `firstSupportedAt` and `lastSupportedAt` are stamped on every paid event (tip, initial purchase, renewal).

## API

| Route | What it does |
|---|---|
| `GET /me/support` | `MySupportDto`: `isSupporter`, `supporterKind`, `supporterUntil`, `monthly` (status, renews, period end), the Thanks fields, the supported dates, `introSeen` |
| `GET /me/support/history` | "Your support": `SupportHistoryItemDto[]` `{ kind: 'oneTime' \| 'monthly', amount, productId, at }`, every tip and every month of monthly support you've paid, newest first, at most 100. `amount` is the dollar tier read from the product id (`supportAmountOf`), not the exact local charge. Only ever your own |
| `POST /me/support/sync` | Asks RevenueCat's REST API (`GET /v1/subscribers/:id`) and applies what it finds: each tip in `non_subscriptions` (deduped by store transaction id), active monthly support, and that subscription's latest charge for the history when RevenueCat names its `store_transaction_id`. Needs `REVENUECAT_SECRET_API_KEY`; the phone calls it after a purchase and a restore, so support shows without waiting for the webhook |
| `PATCH /me/support` | `{ showOnThanks?, thanksName?, projectName? }` (Zod `updateSupportSchema`: name 1–60, project up to 80, `null` clears) |
| `POST /me/support/intro-seen` | Stamps `User.supportIntroSeenAt` (only if unset) |
| `GET /supporters/thanks` | The Thanks list: everyone who opted in and has supported, `{ name, project, monthly }`, A to Z. `name` is `thanksName`, else their display name |

None of these is behind a band role. `SubscriptionGuard`, `@SkipSubscription`, `BILLING_ENFORCED` and the `billing:grant` script are gone; a leftover `BILLING_ENFORCED` in an env is ignored.

## Webhook

`POST /billing/revenuecat/webhook`, public (RevenueCat can't sign in).

- **Auth:** RevenueCat sends the Authorization value set on the webhook in its dashboard. The API compares it in constant time with `REVENUECAT_WEBHOOK_AUTH`. Wrong or missing → `401`; the variable unset → every request refused (`400`).
- **Idempotency:** each processed event id is stored in `BillingWebhookEvent`, in the same transaction as the change; a repeat answers `200 { outcome: "duplicate" }`. A tip is also unique by `SupportTip.storeTransactionId`, and a month paid by `MonthlySupportCharge.storeTransactionId`, so the webhook and the sync path can both see the same payment and it's kept once.
- **Finding the person:** the first of `app_user_id`, `original_app_user_id` and `aliases` that is an existing user's id; none → recorded as `unknown_user`, answered `200`.
- **Mapping:**

| RevenueCat event | Effect |
|---|---|
| `NON_RENEWING_PURCHASE` of a `bandwall.tip.*` product | A `SupportTip` row; `supporterUntil` extended 30 days from `purchased_at_ms`; supported dates stamped |
| `INITIAL_PURCHASE`, `RENEWAL`, `UNCANCELLATION`, `PRODUCT_CHANGE` (monthly support) | `UserSubscription` `ACTIVE`, entitlement `supporter`; paid ones stamp the dates. `INITIAL_PURCHASE` and `RENEWAL` (not a free trial) also add a `MonthlySupportCharge` row, keyed on `transaction_id` |
| `BILLING_ISSUE` | `GRACE` (still counts) |
| `CANCELLATION` | `CANCELLED`, counts until the period ends |
| `EXPIRATION` | `EXPIRED` |
| `TRANSFER` | The receiving person takes over the row |
| Legacy `band_wall` events, `TEST`, anything else | Recorded and ignored |

An event counts as monthly support when its `entitlement_ids` include `supporter`, or, with no list, its product is a `bandwall.supporter.*` product.

**Not handled yet:** out-of-order delivery (an older event arriving after a newer one overwrites it) and refunds (a refunded tip still counts for its 30 days, and a refunded tip or month stays in the history). Monthly charges from before `MonthlySupportCharge` existed (2026-12-04) aren't in the history; nothing had shipped by then.

## The phone

- **Support sheet** (`/support`, a form sheet over any tab, [support-sheet.tsx](../apps/mobile/src/screens/support-sheet.tsx), in a scroll view so a long history fits): your mascot wearing the crown, one line of thanks, a One time | Monthly toggle, and a slider per mode that snaps to the amounts with a light haptic per stop. The price above it follows the thumb. Landing on **$67** brings in two hands doing the 6-7 bounce; **$69** pops a small "nice". Both fade, and Reduce Motion makes them appear and fade without moving. The button reads "Support with $10" or "Support with $10/month". Under it: Restore purchases, Manage monthly support (while it's active; RevenueCat's Customer Center), Terms and Privacy, and for monthly, Apple's auto-renewal terms. At the bottom, once you've paid anything, **Your support** ([support-history.tsx](../apps/mobile/src/features/billing/support-history.tsx)): one row per payment, newest first, each "One time" or "Monthly" with its date and amount ("$20", "$5/mo"); five rows, then "Show all".
- **Thank-you:** after a purchase the sheet turns into "Thank you!" with the crowned mascot, a "Show my name on the Thanks list?" switch, your name (defaults to your display name) and an optional band / project name. Done saves them. When the keyboard comes up, the sheet's scroll view grows its inset by what the keyboard covers and scrolls to the end, so both fields and Done stay above it.
- **"Just kidding"** ([support-intro.tsx](../apps/mobile/src/features/billing/support-intro.tsx)): once per person, when the server says you haven't seen it and you're in a band — right after starting your first band (once you're past the onboarding screens), or on the next launch for people already in one. Beat one is the sad mascot and "You need a subscription to use this app…"; about two seconds later the happy mascot and "Just kidding!" take over, with the NOTAFLAF note. "No, thanks" closes it; "Support Band Wall" goes to the You tab, scrolls to Help, pulses the "Support Band Wall" row gold, and opens the sheet. It's marked seen as soon as it shows.
- **You tab:** "Support Band Wall" is the first row under Help.
- **Crown:** only on the Support sheet and its thank-you (Elton's call, 2026-12-04): `MyMascot` wears it only when a screen passes `crown`, never because you're a supporter. It's a separate Lottie prop (`assets/mascots/src/props/crown.svg`, built by `scripts/svg-to-lottie.mjs`) placed per pose (`CROWN_SPOTS` in [mascot.tsx](../apps/mobile/src/components/mascot.tsx)).
- **Gold name and heart:** every supporter (tip time left, or monthly active) has their name in gold, with a lighter shine sliding across it every 1.5 seconds and three tiny four-point sparkles twinkling just above and below the letters in turn (`ShineText` in [shine-text.tsx](../apps/mobile/src/components/shine-text.tsx): the shine is the same text in a lighter gold seen through a slanted window, the sparkles are drawn with views, so no gradient or SVG library; every gold name on screen runs on one shared animation clock, so a long list costs one animation; with Reduce Motion the name is gold and still, no shine or sparkles). A deeper gold on the light theme so it still reads. A monthly supporter also gets a small gold heart badge at the avatar's bottom left, the heart from the Thanks list (`SupporterHeart` in [supporters.tsx](../apps/mobile/src/features/billing/supporters.tsx)). They show on the finance faces and their names, the owed list, the member page, the members list in band Settings, and your own name and big initial on the You tab. You see yours too. Elton swapped the earlier gold ring for the gold name on 2026-12-04. The web app shows neither yet.
- **Thanks list:** at the foot of the home page, under the cards, once anyone is on it. "Name · Project", A to Z, a small gold heart for monthly supporters.
- **Dev-only previews** for screenshots: `/support?preview=thanks`, `/support?mode=monthly`, `/support?amount=67`.

The web app has no paywall and no checkout any more; supporting is phone-only for now.

## Environment variables

| Variable | App | Notes |
|---|---|---|
| `REVENUECAT_WEBHOOK_AUTH` | API | The webhook's Authorization value, per environment |
| `REVENUECAT_SECRET_API_KEY` | API | A V1 secret key, for `POST /me/support/sync`. Without it support shows once the webhook arrives |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | mobile | Test Store key (`test_…`) in dev, the Apple key (`appl_…`) in production; unset in `preview` until staging has its own App Store app ([release-workflow.md](release-workflow.md#the-preview-build-today)) |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` | mobile | Test Store key in dev; no Google key yet |

- `BILLING_ENFORCED`, `NEXT_PUBLIC_REVENUECAT_WEB_KEY` and `NEXT_PUBLIC_REVENUECAT_WEB_PURCHASE_URL` are gone. Staging still has a leftover `BILLING_ENFORCED` (ignored); delete it when convenient.
- Without a mobile key the sheet shows the amounts but can't buy.
- **Pinned, temporarily:** `react-native-purchases` and `-ui` stay on **10.16.0** until `PurchasesHybridCommon` 20.1.0 is on CocoaPods (approved exception to latest-versions). Then `npx expo install react-native-purchases@latest react-native-purchases-ui@latest`, rebuild, and remove this note.
- **Never ship a Test Store key in a Release build**: the SDK crashes any non-DEBUG build that has one, `preview` included.

## Account setup (Elton)

The RevenueCat side (products, entitlement, `support` offering) is being set up separately. What has to exist for a real purchase:

1. **App Store Connect** (Band Wall, `com.bandwall.app`):
   - six **consumable** in-app purchases `bandwall.tip.3`, `.10`, `.20`, `.67`, `.69`, `.100` at the nearest price points;
   - one subscription group (e.g. "Support Band Wall") with four monthly auto-renewables `bandwall.supporter.5`, `.10`, `.20`, `.50`;
   - promotional images (1024×1024) for the products are in [docs/store/](store/): `iap-one-time-tip-1024.png` for the tips, `iap-monthly-support-1024.png` for the monthly ones;
   - each with a localized name and review screenshot (the sheet screenshots work), "Ready to Submit".
   - The old `bandwall.monthly` / `bandwall.yearly` subscriptions: stop selling them, and cancel or refund the sandbox and promotional ones. The API ignores them.
2. **RevenueCat:** import the products; entitlement **`supporter`** with the four monthly products; offering **`support`** with packages `tip_3` … `tip_100` and `supporter_5` … `supporter_50`. The Test Store needs the same product ids (`bandwall.tip.*` for the one-time ones, so the API recognises them as tips).
3. **Webhook** per environment, as before (`https://<API host>/billing/revenuecat/webhook`), with **non-renewing purchase** events included.
4. **Restore behavior:** keep with original App User ID.

## Deploying it

1. Deploy the API and run `npx prisma migrate deploy`: `20261204031448_pay_what_you_want` adds `Supporter`, `SupportTip` (RLS on) and `User.supportIntroSeenAt`.
2. Remove `BILLING_ENFORCED` from the API's variables if it's there (nothing reads it).
3. Ship a new phone build (new screens; the purchases SDK is unchanged).

## Testing locally with the Test Store

1. Put the Test Store key in `apps/mobile/.env` (both `EXPO_PUBLIC_REVENUECAT_*_KEY`) and a V1 secret key as `REVENUECAT_SECRET_API_KEY` in `apps/api/.env`, so a purchase shows up through the sync path without a webhook.
2. The Test Store needs a `support` offering with the packages above; without it the sheet falls back to plain amounts and won't buy.
3. To see the "Just kidding" welcome again: `update "User" set "supportIntroSeenAt" = null where email = '<you>';` and relaunch.
4. Test Store time runs fast: a month of monthly support lasts about 5 minutes. Without a local webhook the API only learns about renewals on the next sync (Restore purchases).

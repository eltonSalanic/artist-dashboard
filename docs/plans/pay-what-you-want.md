# Pay what you want

> **State:** Testing
> **Updated:** 2026-12-03
> **Task ID prefix:** `PWYW`
> **Source:** Brief from the Band Wall project conversation, 2026-12-03

## Goal

Make Band Wall free for every band, in the NOTAFLAF spirit of DIY shows, and let
people who find it useful pay what they want: a one-time tip or a monthly
amount, with a little thanks in return. The rules and setup are in
[billing.md](../billing.md).

## Scope and decisions

- In scope: removing the paywall, gate and one-band limit (API, web, phone);
  the `support` offering's tips and monthly products; the Support sheet and its
  thank-you; the "Just kidding" welcome; the You tab row; supporters (crown,
  gold name, Thanks list); webhook and sync for tips and monthly support.
- Out of scope: supporting from the web (no checkout there now); Android
  products; the App Store Connect and RevenueCat dashboard setup (done
  separately).
- Decisions:
  - A tip counts for 30 days from when it was bought, stacking; monthly support
    counts while active.
  - The owner stays (delete, hand-over); owning costs nothing.
  - The welcome shows once per person, tracked on the server
    (`User.supportIntroSeenAt`).
  - Legacy `band_wall` subscription rows are ignored.

## Tasks

| ID | Task | State | Trello card |
|---|---|---|---|
| PWYW-001 | Shared: support products, supporter rules, DTOs; retire `BAND_WALL_PLAN` | Testing | — |
| PWYW-002 | API: drop the gate; `Supporter`/`SupportTip`, webhook, sync, support endpoints | Testing | — |
| PWYW-003 | Web: remove the paywall, plans and RevenueCat checkout | Testing | — |
| PWYW-004 | Phone: remove the paywall; Support sheet, welcome, You row | Testing | — |
| PWYW-005 | Phone: crown, gold ring, Thanks list | Testing | — |
| PWYW-007 | "Your support" history (tips and months paid, `MonthlySupportCharge`) | Testing | — |
| PWYW-008 | Gold name with a shine on every supporter (you too; replaced the gold ring 2026-12-04), gold heart at the avatar's bottom left for monthly; crown only on the Support sheet | Testing | — |
| PWYW-009 | Thank-you fields stay above the keyboard | Testing | — |
| PWYW-006 | App Store products and RevenueCat `support` offering | Planned (Elton) | — |
| PWYW-007 | A real sandbox tip and monthly purchase on the `preview` build | Planned | — |

## Verification

- [x] Shared, API, api-client, web and phone unit tests and typechecks pass
- [x] Simulator: the welcome's two beats, the You row pulse, the Support sheet (one time, monthly, $67, $69), the thank-you ([screenshots](../screenshots/pay-what-you-want/))
- [ ] A sandbox tip makes you a supporter: your name in gold with a shine (yours and for bandmates), Thanks list entry once opted in
- [ ] A sandbox monthly purchase adds the gold heart badge, and a row "Monthly" in Your support
- [ ] Monthly support through the store, then Manage monthly support (Customer Center)
- [ ] Restore purchases on a fresh install

## Notes and decisions

- 2026-12-03: tip time extends from the purchase date, not "now", so a replayed
  event or late restore doesn't add a fresh month.
- 2026-12-03: the welcome's "Support Band Wall" hands the You tab an
  in-memory request (`requestSupportPulse`) instead of a `?support=1` param:
  the tab is usually mounted already, and clearing the param cancelled the
  scroll-and-pulse before it ran (found on the simulator).
- 2026-12-03: the Thanks list switch starts off; you opt in.

# Notifications

> **Status:** push only, live. All ten triggers below reach the phone, with a
> mute setting per category per band. **Notification emails were removed on
> 2026-11-23** to keep the product on the phone app: no notification sends an
> email any more, and the unsubscribe link and page went with them. Email is
> now only for account mail: [invites](#invites) and [sign-up
> codes](#sign-up-codes). Push reaches any phone that signed in to a Band Wall
> build and allowed notifications (P13 in [docs/mobile-app.md](mobile-app.md)).
> Two further triggers were specified and deliberately dropped (see [Considered
> and dropped](#considered-and-dropped)).
>
> Still outstanding: no editor for `Board.timezone`, so every board renders
> push timestamps in the schema default (`America/Los_Angeles`). Production
> also needs an API host that **stays running** — the dispatcher, the reminder
> job, the receipt check and the nightly cleanup are in-process timers
> (`@Interval` / `@Cron`) and will never fire on a serverless host that sleeps.

Account email is sent through **[Resend](https://resend.com)** (Mailpit in
development).

## Design rules

These are the rules the trigger table follows. New triggers should too.

1. **A notification is for things you'd want to know while *not* looking at the app.**
   Everything else belongs in the activity feed. Of the eight `ActivityType`
   values, only assignment and mentions clear that bar.
2. **Never notify the actor for their own action.** Every trigger excludes the
   user who caused it, even when they're a legitimate recipient by role.
3. **Every send is deduplicated.** A row in `NotificationDelivery` keyed by a
   deterministic `dedupeKey` is written in the same transaction as **the
   mutation that triggers it** — never the send, which happens after that
   commits. The unique index makes a replayed cron or a concurrent second API
   instance a no-op. It cannot cover a crash *between* a successful send and
   recording it; see "Push has no idempotency guard" below.
4. **Every notification can be muted.** Per-user, per-board, per-category.
5. **Recipients are resolved at send time**, not at schedule time — someone
   removed from the board between scheduling and sending gets nothing.

## Trigger reference

| # | Trigger | Recipients | Timing | Source | Push on the phone (title / body) | In the Inbox | Implemented |
|---|---|---|---|---|---|---|---|
| 1 | **Mentioned in a comment** | Users named in `Comment.mentions`, minus the author | Immediate | `CommentsService.create` | "Dana mentioned you" / On "Mix notes": the excerpt | Yes (`MENTION`) | ☑ |
| 2 | **Assigned to a task** | The newly added assignee(s), minus the actor | Immediate | `TasksService.create`, `TasksService.setAssignees` (`added`) | "New task: Mix notes" / Dana assigned it to you. Due Fri, Mar 14. | No | ☑ |
| 3 | **Unassigned from a task** | The removed assignee(s), minus the actor | Immediate | `TasksService.setAssignees` (`removed`) | "You're unassigned from Mix notes" / Dana took you off it. Nothing needed from you. | No | ☑ |
| 4 | **Show, rehearsal, or meeting added** | All board members, minus the actor | Immediate | `EventsService.create` | "New show: Bowery Ballroom" / when · location | No | ☑ |
| 5 | **Show, rehearsal, or meeting moved** | All board members, minus the actor | Immediate | `EventsService.update` (diff on `startsAt` / `endsAt`) | "Bowery Ballroom was moved" / Now … (was …) | No | ☑ |
| 6 | **Reminder due** | All board members | At `Reminder.remindAt` | `ReminderDueJob` (cron) | "Reminder: Load-in" / its first note, or the band's name | No | ☑ |
| 6b | **"Remind me at" on a to-do** (`task-reminder-due`) | Only the person who set it | At `TaskReminder.remindAt` | `ReminderDueJob` (cron) | "Reminder: Mix notes" / Due Fri, Mar 14., or the band's name | No | ☑ |
| 6c | **"Remind me at" on a show, rehearsal or meeting** (`event-reminder-due`) | Only the person who set it | At `EventReminder.remindAt` | `ReminderDueJob` (cron) | "Reminder: Bowery Ballroom" / when · location | No | ☑ |
| 7 | **A member paid out of pocket** (`expense-owed`) | Board admins, minus the payer and whoever logged it | Immediate, when an expense becomes owed back (logged, or edited into someone's pocket) | `FinancesService.create` / `update` (`tellAdminsOwed`) | "Sam paid $50.00" / Paid for Van tire. | Yes (`PAYBACK`) | ☑ |
| 8 | **You were paid back** (`expense-paid-back`) | The member who paid | Immediate; one alert for a pay-back-all | `FinancesService.payBack` / `payBackMember` (`markPaidBack`) | "You were paid back: Van tire ($50.00)" / Riley paid you back from the band fund. | Yes (`PAID_BACK`) | ☑ |
| 9 | **Asked when you're free** (`poll-created`) | Everyone the admin picked, minus the admin | Immediate | `PollsService.create` | "Dana: Rehearsal availability" / Are you available on December 10 at 7 PM? (or: Enter your availability for Dec 10 – Dec 20) | Yes (`POLL`) | ☑ (on `feat/availability-polls`) |
| 10 | **Nudged to answer a poll** (`poll-nudge`) | Everyone asked who hasn't answered, minus the admin | When an admin taps Nudge; once an hour per poll at most | `PollsService.nudge` | "Still waiting on you: Rehearsal availability" / the question | No | ☑ (on `feat/availability-polls`) |
| 11 | **Everyone answered a poll** (`poll-complete`) | Board admins, minus whoever answered last | Once per poll, when the last person asked answers | `PollsService.answer` | "Everyone has answered: Rehearsal availability" / Open it to see what works for the band. | No | ☑ (on `feat/availability-polls`) |

Push wording lives in each template's `push` block in
[`apps/api/src/notifications/templates/index.ts`](../apps/api/src/notifications/templates/index.ts);
the examples above use sample names. "In the Inbox" means the trigger also
writes a `MentionNotification` row of that `InboxKind`, so it shows on the phone's
Inbox tab until dismissed. The others reach people only by push. Poll pushes
carry `pollId` and open the poll ([availability-polls.md](availability-polls.md)).

Two further triggers were specified and then deliberately dropped — see
[Considered and dropped](#considered-and-dropped).

### Per-trigger detail

**1 — Mentioned in a comment.** Keyed `mention:{commentId}:{userId}` — one
comment mentioning one person is one push, however many times the write is
replayed. Fires on comment *creation* only. Editing a
comment to add a new `@name` does **not** notify: `notifyMentions` is called
from `create` and not from `update`, and the push follows the same rule so the
in-app `MentionNotification` list and the inbox never disagree. The push
reuses the snapshot already stored on `MentionNotification` (`actorName`,
`taskTitle`, `excerpt`), so it renders correctly even after the comment is
edited or deleted.

**2 / 3 — Assignment changes.** `setAssignees` replaces the whole set and diffs
it, producing `added` and `removed` arrays; those arrays are the recipient
lists. A user who appears in neither array (unchanged membership on the task)
is not notified. Assigning yourself never notifies you.

Both key on `TaskAssignee.createdAt` — `assign:{taskId}:{userId}:{createdAtMs}`
and `unassign:{...}` on the assignment that just ended. That column exists for
exactly this: the composite primary key makes a duplicate row impossible, so
two concurrent writes collapse to one push, while a genuine
unassign-then-reassign is a new row and correctly notifies again. Keying on
`Date.now()` instead would have let the concurrent case through.

Assignment at creation time counts too — `TasksService.create` queues for
anyone named in `assigneeIds`, minus the creator.

**4 — Event created.** Covers all three `EventType` values. The push leads
with type, title, start time, and location.

**5 — Event moved.** Only a change to `startsAt` or `endsAt` notifies. Renames,
description edits, and — deliberately — **venue or address changes** do not: a venue
change is better communicated in the group chat, while a schedule change is
what people plan their day around. The push states both the old and the new
time. Keyed `event-moved:{eventId}:{newStartsAtMs}:{userId}`, so moving it
again notifies but replaying the same move does not.

**6 — Reminder due.** Reminders have no owner in the schema, so they go to the
whole board. Reminders with a null `remindAt` never notify — they're notes, not
alarms.

The reminder's own state is read **at queue time**, not at send time: `done` and
`archivedAt` are part of the job's `where`, and nothing re-reads the row before
the push goes out. Completing a reminder in the seconds between the two loops
still sends — and after a failed send backs off, that gap can stretch to hours.
The dispatcher is deliberately template-agnostic (one drain loop serves all ten
triggers, knowing nothing about reminders), so closing this would mean giving
templates a freshness hook. Not worth the concept for one trigger and a window
this small; revisit if a second clock-driven trigger ever needs it.

**6b — "Remind me at" on a to-do.** A personal alarm, set on the phone's
to-do screen: one `TaskReminder` row per (task, person), written through
`PUT /boards/:boardId/tasks/:taskId/reminder` (`{ remindAt }`, `null` clears it)
and read back with `GET /boards/:boardId/tasks/reminders/mine`, which lists only
the caller's upcoming ones. Any member can set one on any task, including one
they can't edit, since nobody else sees it. The same job picks these up and
pings only the person who set it, under the `REMINDERS` category, deep-linked
to the task. It stays quiet if the task is done or archived by then, or if that
person has left the band. Keyed
`task-reminder:{taskId}:{remindAtMs}:{userId}`, so a new time notifies again.
A fired reminder stays in the table; `/mine` simply stops returning it.

**6c — "Remind me at" on an event.** The same thing for shows, rehearsals and
meetings: one `EventReminder` row per (event, person), set from the event form
(saved alongside the event, so it can be picked while creating one) or from the
event screen, through `PUT /boards/:boardId/events/:eventId/reminder`, and read
back with `GET /boards/:boardId/events/reminders/mine`. Any member can set one
on any event, though only admins edit events. Only the person who set it is
pinged, deep-linked to the event; nothing is sent for an archived event or to
someone who has left. Keyed `event-reminder:{eventId}:{remindAtMs}:{userId}`.

The job runs at the **top of every minute** (a `@Cron`, so 3:00:00 rather than
some second counted from when the API booted), and as soon as it has queued
anything it kicks the dispatcher instead of leaving the push for its next
10-second tick. A reminder set for 3:00 is on the phone within a few seconds of
3:00. The queries are indexed range scans on `remindAt`.

Each reminder is handled **once**. After queueing, the job stamps `queuedFor`
with the `remindAt` it queued for, and its query skips rows where the two
match. Moving the reminder makes them differ again, so a rescheduled reminder
still fires. (Before 2026-12-05 a due reminder was re-read and re-queued, as a
dedupe no-op, every minute for the whole 24-hour look-back window.)

These are the only triggers that fire on a clock rather than on a mutation, and
it fires at an *absolute* instant (`remindAt`), not a wall-clock hour — so
unlike the two dropped triggers it needs no board-local hour selection and no
DST reasoning. `Board.timezone` still decides how the time is *rendered*.

## Considered and dropped

**Day-of show summary** (08:00 board-local, `SHOW` events, with the linked
tasks) — dropped. The band checks the board on a show day anyway, and they
already know when their own shows are. The creation and move pushes cover the
part that's actually news.

**Tasks due tomorrow** (18:00 board-local, one digest per assignee) — dropped
for the MVP. Not necessary; the To-Dos widget already shows what's due.

Both are still described in the plan if they're ever wanted. The `DUE_TASKS`
value stays in the `NotificationCategory` enum rather than being migrated away: it
costs nothing, and dropping an enum value is a migration that would have to be
reversed to bring the digest back.

## Channels

Push only. `NotificationDelivery` still carries a `NotificationChannel`
(`EMAIL` | `PUSH`), but `queue()` writes only `PUSH` rows since 2026-11-23.
`EMAIL` stays in the enum for the rows written before then; the dispatcher
marks any such row it meets `SUPPRESSED` ("email notifications are retired")
instead of sending it.

Each template (`apps/api/src/notifications/templates/index.ts`) renders a
`{ title, body }` from the payload snapshot, once, in the dispatcher.
`dedupeKey` is unique *with* the channel, from when one trigger wrote a row per
channel.

| | Push |
|---|---|
| Transport | Expo (prod) / noop everywhere else |
| Undeliverable means | recipient has no row in `DeviceToken` |
| Dead recipient handling | token deleted on `DeviceNotRegistered` |
| Idempotency | **none** — see below |

Push is a **no-op outside `NODE_ENV=production`**: a dev run must not be able to
buzz a real phone, and the destructive demo seed has to stay safe to re-run.
`PUSH_IN_DEV=true` in `apps/api/.env` is the one way round that, for testing the
phone app against a local API: Expo only delivers to tokens a signed-in phone
registered, and the seeded bandmates have none. It is never honoured under
`NODE_ENV=test`.

### Device tokens

`DeviceToken` is one row per *install*, not per user — the same person on a
phone and a tablet is two rows and both should ring. Deliberately **not**
board-scoped: a token belongs to a device, which belongs to a person who may be
in several bands. Which boards may notify them is a preference question.

`POST /me/devices` upserts on `(userId, token)`. Re-registering on every launch
must touch one row rather than accumulate them, or a notification would arrive
once per launch the user ever made.

The token is unique **per user, not globally**, and `register` never writes
`userId` on update — so it can never rewrite another account's row in place.
It does, in the same transaction, **delete any other account's row for that
token**: the newest registration claims the device.

That ordering is a judgement call, because nothing here can tell a legitimate
handover from someone who has merely learned a token:

- Leave other rows alone, and a phone passed from one bandmate to another keeps
  putting the *previous* owner's notification titles and bodies on the new
  owner's lock screen until they sign out of a device they no longer hold.
- Remove them, and anyone who knows a token can take it, stopping its owner's
  notifications.

The first is a live content leak on an ordinary action. The second needs an
attacker who already holds a token that exists only on that device and in this
API — at which point they very likely have the session too. So the leak is the
one worth closing. `DELETE /me/devices/:token` stays scoped to the caller's own
tokens.

`lastSeenAt` is written on every registration but **nothing reads it** — there
is no prune job. Dead tokens are removed reactively, when Expo answers a send
with `DeviceNotRegistered`, which covers the case that matters: an app deleted
or its permissions revoked. A sweep over `lastSeenAt` would only catch installs
that stopped being opened without being uninstalled, and those still accept
pushes.

A push carries `boardId`, `template`, and the entity id (`taskId` / `eventId` /
`entryId`)
from the delivery's payload, so a tap opens the thing the notification is about
rather than the board root. The ids are **whitelisted, not spread** — the
payload is a template's render snapshot and also holds comment excerpts and task
titles, none of which belongs in a push payload the OS logs.

**Push has no idempotency guard.** Expo's message format has no key for it
(`id` appears only on the ticket it returns), so if the `SENT` write fails after
a successful send, the delivery re-queues and the phone is notified again. The
`dedupeKey` is passed as `collapseId` instead, which makes the repeat *replace*
the earlier notification on the device rather than stack beside it.

**`expo-server-sdk` is not used.** It is the official client. It is ESM-only,
which kept it out while the API was CommonJS and tested with ts-jest. Since
2026-12-02 the API is an ES module tested with Vitest, so that wall is gone,
but the swap was left alone: the SDK retries rate-limited requests itself and
throws its own errors, which would change how failures reach the dispatcher's
backoff, and the transport's tests are written against the `fetch` request.
`ExpoPushTransport` speaks to `https://exp.host/--/api/v2/push/send` over
`fetch`; the endpoint, the request shape, the 100-message chunk limit and the
`DeviceNotRegistered` sentinel were all read off `expo-server-sdk@7.2.0` rather
than recalled, and the receipt endpoint and its 300-id limit off
`expo-server-sdk@8.0.0`.

### Where the mute setting lives

The per-category mute is a `NotificationPreference` row with channel **`EMAIL`**,
for history's sake: those rows were written when notifications also went by
email, and the dispatcher has always read them as the mute for the push too.
`GET/PUT /boards/:id/notification-preferences` reads and writes them unchanged,
so nothing had to be migrated when email was dropped. There is one setting per
category; no `PUSH` rows are written.

## Suppression rules

A push is not sent when any of these hold at send time:

- The recipient caused the event (all triggers).
- The recipient has turned that category off in their preferences.
- The recipient is no longer a member of the board.
- The recipient has no registered device.
- A matching `dedupeKey` already exists in `NotificationDelivery`.

Note what is **not** on that list: the state of the row the push is *about*.
Only the recipient is re-checked at send time. See trigger 6 above.

## Preferences

Stored per user **per board** — someone in two bands can be loud in one and
quiet in the other. Categories are coarser than triggers on purpose:

| Category | Covers triggers |
|---|---|
| `mentions` | 1 |
| `assignments` | 2, 3 |
| `schedule` | 4, 5, 9, 10, 11 |
| `reminders` | 6, 6b, 6c |
| `approvals` (shown as "Paybacks") | 7, 8 |

All default to on. They are set in the band's Settings on the phone (and on
the web settings page).

## Timezones

No trigger fires at a wall-clock hour any more, so nothing *selects* on
timezone — but every timestamp in a body still has to be rendered in one.
`Board.timezone` (IANA name) is the source of truth — a band shares a
rehearsal room and a local time — and defaults to `America/Los_Angeles` at the
schema level, so every existing board already has a usable value.
Timestamps in push text are rendered in board-local time with the zone
abbreviation shown, so nobody has to do the maths.

## Delivery, retries, and failure

- Sends happen **after** the database transaction commits, never inside it. A
  push outage must not roll back a task assignment. A trigger only writes a
  `QUEUED` row in its own transaction; the dispatcher sends it.
- **The dispatcher works in batches.** Every 10 seconds (or right away when the
  reminder job kicks it) it claims up to 100 due rows in one statement
  (`FOR UPDATE SKIP LOCKED`, so several API instances each take different
  rows), reads suppression for the whole batch in five queries, and sends every
  push in as few Expo requests as fit: one message per device, 100 to a
  request, a person's devices kept in one request. It keeps claiming until a
  batch comes back short, up to 50 batches a tick. One instance never runs two
  drains at once. A request that fails fails only the pushes it carried; the
  rest are recorded as sent. Throughput is bounded by Expo (about 600 pushes a
  second per project), not by the loop.
- A failed send is recorded on the `NotificationDelivery` row with its error
  and retried with backoff. Retries are bounded; after the last one the row is
  `FAILED` and reported to Sentry.
- A row is marked `SENDING` (and `claimedAt` stamped) before Expo is called. If
  the API stops mid-send, say during a deploy, the row would stay there forever,
  so every dispatcher tick first puts back any row that has been `SENDING` for
  more than 5 minutes (`STALE_CLAIM_MS`): `QUEUED` and due now, or `FAILED` if
  it has used every retry. Each sweep that finds one is reported to Sentry. The
  Expo request times out after 30 seconds, so a live send never looks
  abandoned. A push that did go out before the stop is sent again, and replaces
  the first on the phone (same collapse id).
- **Receipts are read.** Expo's ticket only says Expo accepted the push; the
  receipt, available a little later, says whether Apple or Google did. Each
  ticket is kept in `PushTicket` (with its device token), and every 15 minutes
  `PushReceiptsJob` asks for receipts on tickets at least 15 minutes old.
  `DeviceNotRegistered` (the app was deleted) prunes that token; any other
  error (`MessageTooBig`, `InvalidCredentials`, …) is counted and reported to
  Sentry once per run. Read tickets are deleted, and so is any ticket older
  than a day, when Expo has dropped its receipt. The noop transport returns no
  tickets, so dev never has any.
- **History is trimmed.** `NotificationCleanupJob` runs daily at 11:00 UTC and
  deletes finished rows (`SENT`, `SUPPRESSED`, `FAILED`) whose `sendAfter` is
  over 7 days old, 5,000 at a time. Queued and sending rows are never
  touched. Nothing reads old rows; they only exist to dedupe a trigger firing
  twice, which happens within seconds (or, for reminders, within the day).
- Resend's bounce and complaint webhook (`POST /webhooks/resend`) still writes
  `EmailSuppression`, but since notification emails were removed nothing reads
  that table: account mail (invites, sign-up codes) is sent regardless.

## Local development

Account mail is routed to **Mailpit**, the local Supabase stack's mail catcher,
instead of Resend whenever `NODE_ENV !== 'production'`. The web UI is at
`127.0.0.1:54324`. Mailpit's SMTP port is published via `smtp_port = 54325`
under `[inbucket]` in [supabase/config.toml](../supabase/config.toml); it ships
commented out upstream, so a fresh clone needs `npx supabase stop && npx
supabase start` after checking out that change.

`npm run push:test -w apps/api` queues a diagnostic push to `PUSH_TEST_EMAIL`'s
phone (needs the API running and, locally, `PUSH_IN_DEV=true`) — the fastest way
to check the pipeline.

The demo seed (`npm run db:seed -w apps/api`) must never notify anyone: its
synthetic bandmates have no devices, and seeding writes no notification rows.

## Invites

`InviteMailer` asks Better Auth for a 6-digit `sign-in` code, and Better Auth
hands it to `InviteCodeMail` (`apps/api/src/invites/invite-code.mail.ts`),
which renders the invite and sends it through the same `MailTransport` as
every other email: Mailpit in development, Resend in production. It carries a
link to the web's `/auth/callback?email=…&code=…` and the same code for the
phone. Codes last an hour, allow three wrong tries and work once.

Invites skip the notification machinery on purpose: no preference check, no
unsubscribe link. An invite is an account email, not a
notification. The code route is public (the phone needs it), so
`InviteCodeMail` only mails addresses with a pending invite; a request for
anyone else sends nothing. Someone whose account email is already verified
gets no email: their pending invite is matched by email the next time they
sign in. An account whose email isn't verified (a password sign-up that never
entered its [sign-up code](#sign-up-codes)) does get the code, because `/me/bootstrap` only accepts invites for a verified email,
and signing in with the code is what verifies it. Better Auth then drops any
password or session the account had from before, so whoever signed up with
someone else's address loses it.

## Sign-up codes

A password sign-up has to confirm its email before it gets a session
(`requireEmailVerification` in `apps/api/src/auth/better-auth.ts`). Better
Auth's email-code plugin stands in for its link email and asks for an
`email-verification` code on sign-up, on signing in unconfirmed, and on "Send
a new code" (`POST /api/auth/email-otp/send-verification-otp`). `VerifyEmailMail`
(`apps/api/src/auth/verify-email.mail.ts`) mails it through the same
`MailTransport`: subject "<code> is your Band Wall code", the code and nothing
else. Entering it (`POST /api/auth/email-otp/verify-email`) marks the email
verified and signs the person in. Codes last an hour, allow three wrong tries
and work once, like invite codes.

Like invites, these skip the notification machinery. The resend route is
public, so `VerifyEmailMail` only mails an account that exists and isn't
verified yet; anyone else gets nothing. Invited accounts never see this step:
signing in with an invite code already verifies the email.

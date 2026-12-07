# Availability polls

> **Status:** built on `feat/availability-polls` (2026-12-05), phone only. Not
> merged or deployed. Needs the `20261205210000_availability_polls` migration.
> Web shows nothing yet: the Availability widget is filtered out of the web
> grid, and poll rows are kept out of the web notifications bell.

An admin asks some of the band when they're free. Two kinds:

- **Confirm Availability** asks about one day, and optionally a time:
  "Are you available on December 10 at 7 PM?" Everyone asked answers Yes or No.
- **Find Availability** asks about a span of days (up to 31, first to last),
  with any days the band can't do untapped. Everyone marks the days they're
  free. With **Find Time** on, they also enter the times they're free on each
  of those days (30-minute steps, "Midnight" as the last end), and can copy one
  day's times to all their free days. Band Wall then works out the times that
  suit everyone.

## Rules (decided with Elton, 2026-12-05)

| Question | Decision |
|---|---|
| Who starts a poll | Admins only (`poll.manage`). |
| What it's for | Picked when it's made: Rehearsal (default), Meeting or Show. The title is optional and falls back to "Rehearsal availability". "Create event" opens that type's form. |
| Mandatory fields | Confirm: the day. Find: the first and last day. Everything else is optional. |
| Does the admin count | Yes. They're always on it. On a Confirm poll their answer starts as Yes; on Find they fill in their days like everyone else. "Everyone answered" includes them. |
| Who sees it | The whole band. Only the people picked can answer or count. |
| Changing an answer | Allowed until the poll closes. |
| Steps | 30 minutes. |
| Find span | Up to 31 days, first day to last. Untapped days are left out. |
| Nothing fits everyone | Recommended Meet Times falls back to what fits the most people, labelled "4 of 5". |
| Closing | Only by an admin, by hand (Close / Reopen), or by making the event. No deadline, no auto-close. |
| Nudge | An admin pings everyone who hasn't answered, at most once an hour per poll. |
| Making the event | An admin taps a recommended time (Find) or Create event (Confirm). The event form opens filled in: type, title, location, address, description as the first note, day and times. With no time, it starts at 7 PM. Saving it links the event to the poll and closes the poll. The band gets the usual "New rehearsal" push; no second one. |
| Removing a member | Their place on the band's polls is deleted, so a poll never waits on someone who can't answer. |

## Recommended Meet Times

`recommendMeetTimes` in `packages/shared/src/availability.ts`, tested in
`availability.spec.ts`. It works from **the people who have answered**:

- **Days only:** the days the most answerers are free (everyone, when it can).
- **Find Time:** each day is cut into 48 half hours. For the largest group size
  that has any stretch of at least the slider's length (30 min to 4 h), it
  lists each stretch as long as it runs, with who's free for all of it.
  Sliding longer can drop to fewer people when nothing that long fits everyone.

## Screens (phone)

- **Hub card "Availability".** One open poll: answered/asked ("3/5 answered ·
  Rehearsal availability"), a tall card lists who's waiting. Several: the
  number of open polls and how many need you. It takes the urgent accent while
  a poll is waiting on you. Empty: "No open polls". New boards and existing
  ones both get it (`DEFAULT_BOARD_LAYOUT`, `withShippedWidgets`).
- **Availability spoke.** Admins get Confirm Availability and Find
  Availability buttons; below, open polls then closed ones.
- **Poll screen** (`/board/:boardId/poll/:pollId`). The day(s), time, type,
  answered count, location and description. If you were asked a Confirm
  poll: Yes/No buttons. "Who was asked" has a tick, cross or clock per
  person; on a Find poll each person's "3/5 days" sits under their name, and
  your own row carries the Enter/Change availability button. Find polls add
  Recommended Meet Times once someone has answered (with the slider when Find
  Time is on, and a "Tap a time to create a rehearsal" hint for admins) and,
  also once someone has answered, everyone's availability: a
  heat map two days at a time, times down the left, deeper green where more
  people are free; tap a half hour to see who. Days-only polls show a bar per
  day instead. Admins get Create event, Nudge and Close/Reopen in the bottom
  capsule, and Delete in the header.
- **Your Availability** (`form/poll-answer?id=`). The poll's title, question
  and description, then its days as a calendar, all "not available" until tapped; with Find Time, time slots per
  free day. A time with only a start or only an end (or an end before its
  start) turns its day red at once and Save stays off. A tapped day whose time
  is still empty only turns red when you tap Save.
- **Start a poll** (`form/poll?poll=CONFIRM|FIND`). A one-line description of
  the poll kind sits at the top. On Find, From and To share one "Possible
  dates" box with an (i) (help topic `possibleDates`), and the calendar of days
  to ask about sits inside it.

## Notifications

Three push triggers, all in the Schedule category (see
[notifications.md](notifications.md)): `poll-created` to everyone asked but the
admin, which also writes a `POLL` inbox row; `poll-nudge`; and `poll-complete`
to the band's admins once the last person answers (once per poll, however many
times answers change after). Each carries `pollId`. Tapping the ask or the
nudge, or an unanswered `POLL` inbox row, opens the poll with `?answer=1`; on a
Find poll you can still answer, that goes straight on to Your Availability,
with the poll screen under it for Back. `poll-complete` just opens the poll.

## API

`/boards/:boardId/polls`: `GET` (list, `?open=true`), `GET /:pollId`,
`POST` (admin), `PUT /:pollId/answer` (whoever was asked), `POST /:pollId/nudge`,
`POST /:pollId/close`, `POST /:pollId/reopen`, `PUT /:pollId/event`,
`DELETE /:pollId` (all admin). Days are stored as `YYYY-MM-DD` in the band's
zone and times as minutes after midnight, so a poll reads the same anywhere.
Tables: `AvailabilityPoll`, `PollInvitee` (RLS on, no policies).

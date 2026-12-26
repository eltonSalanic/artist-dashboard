# Availability polls

> **Status:** merged into `main` (2026-12-07) and on staging, phone only. Its
> migration is `20261205210000_availability_polls`.
> **Fill-ins** (people outside the band, asked by link) are built on
> `feat/fill-in-availability` (2026-12-23), migration
> `20261223210000_poll_fill_ins`.
> **Who can go** (an event's headcount line and sheet, Confirm polls asked from an event) is
> built on `feat/event-people` (2026-12-26), migration
> `20261226190000_event_people`.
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
| Fill-ins | A poll can also ask up to 10 people outside the band. An admin types each one's name and sends them a link from their own phone. They answer on a web page, with no app or account, and count like everyone else. (2026-12-23) |
| What a fill-in sees | The poll's details and their own answer. Never who else was asked or what they said. |
| Nudge | An admin pings every bandmate who hasn't answered (a fill-in gets their link again instead), at most once an hour per poll. |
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

## Fill-ins

For someone who's only standing in and shouldn't join the band.

- **Asking.** Admins only. Under **Invite Others** when starting a poll, tap **Add someone**, type a name and tap the check,
  or tap **Add fill-in** on an open poll (`form/fill-in?id=`). Each unanswered
  one has a **Send link** button, which opens the share sheet with the question
  and their link. Tapping their row offers Send link and Remove from poll.
  The text goes out from the admin's own Messages, so there is no SMS provider,
  no cost and no opt-out to run.
- **The link** is `<API address>/a/<token>`, one per fill-in, 144 random bits.
  Whoever has it can answer as that person, so only admins can fetch it, and
  request logs and Sentry get `/a/***`. It works until the poll or the fill-in
  is deleted; a closed poll opens but takes no answers.
- **The page** is one HTML document rendered by the API
  (`fill-in-page.ts`, script in `fill-in-script.ts`), in the band's own colour,
  light and dark. The API serves it because the web app has no host yet and is
  client-only, while a link preview needs its tags in the first response.
- **The preview** Messages shows is `/a/<token>/preview.png`
  (`fill-in-preview.ts`): the band, the question and the day, drawn as an SVG
  and turned into a PNG by `@resvg/resvg-js` with the Figtree files in
  `apps/api/assets/fonts`. A band name outside Latin letters is left off the
  picture (Figtree can't draw it) and still shows in the link's title.
  `@resvg/resvg-js` is a native module, so `webpack.config.cjs` keeps it
  external.
- **On the band's side** a fill-in is an invitee with `fillIn: true`, whose
  `userId` is the id of their place on the poll. Their name reads
  "Sam (fill-in)" in the heat map. Adding one to a poll everyone had answered
  lets "everyone has answered" go out again when they do.

**Testing on a real phone:** Messages fetches the preview from the sender's
phone, and the link is built on the address the app uses for the API. A LAN
address opens only on the same Wi-Fi; use `npm run mobile:tunnel:cf` to send a
link that works anywhere.

## Who can go (event page)

Right under an event's title, one line with a people icon and the counts:
"3 can go · 1 can't · 2 pending" (an answer no one gave is left out; with no
one at all it reads "No one yet"). Tapping it opens **Who can go**, a native
sheet like Show status (grabber, the bar's title, sized to fit,
`/board/:boardId/event-people/:eventId`): the event's name with the counts
under it, then the band as "Alex R" (first name and last initial, a one-word
name as it is), each with a tick and a cross, then **Fill-ins** in muted
italics with Remove, Add someone, and Confirm at the bottom. VoiceOver reads
each name with its status ("can go", "can't go", "pending").

- **Tick and cross** set can go or can't go; pressing the filled one again
  clears it back to pending. A fill-in's Remove asks first: they come off the
  event and its polls, and their link stops working (404).
- **Who can change what** (`event.people`, admin only): everyone sets
  themselves; admins set anyone, add fill-ins (Add someone) and remove them.
  Other names aren't tappable for members. No pushes for these changes.
- **Confirm** (`poll.manage`) opens the Confirm form filled in from the event:
  its day, its times rounded out to half hours (an end on another day is left
  blank), title, venue and the event's fill-ins. The poll keeps `forEventId`.
  While that poll is open the button reads See the Confirm poll and opens it
  instead. Once the event is over (its end, or its start when it has none, is
  past) Confirm is hidden, but See the Confirm poll still shows. A
  poll asked from an event can't be turned into another event (its Create
  event button is gone; an Event tile links back instead).
- **Answers fill in the event.** Yes or No on a Confirm poll asked from the
  event, or the poll the event was made from, from members or fill-ins by
  link, shows on the event. Whichever was said last wins between the event page
  and a poll answer; a Clear on the page counts as saying something. Find
  polls don't set anyone, but their fill-ins show.
- **Fill-ins** on those polls show on the event, including ones added later.
  Adding one on the event adds them to the open poll asked from it (so they get
  a link); with none open they're a name only until a poll is sent. Names
  match ignoring case and spacing, and a name can only be on an event once.
- People who leave the band drop off the row; a deleted poll takes its answers
  with it, and the event keeps what was set on its page.

API: `GET /boards/:boardId/events/:eventId/people` →
`{ people: [{ userId, fillIn, name, available }], openPollId }` (no link
tokens), `PUT` the same path `{ userId | fillInName, available: true|false|null }`,
`POST …/people/fill-ins { name }`, `DELETE …/people/fill-ins?name=`. Table
`EventPerson` (one row per member or fill-in name, with `statusAt`), and
`AvailabilityPoll.forEventId` (set null if the event goes).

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
`DELETE /:pollId`, `POST /:pollId/fill-ins`,
`GET /:pollId/fill-ins/:inviteeId/link`, `DELETE /:pollId/fill-ins/:inviteeId`
(all admin). Public, for fill-ins: `GET /a/:token`, `GET /a/:token/preview.png`,
`PUT /a/:token/answer`, and `GET /a/assets/:file` for the page's fonts. Days are stored as `YYYY-MM-DD` in the band's
zone and times as minutes after midnight, so a poll reads the same anywhere.
Tables: `AvailabilityPoll`, `PollInvitee`, `EventPerson` (RLS on, no policies). `POST` takes an optional `forEventId` (an event in the band) for a Confirm poll asked from an event; see Who can go.

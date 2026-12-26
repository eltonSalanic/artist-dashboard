import {
  DAY_MINUTES,
  POLL_SLOT_MINUTES,
  localDay,
  type EventPersonDto,
} from '@artist/shared';

/** "Alex Rivera" → "Alex R"; one word stays as it is. */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return words[0] ?? '';
  return `${words[0]} ${words[words.length - 1][0].toUpperCase()}`;
}

/** What a screen reader says after the name. */
export function statusWords(available: boolean | null): string {
  return available === true ? 'can go' : available === false ? 'can’t go' : 'pending';
}

/** The count line under an event's title: "4 can go · 1 can't · 2 pending". */
export function headcount(list: readonly { available: boolean | null }[]): string {
  const yes = list.filter((p) => p.available === true).length;
  const no = list.filter((p) => p.available === false).length;
  const pending = list.length - yes - no;
  const parts = [
    yes > 0 ? `${yes} can go` : null,
    no > 0 ? `${no} can’t` : null,
    pending > 0 ? `${pending} pending` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'No one yet';
}

/**
 * What the Confirm button does: open the poll already asking, start one, or
 * nothing at all once the event is over (asking about a past date is no use).
 */
export function confirmAction(
  event: { startsAt: string; endsAt: string | null },
  openPollId: string | null,
  now: Date = new Date(),
): 'see' | 'confirm' | null {
  if (openPollId) return 'see';
  const over = new Date(event.endsAt ?? event.startsAt).getTime() < now.getTime();
  return over ? null : 'confirm';
}

export type PersonAction = 'yes' | 'no' | 'clear' | 'remove';

/**
 * What tapping a name offers, or nothing when it isn't theirs to change:
 * everyone sets themselves, admins set anyone and remove fill-ins.
 */
export function personActions(
  person: EventPersonDto,
  me: string | null,
  manage: boolean,
): PersonAction[] {
  const self = !person.fillIn && person.userId === me;
  if (!self && !manage) return [];
  const out: PersonAction[] = ['yes', 'no'];
  if (person.available !== null) out.push('clear');
  if (person.fillIn && manage) out.push('remove');
  return out;
}

/**
 * Where Confirm goes: the open poll started from the event, or the Confirm
 * form filled in from it (its day, its times rounded out to the poll's half
 * hours, an end on another day left for the admin, its title and venue).
 */
export function confirmHref(
  boardId: string,
  event: {
    id: string;
    type: string;
    title: string;
    startsAt: string;
    endsAt: string | null;
    location: string | null;
    address: string | null;
  },
  openPollId: string | null,
): string {
  if (openPollId) return `/board/${boardId}/poll/${openPollId}`;
  const starts = new Date(event.startsAt);
  const day = localDay(starts);
  const start = floorSlot(minuteOfDay(starts));
  const ends = event.endsAt ? new Date(event.endsAt) : null;
  const end =
    ends && localDay(ends) === day
      ? Math.min(ceilSlot(minuteOfDay(ends)), DAY_MINUTES)
      : null;
  const params = new URLSearchParams({
    poll: 'CONFIRM',
    type: event.type,
    eventId: event.id,
    day,
    start: String(start),
  });
  if (end !== null && end > start) params.set('end', String(end));
  params.set('title', event.title);
  if (event.location) params.set('location', event.location);
  if (event.address) params.set('address', event.address);
  return `/board/${boardId}/form/poll?${params.toString()}`;
}

const minuteOfDay = (date: Date) => date.getHours() * 60 + date.getMinutes();
const floorSlot = (m: number) => Math.floor(m / POLL_SLOT_MINUTES) * POLL_SLOT_MINUTES;
const ceilSlot = (m: number) => Math.ceil(m / POLL_SLOT_MINUTES) * POLL_SLOT_MINUTES;

import type { EventType } from './enums';
import {
  DAY_MINUTES,
  POLL_SLOT_MINUTES,
  type DayAnswer,
  type PollDto,
  type PollInviteeDto,
  type TimeSlot,
} from './dto/poll.dto';

/**
 * The arithmetic behind availability polls: wording, day spans, and finding
 * the times that work. Pure and shared, so the phone and the API word a poll
 * the same way and the recommendation is tested without a screen.
 */

const EVENT_NOUN: Record<EventType, string> = {
  SHOW: 'Show',
  REHEARSAL: 'Rehearsal',
  MEETING: 'Meeting',
};

/** Thirty-minute cells in a day: the rows of the heat map. */
export const DAY_CELLS = DAY_MINUTES / POLL_SLOT_MINUTES;

/** The poll's own title, or "Rehearsal availability" when it has none. */
export function pollTitle(poll: { title: string | null | undefined; eventType: EventType }): string {
  const title = poll.title?.trim();
  return title ? title : `${EVENT_NOUN[poll.eventType]} availability`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** A YYYY-MM-DD day as a UTC midnight, so no zone can move it. */
function dayDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** "Dec 10", "Wed, Dec 10" with `weekday`, "December 10" with `long`. */
export function formatPollDay(
  day: string,
  opts: { weekday?: boolean; long?: boolean } = {},
): string {
  const d = dayDate(day);
  const month = (opts.long ? LONG_MONTHS : MONTHS)[d.getUTCMonth()];
  const text = `${month} ${d.getUTCDate()}`;
  return opts.weekday ? `${WEEKDAYS[d.getUTCDay()]}, ${text}` : text;
}

/** The weekday of a day, 0 for Sunday. */
export function pollWeekday(day: string): number {
  return dayDate(day).getUTCDay();
}

/** "7 PM", "7:30 PM", "12 AM"; the end of the day reads "Midnight". */
export function formatMinute(minute: number): string {
  if (minute >= DAY_MINUTES) return 'Midnight';
  const h24 = Math.floor(minute / 60);
  const m = minute % 60;
  const suffix = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** "11 AM – 1 PM". */
export function formatSlot(slot: TimeSlot): string {
  return `${formatMinute(slot.start)} – ${formatMinute(slot.end)}`;
}

/** "2 hours", "90 minutes", "1 hour". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  if (minutes % 60 === 0) return minutes === 60 ? '1 hour' : `${minutes / 60} hours`;
  return `${(minutes / 60).toFixed(1).replace(/\.0$/, '')} hours`;
}

/** A day `n` days after `day` (negative goes back). */
export function addDays(day: string, n: number): string {
  const d = dayDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Every day from `from` to `to`, both included. Empty when `to` is earlier. */
export function daySpan(from: string, to: string): string[] {
  const out: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) out.push(day);
  return out;
}

/** A local Date's calendar day, YYYY-MM-DD. */
export function localDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * The question a poll asks, as the push and the poll screen put it:
 * "Are you available on December 10 at 7 PM?" or
 * "Enter your availability for Dec 10 – Dec 20".
 */
export function pollQuestion(
  poll: Pick<PollDto, 'kind' | 'days' | 'startMinute' | 'endMinute'>,
): string {
  const first = poll.days[0];
  if (poll.kind === 'CONFIRM') {
    const at =
      poll.startMinute == null
        ? ''
        : poll.endMinute == null
          ? ` at ${formatMinute(poll.startMinute)}`
          : ` from ${formatMinute(poll.startMinute)} to ${formatMinute(poll.endMinute)}`;
    return `Are you available on ${formatPollDay(first, { long: true })}${at}?`;
  }
  const last = poll.days[poll.days.length - 1];
  return first === last
    ? `Enter your availability for ${formatPollDay(first)}`
    : `Enter your availability for ${formatPollDay(first)} – ${formatPollDay(last)}`;
}

/** The same question put to a fill-in, who reads it in a text message. */
export function fillInQuestion(
  poll: Pick<PollDto, 'kind' | 'days' | 'startMinute' | 'endMinute'>,
): string {
  if (poll.kind === 'CONFIRM') return pollQuestion(poll);
  const first = poll.days[0];
  const last = poll.days[poll.days.length - 1];
  return first === last
    ? `When are you free on ${formatPollDay(first)}?`
    : `When are you free, ${formatPollDay(first)} – ${formatPollDay(last)}?`;
}

/** The text an admin sends a fill-in; their link goes with it. */
export function fillInMessage(
  poll: Pick<PollDto, 'kind' | 'days' | 'startMinute' | 'endMinute'>,
  bandName: string,
): string {
  return `${fillInQuestion(poll)} Let ${bandName} know here, no app needed:`;
}

/** "Sam (fill-in)": a name in a list that mixes bandmates and fill-ins. */
export function inviteeLabel(invitee: Pick<PollInviteeDto, 'displayName' | 'fillIn'>): string {
  return invitee.fillIn ? `${invitee.displayName} (fill-in)` : invitee.displayName;
}

/** Slots sorted, with overlapping and touching ones joined. */
export function mergeSlots(slots: TimeSlot[]): TimeSlot[] {
  const sorted = [...slots].sort((a, b) => a.start - b.start);
  const out: TimeSlot[] = [];
  for (const slot of sorted) {
    const last = out[out.length - 1];
    if (last && slot.start <= last.end) last.end = Math.max(last.end, slot.end);
    else out.push({ ...slot });
  }
  return out;
}

/** Who has answered: the people the results are worked out from. */
export function answered(invitees: PollInviteeDto[]): PollInviteeDto[] {
  return invitees.filter((i) => i.answeredAt !== null);
}

/** An invitee's answer for one day, or null when they are not free that day. */
function dayOf(invitee: PollInviteeDto, day: string): DayAnswer | null {
  return invitee.days?.find((d) => d.day === day) ?? null;
}

/**
 * Is this person free for the whole of [start, end) on `day`? A poll that asks
 * days only treats a free day as free all day.
 */
function freeFor(
  invitee: PollInviteeDto,
  day: string,
  findTime: boolean,
  start: number,
  end: number,
): boolean {
  const answer = dayOf(invitee, day);
  if (!answer) return false;
  if (!findTime) return true;
  return mergeSlots(answer.slots).some((s) => s.start <= start && s.end >= end);
}

/**
 * The heat map's column for one day: for each 30-minute cell, who is free.
 * Only people who have answered are counted.
 */
export function heatColumn(
  poll: Pick<PollDto, 'findTime'>,
  invitees: PollInviteeDto[],
  day: string,
): string[][] {
  const cells: string[][] = Array.from({ length: DAY_CELLS }, () => []);
  for (const invitee of answered(invitees)) {
    for (let c = 0; c < DAY_CELLS; c++) {
      const start = c * POLL_SLOT_MINUTES;
      if (freeFor(invitee, day, poll.findTime, start, start + POLL_SLOT_MINUTES)) {
        cells[c].push(invitee.userId);
      }
    }
  }
  return cells;
}

export interface MeetOption {
  day: string;
  /** Null when the poll asks days only. */
  start: number | null;
  end: number | null;
  /** Who is free for the whole option. */
  userIds: string[];
}

export interface MeetTimes {
  /** How many people the times are worked out from (who has answered). */
  answered: number;
  /** How many were asked. */
  invited: number;
  /** How many are free in every option below; equals `answered` when everyone fits. */
  free: number;
  options: MeetOption[];
}

/**
 * "Recommended Meet Times": the days, or the stretches of time, when everyone
 * who has answered is free, at least `minMinutes` long. When nothing fits
 * everyone, the best that fits the most people ("4 of 5"). Stretches are as
 * long as they run, so a slider over `minMinutes` only ever hides options.
 */
export function recommendMeetTimes(
  poll: Pick<PollDto, 'days' | 'findTime' | 'kind'>,
  invitees: PollInviteeDto[],
  minMinutes = POLL_SLOT_MINUTES,
): MeetTimes {
  const people = answered(invitees);
  const base = { answered: people.length, invited: invitees.length };
  if (poll.kind !== 'FIND' || people.length === 0) {
    return { ...base, free: 0, options: [] };
  }

  if (!poll.findTime) {
    const byDay = poll.days.map((day) => ({
      day,
      start: null,
      end: null,
      userIds: people.filter((p) => dayOf(p, day)).map((p) => p.userId),
    }));
    const best = Math.max(...byDay.map((d) => d.userIds.length));
    if (best === 0) return { ...base, free: 0, options: [] };
    return { ...base, free: best, options: byDay.filter((d) => d.userIds.length === best) };
  }

  const minCells = Math.max(1, Math.ceil(minMinutes / POLL_SLOT_MINUTES));
  const columns = poll.days.map((day) => ({ day, cells: heatColumn(poll, people, day) }));
  for (let need = people.length; need >= 1; need--) {
    const options: MeetOption[] = [];
    for (const { day, cells } of columns) {
      let c = 0;
      while (c < DAY_CELLS) {
        if (cells[c].length < need) {
          c++;
          continue;
        }
        // Grow the run while the same `need` people (or more) stay free.
        let end = c;
        let together = cells[c];
        while (end + 1 < DAY_CELLS) {
          const next = together.filter((id) => cells[end + 1].includes(id));
          if (next.length < need) break;
          together = next;
          end++;
        }
        if (end - c + 1 >= minCells) {
          options.push({
            day,
            start: c * POLL_SLOT_MINUTES,
            end: (end + 1) * POLL_SLOT_MINUTES,
            userIds: together,
          });
        }
        c = end + 1;
      }
    }
    if (options.length > 0) return { ...base, free: need, options };
  }
  return { ...base, free: 0, options: [] };
}

/** Has everyone who was asked answered? */
export function everyoneAnswered(invitees: PollInviteeDto[]): boolean {
  return invitees.length > 0 && invitees.every((i) => i.answeredAt !== null);
}

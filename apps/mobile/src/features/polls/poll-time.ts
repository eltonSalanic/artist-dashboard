import { DAY_MINUTES, POLL_SLOT_MINUTES, formatMinute, localDay } from '@artist/shared';

/**
 * The phone's side of poll days and times: turning a poll's calendar day and
 * minutes into the local `Date`s the event form takes, and back.
 */

/** A poll day at a minute past midnight, as a local Date. 1440 rolls to the next day. */
export function pollDate(day: string, minute = 0): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 0, minute);
}

/** A local Date's day, as a poll stores it. */
export const dayOf = (date: Date): string => localDay(date);

/** Every half hour of a day, plus midnight at the end when `withEnd`. */
export function halfHours(withEnd = false): number[] {
  const out: number[] = [];
  for (let m = 0; m < DAY_MINUTES; m += POLL_SLOT_MINUTES) out.push(m);
  if (withEnd) out.push(DAY_MINUTES);
  return out;
}

export const minuteLabel = formatMinute;

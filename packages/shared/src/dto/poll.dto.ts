import { z } from 'zod';
import { EventTypes, type EventType, type PollKind } from '../enums';

/**
 * Availability polls. Days are calendar days in the band's timezone
 * ("2026-12-10") and times are minutes after midnight on that day, in 30-minute
 * steps; 1440 is midnight at the end of the day. Nothing here is an instant, so
 * a poll reads the same in every zone.
 */

/** The step every time in a poll snaps to. */
export const POLL_SLOT_MINUTES = 30;
/** Minutes in a day: the latest a slot can end ("midnight"). */
export const DAY_MINUTES = 1440;
/** How long an admin waits between nudges on one poll. */
export const NUDGE_WAIT_MINUTES = 60;
/** The longest span a Find poll can ask about, first day to last. */
export const POLL_MAX_SPAN_DAYS = 31;

/** How many people outside the band one poll can ask. */
export const POLL_MAX_FILL_INS = 10;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const pollDaySchema = z
  .string()
  .regex(DAY_RE, 'Use YYYY-MM-DD')
  .refine((day) => !Number.isNaN(Date.parse(`${day}T00:00:00Z`)), 'Not a date');

export const pollMinuteSchema = z
  .number()
  .int()
  .min(0)
  .max(DAY_MINUTES)
  .refine((m) => m % POLL_SLOT_MINUTES === 0, 'Times go in 30-minute steps');

export const timeSlotSchema = z
  .object({ start: pollMinuteSchema, end: pollMinuteSchema })
  .refine((slot) => slot.end > slot.start, {
    message: 'A slot must end after it starts',
    path: ['end'],
  });
export type TimeSlot = z.infer<typeof timeSlotSchema>;

/** Whole days between two YYYY-MM-DD dates. */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000,
  );
}

/**
 * A fill-in: someone outside the band, known to the poll only by the name an
 * admin typed. They answer from a private link, with no account.
 */
export const fillInNameSchema = z.string().trim().min(1, 'Add their name').max(60);

const common = {
  eventType: z.enum(EventTypes),
  title: z.string().trim().max(200).optional(),
  description: z.string().max(10_000).optional(),
  location: z.string().trim().max(300).optional(),
  address: z.string().trim().max(500).optional(),
  /**
   * Who is asked. The creator is always added, whether or not they are listed;
   * everyone else must be in the band (the server checks).
   */
  inviteeIds: z.array(z.uuid()).max(200),
  /** Names of people outside the band to ask by link. */
  fillIns: z.array(fillInNameSchema).max(POLL_MAX_FILL_INS).optional(),
  /**
   * The event this poll asks about, when it was started from the event's
   * page. Its answers then show on the event (who can go).
   */
  forEventId: z.uuid().optional(),
};

export const createConfirmPollSchema = z
  .object({
    kind: z.literal('CONFIRM'),
    ...common,
    day: pollDaySchema,
    startMinute: pollMinuteSchema.nullish(),
    endMinute: pollMinuteSchema.nullish(),
  })
  .refine((p) => p.endMinute == null || p.startMinute != null, {
    message: 'Pick a start time before an end time',
    path: ['endMinute'],
  })
  .refine(
    (p) => p.endMinute == null || p.startMinute == null || p.endMinute > p.startMinute,
    { message: 'The end must be after the start', path: ['endMinute'] },
  );

export const createFindPollSchema = z
  .object({
    kind: z.literal('FIND'),
    ...common,
    /** The span with the days the admin untapped left out. */
    days: z.array(pollDaySchema).min(1).max(POLL_MAX_SPAN_DAYS),
    findTime: z.boolean(),
  })
  .refine((p) => new Set(p.days).size === p.days.length, {
    message: 'A day is listed twice',
    path: ['days'],
  })
  .refine(
    (p) => {
      const sorted = [...p.days].sort();
      return daysBetween(sorted[0], sorted[sorted.length - 1]) < POLL_MAX_SPAN_DAYS;
    },
    { message: `Pick a span of ${POLL_MAX_SPAN_DAYS} days or less`, path: ['days'] },
  );

export const createPollSchema = z.discriminatedUnion('kind', [
  createConfirmPollSchema,
  createFindPollSchema,
]);
export type CreatePollDto = z.infer<typeof createPollSchema>;
export type CreateConfirmPollDto = z.infer<typeof createConfirmPollSchema>;
export type CreateFindPollDto = z.infer<typeof createFindPollSchema>;

/** One day someone is free, and when (empty when the poll asks days only). */
export const dayAnswerSchema = z.object({
  day: pollDaySchema,
  slots: z.array(timeSlotSchema).max(48),
});
export type DayAnswer = z.infer<typeof dayAnswerSchema>;

/**
 * An answer. A Confirm poll takes `available`; a Find poll takes `days`, the
 * days the person is free (every other day reads as not available). The server
 * checks the right one is there for the poll's kind.
 */
export const answerPollSchema = z.object({
  available: z.boolean().optional(),
  days: z.array(dayAnswerSchema).max(POLL_MAX_SPAN_DAYS).optional(),
});
export type AnswerPollDto = z.infer<typeof answerPollSchema>;

export const addFillInSchema = z.object({ name: fillInNameSchema });
export type AddFillInDto = z.infer<typeof addFillInSchema>;

/**
 * A fill-in's private link. A path, not a full URL: the page is served by the
 * API, and the phone already knows the API's address wherever it runs. Only
 * admins can fetch it, since whoever holds it can answer as the fill-in.
 */
export interface FillInLinkDto {
  inviteeId: string;
  name: string;
  path: string;
}

/** Linking the event made from a poll; it also closes the poll. */
export const linkPollEventSchema = z.object({ eventId: z.uuid() });
export type LinkPollEventDto = z.infer<typeof linkPollEventSchema>;

export const pollQuerySchema = z.object({
  /** Only open polls ("true") or everything (default). */
  open: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type PollQueryDto = z.infer<typeof pollQuerySchema>;

export interface PollInviteeDto {
  /** The bandmate's user id. A fill-in has no account: theirs is the id of their place on the poll. */
  userId: string;
  /** Someone outside the band, asked by link. */
  fillIn: boolean;
  displayName: string;
  avatarUrl: string | null;
  /** ISO instant, or null while they haven't answered. */
  answeredAt: string | null;
  /** Confirm polls: their yes or no. */
  available: boolean | null;
  /** Find polls: the days they are free. */
  days: DayAnswer[] | null;
}

export interface PollDto {
  id: string;
  boardId: string;
  kind: PollKind;
  eventType: EventType;
  title: string | null;
  description: string | null;
  location: string | null;
  address: string | null;
  /** Confirm: one day. Find: every day asked about, sorted. */
  days: string[];
  startMinute: number | null;
  endMinute: number | null;
  findTime: boolean;
  closedAt: string | null;
  eventId: string | null;
  /** The event the poll asks about, if it was started from one. */
  forEventId: string | null;
  nudgedAt: string | null;
  createdAt: string;
  createdBy: { id: string; displayName: string } | null;
  invitees: PollInviteeDto[];
}

/** Can go (true), can't (false), or nothing said / cleared (null). */
export const setEventPersonSchema = z
  .object({
    userId: z.uuid().optional(),
    fillInName: fillInNameSchema.optional(),
    available: z.boolean().nullable(),
  })
  .refine((d) => (d.userId == null) !== (d.fillInName == null), {
    message: 'Pick a bandmate or a fill-in',
  });
export type SetEventPersonDto = z.infer<typeof setEventPersonSchema>;

export const eventFillInSchema = z.object({ name: fillInNameSchema });
export type EventFillInDto = z.infer<typeof eventFillInSchema>;

/** One person on an event's "who can go" row. */
export interface EventPersonDto {
  /** The bandmate's user id; null for a fill-in. */
  userId: string | null;
  fillIn: boolean;
  /** A bandmate's display name, or the fill-in's name. */
  name: string;
  available: boolean | null;
}

export interface EventPeopleDto {
  people: EventPersonDto[];
  /** The open Confirm poll started from this event, if there is one. */
  openPollId: string | null;
}

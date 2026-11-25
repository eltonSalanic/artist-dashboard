import { z } from 'zod';
import { EventTypes } from '../enums';

export const createEventSchema = z
  .object({
    type: z.enum(EventTypes),
    title: z.string().trim().min(1).max(200),
    description: z.string().max(10_000).optional(),
    /** The venue's name. */
    location: z.string().trim().max(300).optional(),
    /** The venue's street address; the only thing that opens a maps app. */
    address: z.string().trim().max(500).optional(),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime().nullish(),
    /** Shows only; left out, a new show starts in the board's default. */
    showStatusId: z.uuid().optional(),
  })
  .refine((e) => !e.endsAt || e.endsAt >= e.startsAt, {
    message: 'endsAt must be after startsAt',
    path: ['endsAt'],
  });
export type CreateEventDto = z.infer<typeof createEventSchema>;

export const updateEventSchema = z
  .object({
    type: z.enum(EventTypes),
    title: z.string().trim().min(1).max(200),
    description: z.string().max(10_000).nullable(),
    location: z.string().trim().max(300).nullable(),
    address: z.string().trim().max(500).nullable(),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime().nullable(),
    showStatusId: z.uuid(),
  })
  .partial();
export type UpdateEventDto = z.infer<typeof updateEventSchema>;

export const eventQuerySchema = z.object({
  type: z.enum(EventTypes).optional(),
  /** Only events starting at/after this instant. */
  from: z.iso.datetime().optional(),
  /** Only events starting before this instant. */
  to: z.iso.datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  showStatusId: z.uuid().optional(),
  /**
   * Cancelled shows are left out of lists (widgets, upcoming counts) unless
   * asked for. Query strings carry text, so only the literal "true" counts.
   */
  includeCancelled: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type EventQueryDto = z.infer<typeof eventQuerySchema>;

/**
 * "Remind me at" on a show, rehearsal or meeting. Personal, like a to-do's:
 * only whoever sets it is pinged. `null` clears it.
 */
export const setEventReminderSchema = z.object({
  remindAt: z.iso.datetime().nullable(),
});
export type SetEventReminderDto = z.infer<typeof setEventReminderSchema>;

/** One of the caller's own upcoming event reminders. */
export interface EventReminderDto {
  eventId: string;
  remindAt: string;
}

/** What setting or clearing one answers: the time, or `null` once cleared. */
export interface SetEventReminderResult {
  eventId: string;
  remindAt: string | null;
}

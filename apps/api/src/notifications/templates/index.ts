import { formatDate, formatDateTime } from './format.js';

/**
 * Lock-screen wording: what happened in the title, the substance in the body.
 * Notifications are push only; the emails they used to send as well were
 * dropped on 2026-11-23 (docs/notifications.md).
 */
export interface RenderedNotification {
  title: string;
  body: string;
}

export interface TemplateContext {
  boardName: string;
  /** The board's IANA zone — every rendered timestamp is in it. */
  timezone: string;
}

/**
 * Templates are plain functions of a snapshot payload, never of the database.
 * The payload was frozen when the delivery was queued, so a push sent minutes
 * later still describes what actually happened.
 */
export type TemplateRenderer = (
  payload: Record<string, unknown>,
  ctx: TemplateContext,
) => RenderedNotification;

const str = (payload: Record<string, unknown>, key: string): string =>
  typeof payload[key] === 'string' ? payload[key] : '';

/** SHOW → "Show", REHEARSAL → "Rehearsal". Titles read better in prose. */
const eventNoun = (type: string): string =>
  type ? type.charAt(0) + type.slice(1).toLowerCase() : 'Event';

/**
 * Dev/ops smoke test: proves the whole pipe — queue, claim, render, transport —
 * without waiting for a real trigger (`npm run push:test`).
 */
const diagnostic: TemplateRenderer = (payload) => ({
  title: 'Band Wall test',
  body: str(payload, 'note') || 'Nothing to report. The pipe works.',
});

/** Trigger 1 — someone @mentioned you in a comment. */
const commentMention: TemplateRenderer = (payload) => {
  const actorName = str(payload, 'actorName') || 'Someone';
  const taskTitle = str(payload, 'taskTitle') || 'a task';
  const excerpt = str(payload, 'excerpt');
  return {
    title: `${actorName} mentioned you`,
    body: excerpt ? `On "${taskTitle}": ${excerpt}` : `On "${taskTitle}"`,
  };
};

/** Trigger 2 — you were added to a task. */
const taskAssigned: TemplateRenderer = (payload, ctx) => {
  const actorName = str(payload, 'actorName') || 'Someone';
  const taskTitle = str(payload, 'taskTitle') || 'a task';
  const dueDate = str(payload, 'dueDate');
  return {
    title: `New task: ${taskTitle}`,
    body: `${actorName} assigned it to you.${dueDate ? ` Due ${formatDate(dueDate, ctx.timezone)}.` : ''}`,
  };
};

/** Trigger 3 — you were taken off a task. */
const taskUnassigned: TemplateRenderer = (payload) => {
  const actorName = str(payload, 'actorName') || 'Someone';
  const taskTitle = str(payload, 'taskTitle') || 'a task';
  return {
    title: `You're unassigned from ${taskTitle}`,
    body: `${actorName} took you off it. Nothing needed from you.`,
  };
};

/** Trigger 4 — a show, rehearsal or meeting was added to the calendar. */
const eventCreated: TemplateRenderer = (payload, ctx) => {
  const noun = eventNoun(str(payload, 'type'));
  const title = str(payload, 'title') || 'Untitled';
  const location = str(payload, 'location');
  const when = formatDateTime(str(payload, 'startsAt'), ctx.timezone);
  return {
    title: `New ${noun.toLowerCase()}: ${title}`,
    body: location ? `${when} · ${location}` : when,
  };
};

/** Trigger 5 — the date or time moved. Says what it was, so the change is obvious. */
const eventMoved: TemplateRenderer = (payload, ctx) => {
  const title = str(payload, 'title') || 'Untitled';
  const was = formatDateTime(str(payload, 'previousStartsAt'), ctx.timezone);
  const now = formatDateTime(str(payload, 'startsAt'), ctx.timezone);
  return {
    title: `${title} was moved`,
    body: `Now ${now} (was ${was})`,
  };
};

/** Trigger 6 — a reminder came due. Board-wide: reminders have no owner. */
const reminderDue: TemplateRenderer = (payload, ctx) => {
  const title = str(payload, 'title') || 'Reminder';
  const description = str(payload, 'description');
  // It arrives at the moment it names, so the time would be noise; the band
  // is what says which of several this is from when there is no note.
  return {
    title: `Reminder: ${title}`,
    body: description || ctx.boardName,
  };
};

/** Trigger 6b — your own "Remind me at" on a to-do came due. */
const taskReminderDue: TemplateRenderer = (payload, ctx) => {
  const taskTitle = str(payload, 'taskTitle') || 'A to-do';
  const dueDate = str(payload, 'dueDate');
  // Like a board reminder, it arrives at the time it names, so the body
  // carries the due date if there is one and otherwise the band.
  return {
    title: `Reminder: ${taskTitle}`,
    body: dueDate ? `Due ${formatDate(dueDate, ctx.timezone)}.` : ctx.boardName,
  };
};

/** Trigger 6c — your own "Remind me at" on a show, rehearsal or meeting. */
const eventReminderDue: TemplateRenderer = (payload, ctx) => {
  const title = str(payload, 'title') || 'Untitled';
  const location = str(payload, 'location');
  const when = formatDateTime(str(payload, 'startsAt'), ctx.timezone);
  return {
    title: `Reminder: ${title}`,
    body: location ? `${when} · ${location}` : when,
  };
};

/** Trigger 7 — to admins: a member paid for an expense out of pocket. */
const expenseOwed: TemplateRenderer = (payload) => {
  const actorName = str(payload, 'actorName') || 'A bandmate';
  const label = str(payload, 'label') || 'an expense';
  const amount = str(payload, 'amount');
  return {
    title: `${actorName} paid ${amount}`,
    body: `Paid for ${label}.`,
  };
};

/** Trigger 8 — to the member: an admin paid them back. */
const expensePaidBack: TemplateRenderer = (payload) => {
  const actorName = str(payload, 'actorName') || 'An admin';
  const label = str(payload, 'label') || 'your expense';
  const amount = str(payload, 'amount');
  const what = amount ? `${label} (${amount})` : label;
  return {
    title: `You were paid back: ${what}`,
    body: `${actorName} paid you back from the band fund.`,
  };
};

/**
 * Trigger 9 — an admin asked when you're free. The question is written when
 * the poll is made (pollQuestion in @artist/shared) and frozen in the payload.
 */
const pollCreated: TemplateRenderer = (payload) => {
  const actorName = str(payload, 'actorName') || 'An admin';
  const title = str(payload, 'pollTitle') || 'Availability';
  const question = str(payload, 'question');
  return {
    title: `${actorName}: ${title}`,
    body: question || 'When are you free?',
  };
};

/** Trigger 10 — an admin nudged the people who haven't answered yet. */
const pollNudge: TemplateRenderer = (payload) => {
  const title = str(payload, 'pollTitle') || 'Availability';
  const question = str(payload, 'question');
  return {
    title: `Still waiting on you: ${title}`,
    body: question || 'Let the band know when you are free.',
  };
};

/** Trigger 11 — to admins: the last person asked has answered. */
const pollComplete: TemplateRenderer = (payload) => {
  const title = str(payload, 'pollTitle') || 'Availability';
  return {
    title: `Everyone has answered: ${title}`,
    body: 'Open it to see what works for the band.',
  };
};

export const templates: Record<string, TemplateRenderer> = {
  diagnostic,
  'comment-mention': commentMention,
  'task-assigned': taskAssigned,
  'task-unassigned': taskUnassigned,
  'event-created': eventCreated,
  'event-moved': eventMoved,
  'reminder-due': reminderDue,
  'task-reminder-due': taskReminderDue,
  'event-reminder-due': eventReminderDue,
  'expense-owed': expenseOwed,
  'expense-paid-back': expensePaidBack,
  'poll-created': pollCreated,
  'poll-nudge': pollNudge,
  'poll-complete': pollComplete,
};

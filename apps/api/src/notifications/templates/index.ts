import { formatDate, formatDateTime } from './format';
import { esc, renderLayout } from './layout';

export interface RenderedNotification {
  subject: string;
  html: string;
  text: string;
  /**
   * Lock-screen wording: what happened in the title, the substance in the
   * body. Every trigger template has one — the dispatcher's fallback (subject
   * plus the first plaintext line) repeats itself on a phone, because an
   * email's first line restates its subject: on the first device build a
   * mention arrived as the same sentence twice, ending in a colon, with the
   * comment itself missing. The fallback remains for templates without one
   * (the diagnostic).
   */
  push?: { title: string; body: string };
}

export interface TemplateContext {
  boardName: string;
  webUrl: string;
  unsubscribeUrl: string;
  /** The board's IANA zone — every rendered timestamp is in it. */
  timezone: string;
}

/**
 * Templates are plain functions of a snapshot payload, never of the database.
 * The payload was frozen when the delivery was queued, so a mail sent minutes
 * later still describes what actually happened.
 */
export type TemplateRenderer = (
  payload: Record<string, unknown>,
  ctx: TemplateContext,
) => RenderedNotification;

const str = (payload: Record<string, unknown>, key: string): string =>
  typeof payload[key] === 'string' ? payload[key] : '';

/**
 * Both detail modals are mounted on /dashboard and driven by a search param,
 * so a deep link opens the item directly. See use-detail-params.ts on the web
 * side — these two have to agree.
 */
const taskLink = (webUrl: string, taskId: string) =>
  `${webUrl}/dashboard?task=${encodeURIComponent(taskId)}`;

const eventLink = (webUrl: string, eventId: string) =>
  `${webUrl}/dashboard?event=${encodeURIComponent(eventId)}`;

/** SHOW → "Show", REHEARSAL → "Rehearsal". Subject lines read better in prose. */
const eventNoun = (type: string): string =>
  type ? type.charAt(0) + type.slice(1).toLowerCase() : 'Event';

/**
 * Dev/ops smoke test: proves the whole pipe — queue, claim, render, transport —
 * without waiting for a real trigger. Also the fastest way to check how a real
 * client renders the layout after changing it.
 */
const diagnostic: TemplateRenderer = (payload, ctx) => {
  const note = str(payload, 'note') || 'Nothing to report. The pipe works.';
  return {
    subject: 'Band Wall test email',
    html: renderLayout({
      heading: 'This is a test',
      bodyHtml: `<p style="margin:0">${note}</p>`,
      cta: { label: 'Open the board', url: ctx.webUrl },
      boardName: ctx.boardName,
      unsubscribeUrl: ctx.unsubscribeUrl,
    }),
    text: `This is a test\n\n${note}\n\nOpen the board: ${ctx.webUrl}\nTurn these off: ${ctx.unsubscribeUrl}`,
  };
};

/** Trigger 1 — someone @mentioned you in a comment. */
const commentMention: TemplateRenderer = (payload, ctx) => {
  const actorName = str(payload, 'actorName') || 'Someone';
  const taskTitle = str(payload, 'taskTitle') || 'a task';
  const excerpt = str(payload, 'excerpt');
  const url = taskLink(ctx.webUrl, str(payload, 'taskId'));

  return {
    subject: `${actorName} mentioned you on "${taskTitle}"`,
    html: renderLayout({
      heading: `${actorName} mentioned you`,
      bodyHtml: `<p style="margin:0 0 12px">On <strong>${esc(taskTitle)}</strong>:</p>
        <blockquote style="margin:0;padding:12px 16px;border-left:3px solid #e2624a;background:#faf6f0;border-radius:0 8px 8px 0">${esc(excerpt)}</blockquote>`,
      cta: { label: 'Read the comment', url },
      boardName: ctx.boardName,
      unsubscribeUrl: ctx.unsubscribeUrl,
    }),
    text: `${actorName} mentioned you on "${taskTitle}":\n\n${excerpt}\n\nRead it: ${url}\nTurn these off: ${ctx.unsubscribeUrl}`,
    push: {
      title: `${actorName} mentioned you`,
      body: excerpt ? `On "${taskTitle}": ${excerpt}` : `On "${taskTitle}"`,
    },
  };
};

/** Trigger 2 — you were added to a task. */
const taskAssigned: TemplateRenderer = (payload, ctx) => {
  const actorName = str(payload, 'actorName') || 'Someone';
  const taskTitle = str(payload, 'taskTitle') || 'a task';
  const dueDate = str(payload, 'dueDate');
  const url = taskLink(ctx.webUrl, str(payload, 'taskId'));
  const due = dueDate
    ? `<p style="margin:12px 0 0;color:#6f6862">Due ${esc(formatDate(dueDate, ctx.timezone))}.</p>`
    : '';

  return {
    subject: `${actorName} assigned you "${taskTitle}"`,
    html: renderLayout({
      heading: 'You picked up a task',
      bodyHtml: `<p style="margin:0">${esc(actorName)} assigned you <strong>${esc(taskTitle)}</strong>.</p>${due}`,
      cta: { label: 'Open the task', url },
      boardName: ctx.boardName,
      unsubscribeUrl: ctx.unsubscribeUrl,
    }),
    text: `${actorName} assigned you "${taskTitle}".${dueDate ? ` Due ${formatDate(dueDate, ctx.timezone)}.` : ''}\n\nOpen it: ${url}\nTurn these off: ${ctx.unsubscribeUrl}`,
    push: {
      title: `New task: ${taskTitle}`,
      body: `${actorName} assigned it to you.${dueDate ? ` Due ${formatDate(dueDate, ctx.timezone)}.` : ''}`,
    },
  };
};

/** Trigger 3 — you were taken off a task. */
const taskUnassigned: TemplateRenderer = (payload, ctx) => {
  const actorName = str(payload, 'actorName') || 'Someone';
  const taskTitle = str(payload, 'taskTitle') || 'a task';
  const url = taskLink(ctx.webUrl, str(payload, 'taskId'));

  return {
    subject: `You're off "${taskTitle}"`,
    html: renderLayout({
      heading: 'One less thing',
      bodyHtml: `<p style="margin:0">${esc(actorName)} took you off <strong>${esc(taskTitle)}</strong>. Nothing needed from you.</p>`,
      cta: { label: 'See the task', url },
      boardName: ctx.boardName,
      unsubscribeUrl: ctx.unsubscribeUrl,
    }),
    text: `${actorName} took you off "${taskTitle}". Nothing needed from you.\n\nSee it: ${url}\nTurn these off: ${ctx.unsubscribeUrl}`,
    push: {
      title: `You're unassigned from ${taskTitle}`,
      body: `${actorName} took you off it. Nothing needed from you.`,
    },
  };
};

/** Trigger 4 — a show, rehearsal or meeting was added to the calendar. */
const eventCreated: TemplateRenderer = (payload, ctx) => {
  const noun = eventNoun(str(payload, 'type'));
  const title = str(payload, 'title') || 'Untitled';
  const location = str(payload, 'location');
  const when = formatDateTime(str(payload, 'startsAt'), ctx.timezone);
  const url = eventLink(ctx.webUrl, str(payload, 'eventId'));
  const where = location
    ? `<p style="margin:8px 0 0;color:#6f6862">${esc(location)}</p>`
    : '';

  return {
    subject: `New ${noun.toLowerCase()}: ${title}`,
    html: renderLayout({
      heading: `${noun} added`,
      bodyHtml: `<p style="margin:0"><strong>${esc(title)}</strong></p>
        <p style="margin:8px 0 0">${esc(when)}</p>${where}`,
      cta: { label: 'See the details', url },
      boardName: ctx.boardName,
      unsubscribeUrl: ctx.unsubscribeUrl,
    }),
    text: `${noun} added: ${title}\n${when}${location ? `\n${location}` : ''}\n\nDetails: ${url}\nTurn these off: ${ctx.unsubscribeUrl}`,
    push: {
      title: `New ${noun.toLowerCase()}: ${title}`,
      body: location ? `${when} · ${location}` : when,
    },
  };
};

/** Trigger 5 — the date or time moved. Says what it was, so the change is obvious. */
const eventMoved: TemplateRenderer = (payload, ctx) => {
  const noun = eventNoun(str(payload, 'type'));
  const title = str(payload, 'title') || 'Untitled';
  const was = formatDateTime(str(payload, 'previousStartsAt'), ctx.timezone);
  const now = formatDateTime(str(payload, 'startsAt'), ctx.timezone);
  const url = eventLink(ctx.webUrl, str(payload, 'eventId'));

  return {
    subject: `${title} moved to ${now}`,
    html: renderLayout({
      heading: `${noun} moved`,
      bodyHtml: `<p style="margin:0"><strong>${esc(title)}</strong> is now:</p>
        <p style="margin:12px 0 0;font-size:17px;font-weight:600">${esc(now)}</p>
        <p style="margin:4px 0 0;color:#6f6862;text-decoration:line-through">${esc(was)}</p>`,
      cta: { label: 'See the details', url },
      boardName: ctx.boardName,
      unsubscribeUrl: ctx.unsubscribeUrl,
    }),
    text: `${title} moved.\n\nNow: ${now}\nWas: ${was}\n\nDetails: ${url}\nTurn these off: ${ctx.unsubscribeUrl}`,
    push: {
      title: `${title} was moved`,
      body: `Now ${now} (was ${was})`,
    },
  };
};

/** Trigger 6 — a reminder came due. Board-wide: reminders have no owner. */
const reminderDue: TemplateRenderer = (payload, ctx) => {
  const title = str(payload, 'title') || 'Reminder';
  const description = str(payload, 'description');
  const when = formatDateTime(str(payload, 'remindAt'), ctx.timezone);
  // Reminders have no detail modal — the calendar renders them as plain chips —
  // so this lands on the board rather than deep-linking to nothing.
  const url = `${ctx.webUrl}/dashboard`;
  const note = description
    ? `<p style="margin:8px 0 0;color:#6f6862">${esc(description)}</p>`
    : '';

  return {
    subject: `Reminder: ${title}`,
    html: renderLayout({
      heading: 'Reminder',
      bodyHtml: `<p style="margin:0"><strong>${esc(title)}</strong></p>${note}
        <p style="margin:12px 0 0;color:#6f6862">Set for ${esc(when)}.</p>`,
      cta: { label: 'Open the board', url },
      boardName: ctx.boardName,
      unsubscribeUrl: ctx.unsubscribeUrl,
    }),
    text: `Reminder: ${title}${description ? `\n\n${description}` : ''}\n\nSet for ${when}.\n\nOpen the board: ${url}\nTurn these off: ${ctx.unsubscribeUrl}`,
    // It arrives at the moment it names, so the time would be noise; the band
    // is what says which of several this is from when there is no note.
    push: {
      title: `Reminder: ${title}`,
      body: description || ctx.boardName,
    },
  };
};

/** Trigger 6b — your own "Remind me at" on a to-do came due. */
const taskReminderDue: TemplateRenderer = (payload, ctx) => {
  const taskTitle = str(payload, 'taskTitle') || 'A to-do';
  const dueDate = str(payload, 'dueDate');
  const url = taskLink(ctx.webUrl, str(payload, 'taskId'));
  const due = dueDate ? `Due ${formatDate(dueDate, ctx.timezone)}.` : '';

  return {
    subject: `Reminder: ${taskTitle}`,
    html: renderLayout({
      heading: 'Reminder',
      bodyHtml: `<p style="margin:0">You asked to be reminded about <strong>${esc(taskTitle)}</strong>.</p>${
        due ? `<p style="margin:12px 0 0;color:#6f6862">${esc(due)}</p>` : ''
      }`,
      cta: { label: 'Open the to-do', url },
      boardName: ctx.boardName,
      unsubscribeUrl: ctx.unsubscribeUrl,
    }),
    text: `You asked to be reminded about "${taskTitle}".${due ? ` ${due}` : ''}\n\nOpen it: ${url}\nTurn these off: ${ctx.unsubscribeUrl}`,
    // Like a board reminder, it arrives at the time it names, so the body
    // carries the due date if there is one and otherwise the band.
    push: {
      title: `Reminder: ${taskTitle}`,
      body: due || ctx.boardName,
    },
  };
};

/** The Finances page; members are paid back there, on both web and phone. */
const financesLink = (webUrl: string) => `${webUrl}/finances`;

/** Trigger 7 — to admins: a member paid for an expense out of pocket. */
const expenseOwed: TemplateRenderer = (payload, ctx) => {
  const actorName = str(payload, 'actorName') || 'A bandmate';
  const label = str(payload, 'label') || 'an expense';
  const amount = str(payload, 'amount');
  const note = str(payload, 'note');
  const eventTitle = str(payload, 'eventTitle');
  const url = financesLink(ctx.webUrl);
  const detail = [eventTitle ? `For ${eventTitle}` : '', note]
    .filter(Boolean)
    .join(' · ');

  return {
    subject: `${actorName} paid ${amount} — the band owes them`,
    html: renderLayout({
      heading: 'Owed back',
      bodyHtml: `<p style="margin:0">${esc(actorName)} paid <strong>${esc(amount)}</strong> for <strong>${esc(label)}</strong> out of pocket.</p>${
        detail
          ? `<p style="margin:8px 0 0;color:#6f6862">${esc(detail)}</p>`
          : ''
      }
        <p style="margin:12px 0 0;color:#6f6862">When the band pays them back, tap Pay back on the expense so the books match.</p>`,
      cta: { label: 'Open Finances', url },
      boardName: ctx.boardName,
      unsubscribeUrl: ctx.unsubscribeUrl,
    }),
    text: `${actorName} paid ${amount} for ${label} out of pocket.${detail ? `\n${detail}` : ''}\n\nWhen the band pays them back, tap Pay back on the expense: ${url}\nTurn these off: ${ctx.unsubscribeUrl}`,
    push: {
      title: `${actorName} paid ${amount}`,
      body: `Paid for ${label}.`,
    },
  };
};

/** Trigger 8 — to the member: an admin paid them back. */
const expensePaidBack: TemplateRenderer = (payload, ctx) => {
  const actorName = str(payload, 'actorName') || 'An admin';
  const label = str(payload, 'label') || 'your expense';
  const amount = str(payload, 'amount');
  const url = financesLink(ctx.webUrl);
  const what = amount ? `${label} (${amount})` : label;

  return {
    subject: `Paid back: ${what}`,
    html: renderLayout({
      heading: 'Paid back',
      bodyHtml: `<p style="margin:0">${esc(actorName)} paid you back for <strong>${esc(what)}</strong> from the band fund.</p>`,
      cta: { label: 'See your expenses', url },
      boardName: ctx.boardName,
      unsubscribeUrl: ctx.unsubscribeUrl,
    }),
    text: `${actorName} paid you back for ${what} from the band fund.\n\nSee your expenses: ${url}\nTurn these off: ${ctx.unsubscribeUrl}`,
    push: {
      title: `You were paid back: ${what}`,
      body: `${actorName} paid you back from the band fund.`,
    },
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
  'expense-owed': expenseOwed,
  'expense-paid-back': expensePaidBack,
};

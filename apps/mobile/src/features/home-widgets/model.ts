/**
 * What the home screen widgets show, worked out in the app.
 *
 * Neither platform lets a widget run our code the way a screen does: an iOS
 * widget is a pure layout function evaluated in an isolated runtime with no
 * network, hooks or imports (expo-widgets' `'widget'` directive), and an
 * Android widget is rendered by a headless task from whatever we stored. So the
 * app does all the thinking here, while it has fresh data, and hands both
 * platforms one finished, JSON-safe model of display strings and colours.
 *
 * Time-relative words ("In 3 days", "2h ago") are baked in for a given `now`.
 * iOS gets a timeline of models (now and each coming midnight) so a countdown
 * still ticks over while the app is closed; Android rebuilds from the stored
 * input every time it renders.
 *
 * Pure, with no React Native import, so Jest can run it.
 */
import {
  activityText,
  daysFromToday,
  formatMoney,
  noteReadableText,
  resolveWidgetColor,
  WIDGET_META,
  type BoardPalette,
  type BoardTheme,
  type ColorScheme,
  type FinanceSummaryDto,
  type FocusPeriod,
  type WidgetType,
} from '@artist/shared';
import type {
  ActivityItemDto,
  EventDto,
  FocusPinDto,
  GoalDto,
  MentionNotificationDto,
  ReminderDto,
  TaskDto,
} from '@artist/api-client';
import type { NoteDto } from '@artist/shared';
import { posterCanvas, posterSlot, type PosterColor } from '../../theme/poster-colors';
import { dueDay, shortAgo, shortDate, timeOfDay } from '../board/format';

// ---------------------------------------------------------------------------
// The model

/** One flat block of band colour and the inks that read on it. */
export interface WidgetBlock {
  bg: string;
  ink: string;
  /** Secondary text on the block. `#rrggbbaa`. */
  soft: string;
  /** A second palette colour for one big numeral; falls back to `ink`. */
  accent: string;
  /** The block is dark, so the mascot is drawn in light ink on it. */
  dark: boolean;
}

/** Every colour a widget may use, for one colour scheme. */
export interface WidgetPalette {
  /** The page: cream on light, near-black on dark. */
  canvas: string;
  ink: string;
  soft: string;
  /** Hairlines. `#rrggbbaa`. */
  rule: string;
  /** The neutral block (charcoal on light, raised charcoal on dark). */
  base: WidgetBlock;
  c1: WidgetBlock;
  c2: WidgetBlock;
  c3: WidgetBlock;
  c4: WidgetBlock;
  /** Overdue, late, negative money. */
  danger: string;
  /** Positive money. */
  good: string;
}

export type BlockSlot = 'base' | 'c1' | 'c2' | 'c3' | 'c4';

export interface ShowCard {
  id: string;
  title: string;
  /** Venue name, or the show title again when there is no venue. */
  venue: string | null;
  /** City-ish part of the address, for a second line. */
  place: string | null;
  /** 0 today, 1 tomorrow… */
  days: number;
  /** "3", "TODAY", "TMRW". */
  countdown: string;
  /** "DAYS", "DAY", or "" when `countdown` is a word. */
  countdownUnit: string;
  /** "FRI" */
  weekday: string;
  /** "28" */
  day: string;
  /** "NOV" */
  month: string;
  /** "Fri, Nov 28" */
  dateLabel: string;
  /** "8:00 PM" */
  time: string;
  /** "Today", "Tomorrow", "In 3 days" */
  relative: string;
  status: { label: string; color: string } | null;
  url: string;
}

export interface AgendaItem {
  id: string;
  kind: 'SHOW' | 'REHEARSAL' | 'MEETING';
  /** "Show", "Rehearsal", "Meeting" */
  kindLabel: string;
  title: string;
  time: string;
  where: string | null;
  url: string;
}

export interface AgendaDay {
  /** "Today", "Tomorrow", "Fri", "Dec 4" */
  label: string;
  /** "FRI 28" */
  short: string;
  items: AgendaItem[];
}

export interface TodoRow {
  id: string;
  title: string;
  /** "Today", "Tomorrow", "Fri", "Dec 4", or null without a due date. */
  due: string | null;
  overdue: boolean;
  /** High priority. */
  urgent: boolean;
  url: string;
}

export interface ReminderRow {
  id: string;
  title: string;
  /** "Today 4:00 PM", "Fri 9:00 AM", or null for a standing note. */
  when: string | null;
  /** Shorter: "4:00 PM" today, "Fri" otherwise. */
  whenShort: string | null;
  overdue: boolean;
  /** Personal "Remind me at" on a task or show, vs a band reminder. */
  mine: boolean;
  url: string;
}

export interface GoalRow {
  id: string;
  title: string;
  done: number;
  total: number;
  /** 0..1 */
  progress: number;
  /** "3 of 5" */
  progressLabel: string;
  /** "This month", "This year", "Today" */
  periodLabel: string;
  url: string;
}

export interface MoneyCard {
  /** "$1,240.00" */
  bandFund: string;
  /** Whole dollars, for a big glance figure: "$2,488". */
  bandFundShort: string;
  bandFundNegative: boolean;
  /** What the band owes the viewer; null when nothing. */
  owedToMe: string | null;
  /** What the band owes all members. */
  owedByBand: string | null;
  /** This month. */
  monthIn: string;
  monthOut: string;
  monthNet: string;
  monthNetNegative: boolean;
  /** "November" */
  monthLabel: string;
  url: string;
}

export interface ActivityLine {
  id: string;
  actor: string;
  /** The sentence without the actor: "completed “Book van”". */
  text: string;
  /** "2h ago" */
  ago: string;
  /** Initials for a tiny avatar: "JD". */
  initials: string;
}

export interface InboxLine {
  id: string;
  actor: string;
  /** Task title or finance label. */
  title: string;
  excerpt: string;
  ago: string;
  kind: 'MENTION' | 'PAYBACK' | 'PAID_BACK' | 'POLL';
  url: string;
}

export interface NoteLine {
  id: string;
  title: string;
  /** First ~140 chars of the body on one line. */
  excerpt: string;
  /** "Edited 2h ago" */
  edited: string;
  url: string;
}

export type WidgetState = 'ready' | 'signedOut' | 'noBand' | 'locked';

export type MascotName = 'dez' | 'bunz';
/**
 * How the mascot sits on the bigger widgets: its head peeking up from the
 * bottom edge, leaning in from the right edge, standing in the corner, or not
 * there at all.
 */
export type MascotStyle = 'peek' | 'side' | 'stand' | 'off';

export interface MascotModel {
  name: MascotName;
  style: MascotStyle;
  /**
   * iOS only: the shared folder (`file://…`) the app copied the mascot images
   * into, so the widget can load `<dir>/<name>-<pose>-<ink|light>.png`. Null
   * until the app has copied them, and on Android, which bundles them.
   */
  dir: string | null;
  /** What the Mascot widget says. */
  mood: { pose: 'hero' | 'sad'; line: string; sub: string };
}

export interface HomeWidgetModel {
  v: 1;
  state: WidgetState;
  /** What to tell the user when `state` isn't ready. */
  stateMessage: string | null;
  bandName: string;
  /** "Updated 4:05 PM" */
  updated: string;
  theme: { light: WidgetPalette; dark: WidgetPalette };
  /** Which palette block each widget paints with, from the band's hub colours. */
  slots: {
    shows: BlockSlot;
    agenda: BlockSlot;
    rehearsal: BlockSlot;
    todos: BlockSlot;
    reminders: BlockSlot;
    focus: BlockSlot;
    goals: BlockSlot;
    money: BlockSlot;
    activity: BlockSlot;
    inbox: BlockSlot;
    notes: BlockSlot;
  };
  /** Deep links. */
  urls: {
    app: string;
    band: string;
    calendar: string;
    inbox: string;
    newTask: string;
    newShow: string;
    finances: string;
  };
  nextShow: ShowCard | null;
  /** The shows after `nextShow`, up to 4. */
  laterShows: ShowCard[];
  /** Total upcoming shows in the window. */
  showCount: number;
  nextRehearsal: ShowCard | null;
  agenda: AgendaDay[];
  todos: {
    open: number;
    overdue: number;
    dueToday: number;
    items: TodoRow[];
  };
  reminders: ReminderRow[];
  focus: { text: string; periodLabel: string } | null;
  goals: GoalRow[];
  /** Null when the viewer can't see the band's money. */
  money: MoneyCard | null;
  activity: ActivityLine[];
  inbox: { count: number; items: InboxLine[] };
  notes: NoteLine[];
  mascot: MascotModel;
}

// ---------------------------------------------------------------------------
// Input

export interface WidgetInput {
  board: { id: string; name: string; palette: BoardPalette; theme: BoardTheme | null; locked: boolean };
  me: { id: string };
  events: EventDto[];
  tasks: TaskDto[];
  reminders: ReminderDto[];
  /** Personal "Remind me at" times, keyed by task / event id. */
  myTaskReminders: Record<string, string>;
  myEventReminders: Record<string, string>;
  focus: FocusPinDto[];
  goals: GoalDto[];
  finance: FinanceSummaryDto | null;
  activity: ActivityItemDto[];
  inbox: MentionNotificationDto[];
  notes: NoteDto[];
  /** The mascot picked on the You tab; dez when unset. */
  mascot?: MascotName;
  /** Dev only for now, while the corner style is being chosen. */
  mascotStyle?: MascotStyle;
}

/**
 * The App Store build's link scheme. Each build has its own (app.config.js), so
 * callers pass `Constants.expoConfig.scheme`; this default keeps tests and the
 * sample data on the production one.
 */
export const DEFAULT_APP_SCHEME = 'artistdashboard';

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const KIND_LABEL = { SHOW: 'Show', REHEARSAL: 'Rehearsal', MEETING: 'Meeting' } as const;
const FOCUS_LABEL: Record<FocusPeriod, string> = {
  WEEK: 'This week',
  MONTH: 'This month',
  YEAR: 'This year',
};
const GOAL_LABEL = { DAILY: 'Today', MONTHLY: 'This month', YEARLY: 'This year' } as const;

// ---------------------------------------------------------------------------
// Colours

function block(color: PosterColor): WidgetBlock {
  return { bg: color.bg, ink: color.ink, soft: color.soft, accent: color.accent, dark: color.dark };
}

export function widgetPalette(palette: BoardPalette, scheme: ColorScheme): WidgetPalette {
  const canvas = posterCanvas(scheme);
  return {
    canvas: canvas.background,
    ink: canvas.ink,
    soft: canvas.soft,
    rule: canvas.rule,
    base: block(posterSlot(palette, scheme, 'base')),
    c1: block(posterSlot(palette, scheme, 'c1')),
    c2: block(posterSlot(palette, scheme, 'c2')),
    c3: block(posterSlot(palette, scheme, 'c3')),
    c4: block(posterSlot(palette, scheme, 'c4')),
    danger: scheme === 'light' ? '#c4321f' : '#ff7a66',
    good: scheme === 'light' ? '#2f7a3a' : '#7fd68a',
  };
}

function slotFor(theme: BoardTheme | null, type: WidgetType): BlockSlot {
  const fallback = WIDGET_META[type].defaultColor ?? 'base';
  return theme ? resolveWidgetColor(theme, type, fallback) : fallback;
}

// ---------------------------------------------------------------------------
// Building

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

function oneLine(text: string, max: number): string {
  const flat = text.replace(/[#*_>`~]/g, '').replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/** "Brooklyn, NY" out of "123 Main St, Brooklyn, NY 11201". */
function placeFrom(address: string | null): string | null {
  if (!address) return null;
  const parts = address.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? null;
  const tail = parts.slice(1, 3).join(', ');
  return tail.replace(/\s+\d{4,}(-\d+)?$/, '');
}

function showCard(event: EventDto, base: string, now: Date): ShowCard {
  const at = new Date(event.startsAt);
  const days = daysFromToday(event.startsAt, now);
  const countdown = days <= 0 ? 'TODAY' : days === 1 ? 'TMRW' : String(days);
  const countdownUnit = days <= 1 ? '' : 'DAYS';
  const weekday = WEEKDAYS[at.getDay()]!;
  const month = MONTHS[at.getMonth()]!;
  const relative = days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  return {
    id: event.id,
    title: event.title,
    venue: event.location,
    place: placeFrom(event.address),
    days: Math.max(0, days),
    countdown,
    countdownUnit,
    weekday,
    day: String(at.getDate()),
    month,
    dateLabel: `${weekday[0]}${weekday.slice(1).toLowerCase()}, ${month[0]}${month.slice(1).toLowerCase()} ${at.getDate()}`,
    time: timeOfDay(event.startsAt),
    relative,
    status: event.showStatus
      ? { label: event.showStatus.name, color: event.showStatus.color }
      : null,
    url: `${base}/event/${event.id}`,
  };
}

function isCancelled(event: EventDto): boolean {
  return event.showStatus?.category === 'CANCELLED';
}

/** Still to come, or started within the last few hours (a show in progress). */
function upcoming(event: EventDto, now: Date): boolean {
  const end = event.endsAt ? new Date(event.endsAt) : new Date(new Date(event.startsAt).getTime() + 3 * 3600_000);
  return end.getTime() >= now.getTime() && !event.archivedAt;
}

function agendaDays(events: EventDto[], base: string, now: Date): AgendaDay[] {
  const days: AgendaDay[] = [];
  for (const event of events) {
    const label = shortDate(event.startsAt, now);
    const at = new Date(event.startsAt);
    const short = `${WEEKDAYS[at.getDay()]} ${at.getDate()}`;
    let day = days.find((d) => d.short === short);
    if (!day) {
      if (days.length >= 5) break;
      day = { label, short, items: [] };
      days.push(day);
    }
    day.items.push({
      id: event.id,
      kind: event.type,
      kindLabel: KIND_LABEL[event.type],
      title: event.title,
      time: timeOfDay(event.startsAt),
      where: event.location ?? placeFrom(event.address),
      url: `${base}/event/${event.id}`,
    });
  }
  return days;
}

function todoRows(input: WidgetInput, base: string, now: Date) {
  const mine = input.tasks.filter(
    (t) =>
      !t.status.isDone &&
      !t.archivedAt &&
      t.assignees.some((a) => a.id === input.me.id),
  );
  const dueOf = (t: TaskDto) => (t.dueDate ? daysFromToday(dueDay(t.dueDate), now) : null);
  const sorted = [...mine].sort((a, b) => {
    const da = dueOf(a);
    const db = dueOf(b);
    if (da !== db) {
      if (da === null) return 1;
      if (db === null) return -1;
      return da - db;
    }
    const pa = a.priority === 'HIGH' ? 0 : 1;
    const pb = b.priority === 'HIGH' ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return a.sortOrder - b.sortOrder;
  });
  const items: TodoRow[] = sorted.slice(0, 8).map((t) => {
    const days = dueOf(t);
    return {
      id: t.id,
      title: t.title,
      due: t.dueDate ? shortDate(dueDay(t.dueDate), now) : null,
      overdue: days !== null && days < 0,
      urgent: t.priority === 'HIGH',
      url: `${base}/task/${t.id}`,
    };
  });
  return {
    open: mine.length,
    overdue: mine.filter((t) => (dueOf(t) ?? 0) < 0).length,
    dueToday: mine.filter((t) => dueOf(t) === 0).length,
    items,
  };
}

function whenLabels(iso: string, now: Date) {
  const days = daysFromToday(iso, now);
  const day = shortDate(iso, now);
  const time = timeOfDay(iso);
  return {
    when: `${day} ${time}`,
    whenShort: days === 0 ? time : day,
    overdue: new Date(iso).getTime() < now.getTime(),
  };
}

function reminderRows(input: WidgetInput, base: string, now: Date): ReminderRow[] {
  const rows: (ReminderRow & { sort: number })[] = [];
  for (const r of input.reminders) {
    if (r.done || r.archivedAt) continue;
    const labels = r.remindAt ? whenLabels(r.remindAt, now) : { when: null, whenShort: null, overdue: false };
    rows.push({
      id: r.id,
      title: r.title,
      ...labels,
      mine: false,
      url: `${base}/reminder/${r.id}`,
      sort: r.remindAt ? new Date(r.remindAt).getTime() : Number.MAX_SAFE_INTEGER,
    });
  }
  const taskTitles = new Map(input.tasks.map((t) => [t.id, t.title]));
  for (const [taskId, at] of Object.entries(input.myTaskReminders)) {
    const title = taskTitles.get(taskId);
    if (!title || new Date(at).getTime() < now.getTime() - 86_400_000) continue;
    rows.push({ id: `task:${taskId}`, title, ...whenLabels(at, now), mine: true, url: `${base}/task/${taskId}`, sort: new Date(at).getTime() });
  }
  const eventTitles = new Map(input.events.map((e) => [e.id, e.title]));
  for (const [eventId, at] of Object.entries(input.myEventReminders)) {
    const title = eventTitles.get(eventId);
    if (!title || new Date(at).getTime() < now.getTime() - 86_400_000) continue;
    rows.push({ id: `event:${eventId}`, title, ...whenLabels(at, now), mine: true, url: `${base}/event/${eventId}`, sort: new Date(at).getTime() });
  }
  return rows
    .sort((a, b) => a.sort - b.sort)
    .slice(0, 6)
    .map(({ sort: _sort, ...row }) => row);
}

function moneyCard(summary: FinanceSummaryDto | null, meId: string, base: string, now: Date): MoneyCard | null {
  if (!summary) return null;
  const { currency, balances, totals } = summary;
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const thisMonth = totals.byMonth.find((m) => m.month === month);
  const income = thisMonth?.incomeCents ?? 0;
  const expense = thisMonth?.expenseCents ?? 0;
  const mine = balances.members.find((m) => m.userId === meId);
  const owedToMe = mine && mine.owedCents > 0 ? formatMoney(mine.owedCents, currency) : null;
  return {
    bandFund: formatMoney(balances.bandFundCents, currency),
    bandFundShort: formatMoney(Math.round(balances.bandFundCents / 100) * 100, currency).replace(/\.00$/, ''),
    bandFundNegative: balances.bandFundCents < 0,
    owedToMe,
    owedByBand: balances.owedCents > 0 ? formatMoney(balances.owedCents, currency) : null,
    monthIn: formatMoney(income, currency),
    monthOut: formatMoney(expense, currency),
    monthNet: formatMoney(income - expense, currency),
    monthNetNegative: income - expense < 0,
    monthLabel: MONTH_NAMES[now.getMonth()]!,
    url: `${base}/w/FINANCES`,
  };
}

/** The model to show when there is nothing to show. */
export function emptyModel(
  state: Exclude<WidgetState, 'ready'>,
  now = new Date(),
  appScheme = DEFAULT_APP_SCHEME,
): HomeWidgetModel {
  const messages = {
    signedOut: 'Sign in to Band Wall to see your band here.',
    noBand: 'Join or start a band in Band Wall.',
    locked: 'This band is locked. Open Band Wall to unlock it.',
  } as const;
  const model = buildWidgetModel(
    {
      board: { id: '', name: 'Band Wall', palette: 'playful', theme: null, locked: false },
      me: { id: '' },
      events: [], tasks: [], reminders: [], myTaskReminders: {}, myEventReminders: {},
      focus: [], goals: [], finance: null, activity: [], inbox: [], notes: [],
    },
    now,
    appScheme,
  );
  return { ...model, state, stateMessage: messages[state] };
}

export function buildWidgetModel(
  input: WidgetInput,
  now = new Date(),
  appScheme = DEFAULT_APP_SCHEME,
): HomeWidgetModel {
  const app = `${appScheme}://`;
  const base = `${app}/board/${input.board.id}`;
  const theme = input.board.theme;

  const future = input.events
    .filter((e) => upcoming(e, now) && !isCancelled(e))
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  const shows = future.filter((e) => e.type === 'SHOW');
  const rehearsal = future.find((e) => e.type === 'REHEARSAL') ?? null;

  const focusPin =
    (['WEEK', 'MONTH', 'YEAR'] as const)
      .map((p) => input.focus.find((f) => f.period === p && f.text.trim() !== ''))
      .find(Boolean) ?? null;

  const goals: GoalRow[] = input.goals
    .filter((g) => !g.completedAt && !g.archivedAt)
    .slice(0, 6)
    .map((g) => {
      const done = g.taskCount - g.openTaskCount;
      return {
        id: g.id,
        title: g.title,
        done,
        total: g.taskCount,
        progress: g.taskCount === 0 ? 0 : done / g.taskCount,
        progressLabel: g.taskCount === 0 ? 'No tasks yet' : `${done} of ${g.taskCount}`,
        periodLabel: GOAL_LABEL[g.period],
        url: `${base}/goal/${g.id}`,
      };
    });

  const notes: NoteLine[] = [...input.notes]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 4)
    .map((n) => ({
      id: n.id,
      title: n.title.trim() || 'Untitled note',
      excerpt: oneLine(noteReadableText(n.body), 140),
      edited: `Edited ${shortAgo(n.updatedAt, now)}`,
      url: `${base}/note/${n.id}`,
    }));

  const todos = todoRows(input, base, now);
  const bandInbox = input.inbox.filter((m) => m.boardId === input.board.id);

  return {
    v: 1,
    state: input.board.locked ? 'locked' : 'ready',
    stateMessage: input.board.locked ? 'This band is locked. Open Band Wall to unlock it.' : null,
    bandName: input.board.name,
    updated: `Updated ${timeOfDay(now.toISOString())}`,
    theme: {
      light: widgetPalette(input.board.palette, 'light'),
      dark: widgetPalette(input.board.palette, 'dark'),
    },
    slots: {
      shows: slotFor(theme, 'SHOWS'),
      agenda: 'base',
      rehearsal: slotFor(theme, 'NEXT_REHEARSALS'),
      todos: slotFor(theme, 'MY_TASKS'),
      reminders: slotFor(theme, 'REMINDERS'),
      focus: slotFor(theme, 'FOCUS'),
      goals: slotFor(theme, 'GOALS'),
      money: slotFor(theme, 'FINANCES'),
      activity: slotFor(theme, 'ACTIVITY_FEED'),
      inbox: 'base',
      notes: slotFor(theme, 'CUSTOM'),
    },
    urls: {
      app: `${app}/`,
      band: `${app}/`,
      calendar: `${app}/calendar`,
      inbox: `${app}/inbox`,
      newTask: `${base}/form/task`,
      newShow: `${base}/form/event?type=SHOW`,
      finances: `${base}/w/FINANCES`,
    },
    nextShow: shows[0] ? showCard(shows[0], base, now) : null,
    laterShows: shows.slice(1, 5).map((e) => showCard(e, base, now)),
    showCount: shows.length,
    nextRehearsal: rehearsal ? showCard(rehearsal, base, now) : null,
    agenda: agendaDays(future, base, now),
    todos,
    reminders: reminderRows(input, base, now),
    focus: focusPin ? { text: focusPin.text.trim(), periodLabel: FOCUS_LABEL[focusPin.period] } : null,
    goals,
    money: moneyCard(input.finance, input.me.id, base, now),
    activity: input.activity.slice(0, 6).map((a) => {
      const actor = a.actor?.displayName ?? 'Someone';
      return {
        id: a.id,
        actor,
        text: activityText(a),
        ago: shortAgo(a.createdAt, now),
        initials: initials(actor),
      };
    }),
    inbox: {
      count: bandInbox.length,
      items: bandInbox.slice(0, 4).map((m) => ({
        id: m.id,
        actor: m.actorName,
        title: m.taskTitle,
        excerpt: oneLine(m.excerpt, 120),
        ago: shortAgo(m.createdAt, now),
        kind: m.kind,
        url:
          m.kind === 'MENTION' && m.taskId
            ? `${app}/board/${m.boardId}/task/${m.taskId}`
            : m.kind === 'POLL' && m.pollId
              ? `${app}/board/${m.boardId}/poll/${m.pollId}`
              : `${app}/board/${m.boardId}/w/FINANCES`,
      })),
    },
    notes,
    mascot: {
      name: input.mascot ?? 'dez',
      style: input.mascotStyle ?? 'stand',
      dir: null,
      mood: mascotMood(shows.length, shows[0] ? daysFromToday(shows[0].startsAt, now) : null, shows[0]?.location ?? shows[0]?.title ?? null, todos),
    },
  };
}

/** The Mascot widget's one line, cheering or sulking at what's coming up. */
function mascotMood(
  showCount: number,
  days: number | null,
  where: string | null,
  todos: { open: number; overdue: number },
): MascotModel['mood'] {
  if (days !== null && days <= 0) return { pose: 'hero', line: 'Show tonight!', sub: where ?? 'Break a leg.' };
  if (days === 1) return { pose: 'hero', line: 'Show tomorrow!', sub: where ?? 'Nearly there.' };
  if (days !== null && days <= 7) return { pose: 'hero', line: `Show in ${days} days!`, sub: where ?? 'Get ready.' };
  if (todos.overdue > 0) {
    return { pose: 'sad', line: `${todos.overdue} overdue ${todos.overdue === 1 ? 'task' : 'tasks'}`, sub: "Let's sort it out." };
  }
  if (showCount === 0) return { pose: 'sad', line: 'No gigs yet.', sub: 'Book one in Band Wall.' };
  return { pose: 'hero', line: 'All good here.', sub: todos.open > 0 ? `${todos.open} tasks open` : 'Nothing on your plate.' };
}

/** Local midnights after `now`, for an iOS timeline that ticks day labels over. */
export function nextMidnights(now: Date, count: number): Date[] {
  const out: Date[] = [];
  for (let i = 1; i <= count; i += 1) {
    out.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 0, 0, 5));
  }
  return out;
}

import { useMemo } from 'react';
import {
  useActivityFeed,
  useBandNotes,
  useEvents,
  useFinanceSummary,
  useFocus,
  useGoals,
  useMe,
  usePermissions,
  usePolls,
  useReminders,
  useTasks,
} from '@artist/api-client';
import {
  FocusPeriods,
  WIDGET_META,
  activityText,
  categoryLabel,
  formatMoney,
  formatPollDay,
  pollTitle,
  resolveWidgetColor,
  type BoardTheme,
  type CardWidgetType,
  type MobileLayoutItem,
  type MobileLayoutSource,
  type WidgetColor,
  type WidgetType,
} from '@artist/shared';
import type { IconName } from '@/components/icon';
import { count, dueDay, isThisWeek, isToday, shortAgo, shortDate } from './format';
import { useVisibleWidgets } from './use-visible-widgets';
import { WIDGET_ICONS } from './widget-icons';
import { useFinancePeriod, usePeriodRange } from '../finances/finance-period';

/**
 * One widget, summarised.
 *
 * The anatomy is fixed so ten cards read as one system rather than ten
 * designs: icon + title, one primary value, one qualifier line, and an urgency
 * flag. A widget that cannot fill `primary` is empty, not broken — the card
 * says so instead of showing a zero.
 */
export interface HubCard {
  widgetType: WidgetType;
  /** Prose or a count: decides what the card draws, not how wide it is. */
  kind: 'hero' | 'stat';
  title: string;
  slot: WidgetColor;
  icon: IconName;
  /** The one big thing. Null means "nothing here yet". */
  primary: string | null;
  /** Optional money direction; other widget values keep their normal ink. */
  primaryTone?: 'positive' | 'negative';
  /** One line under it, or null. */
  qualifier: string | null;
  /** What an empty card says instead of "Nothing yet". */
  empty?: string;
  /** Something wants attention today — the card picks up an accent. */
  urgent: boolean;
  loading: boolean;
  /**
   * The first few things behind the number, for a card two rows tall: the
   * next shows, the top tasks. Empty when there is nothing to list.
   */
  lines: HubLine[];
}

export interface HubLine {
  key: string;
  text: string;
  meta: string | null;
  /** Money rows: which way it went, so a row can colour or chart it. */
  tone?: 'positive' | 'negative';
  /** Money rows: the amount alone, formatted, without a sign. */
  amount?: string;
  /** Money rows: an expense someone is still owed back for. */
  owed?: boolean;
  /** Event rows: when it starts, for the stacked date. */
  startsAt?: string;
  /** Event rows: where it is. */
  place?: string | null;
}

/**
 * How many rows a card hands its list. More than a tall card can show: the
 * card draws the ones that fit and says "Tap to see all" when some are left
 * over, so this only has to be enough to fill the tallest card.
 */
const LINES = 12;

/** Only these two are prose. The other eight are countable. */
const HERO_WIDGETS: readonly WidgetType[] = ['FOCUS', 'CUSTOM'];

export interface HubCards {
  /** Every card, shown or not, so the editor can show hidden ones too. */
  cards: Record<CardWidgetType, HubCard>;
  /** The phone arrangement: order, sizes and hidden. */
  items: MobileLayoutItem[];
  source: MobileLayoutSource;
  /** True until the layout is known; the cards themselves load individually. */
  loading: boolean;
  error: Error | null;
}

/**
 * Every widget on the hub as a card, and the phone arrangement that places
 * them (`useVisibleWidgets`): order, size and hidden all come from it.
 *
 * Every query runs whether or not its widget is visible. Hiding is a P12
 * feature and the shipped default shows all ten, so gating each hook would add
 * an `enabled` parameter to nine shared hooks to save nothing today.
 */
export function useHubCards(boardId: string, theme: BoardTheme): HubCards {
  const layout = useVisibleWidgets(boardId);
  const me = useMe(true);

  // Recomputed per mount rather than per render: `from` is part of the query
  // key, and a fresh `new Date()` each render would refetch forever.
  const from = useMemo(() => new Date().toISOString(), []);

  const focus = useFocus(boardId);
  const notes = useBandNotes(boardId);
  const tasks = useTasks(boardId);
  const myTasks = useTasks(
    boardId,
    me.data ? { assigneeId: me.data.user.id, sort: 'dueDate' } : {},
  );
  const goals = useGoals(boardId);
  const shows = useEvents(boardId, { type: 'SHOW', from, limit: 20 });
  const rehearsals = useEvents(boardId, {
    type: 'REHEARSAL',
    from,
    limit: 20,
  });
  const meetings = useEvents(boardId, { type: 'MEETING', from, limit: 20 });
  const reminders = useReminders(boardId);
  const activity = useActivityFeed(boardId);
  const { can } = usePermissions();
  // The range last picked on the Finances page (this month by default), so the
  // card and the page agree. `usePeriodRange` keeps the query key stable.
  const [financePeriod] = useFinancePeriod(boardId);
  const financeRange = usePeriodRange(financePeriod);
  const finances = useFinanceSummary(boardId, financeRange, can('finance.view'));
  const polls = usePolls(boardId, { open: true });

  const summaries: Record<WidgetType, Omit<HubCard, keyof CardChrome>> = {
    FOCUS: (() => {
      const pins = focus.data ?? [];
      // The nearest horizon that has been set: this week beats this year.
      const pin = FocusPeriods.map((period) =>
        pins.find((p) => p.period === period && p.text.trim() !== ''),
      ).find((p) => p !== undefined);
      return {
        primary: pin?.text ?? null,
        qualifier: pin ? `this ${pin.period.toLowerCase()}` : null,
        urgent: false,
        loading: focus.isPending,
        // A tall card shows every horizon that is set, not just the nearest.
        lines: FocusPeriods.flatMap((period) => {
          const set = pins.find((p) => p.period === period && p.text.trim() !== '');
          return set && set !== pin
            ? [{ key: period, text: set.text, meta: `this ${period.toLowerCase()}` }]
            : [];
        }),
      };
    })(),

    CUSTOM: (() => {
      // Last edited first, as the ledger lists them: the card leads with
      // that note's title, and a tall card lists the ones after it.
      const all = notes.data ?? [];
      return {
        primary: all[0]?.title ?? null,
        qualifier: all[0] ? `edited ${shortAgo(all[0].updatedAt)}` : null,
        urgent: false,
        loading: notes.isPending,
        lines: all.slice(1, 1 + LINES).map((note) => ({
          key: note.id,
          text: note.title,
          meta: shortAgo(note.updatedAt),
        })),
      };
    })(),

    TODOS: (() => {
      // Subtasks belong to their parent, so the board's own count is roots only.
      const roots = (tasks.data ?? []).filter((t) => t.parentTaskId === null);
      const open = roots.filter((t) => !t.status.isDone);
      const dueToday = open.filter((t) => t.dueDate !== null && isToday(dueDay(t.dueDate))).length;
      return {
        primary: open.length === 0 ? null : count(open.length),
        qualifier: dueToday > 0 ? `${dueToday} due today` : null,
        urgent: dueToday > 0,
        loading: tasks.isPending,
        lines: open.slice(0, LINES).map(taskLine),
      };
    })(),

    MY_TASKS: (() => {
      const mine = (myTasks.data ?? []).filter((t) => t.parentTaskId === null && !t.status.isDone);
      const thisWeek = mine.filter(
        (t) => t.dueDate !== null && isThisWeek(dueDay(t.dueDate)),
      ).length;
      return {
        primary: mine.length === 0 ? null : count(mine.length),
        qualifier: thisWeek > 0 ? `${thisWeek} this week` : null,
        urgent: mine.some((t) => t.dueDate !== null && isToday(dueDay(t.dueDate))),
        loading: myTasks.isPending || me.isPending,
        lines: mine.slice(0, LINES).map(taskLine),
      };
    })(),

    GOALS: (() => {
      const all = goals.data ?? [];
      const active = all.filter((g) => g.completedAt === null);
      const done = all.length - active.length;
      return {
        primary: active.length === 0 ? null : count(active.length),
        qualifier: all.length > 0 ? `${Math.round((done / all.length) * 100)}% complete` : null,
        urgent: false,
        loading: goals.isPending,
        lines: active.slice(0, LINES).map((goal) => ({
          key: goal.id,
          text: goal.title,
          meta: `this ${goal.period.toLowerCase()}`,
        })),
      };
    })(),

    SHOWS: nextEventCard(shows, (event) => event.location),
    NEXT_REHEARSALS: nextEventCard(rehearsals),
    NEXT_MEETINGS: nextEventCard(meetings),

    REMINDERS: (() => {
      const open = (reminders.data ?? []).filter((r) => !r.done);
      const due = open.filter((r) => r.remindAt !== null && new Date(r.remindAt) <= new Date());
      const next = open
        .filter((r) => r.remindAt !== null)
        .sort((a, b) => a.remindAt!.localeCompare(b.remindAt!))[0];
      return {
        primary: open.length === 0 ? null : count(open.length),
        qualifier: next?.remindAt ? shortDate(next.remindAt) : null,
        urgent: due.length > 0,
        loading: reminders.isPending,
        lines: [...open]
          // Timed ones first, soonest first; standing notes after.
          .sort((a, b) =>
            a.remindAt === null
              ? 1
              : b.remindAt === null
                ? -1
                : a.remindAt.localeCompare(b.remindAt),
          )
          .slice(0, LINES)
          .map((reminder) => ({
            key: reminder.id,
            text: reminder.title,
            meta: reminder.remindAt ? shortDate(reminder.remindAt) : null,
          })),
      };
    })(),

    ACTIVITY_FEED: (() => {
      const items = activity.data?.pages.flatMap((page) => page.items) ?? [];
      // "N new since your last visit" is what the design asked for, and it
      // needs a per-device last-seen marker that nothing writes yet. Counting
      // the last day says something true with no hidden state; the unread
      // version belongs with the Inbox work in P9.
      const today = items.filter((item) => isToday(item.createdAt)).length;
      return {
        primary: today === 0 ? null : count(today),
        qualifier: items[0] ? shortAgo(items[0].createdAt) : null,
        urgent: false,
        loading: activity.isPending,
        lines: items.slice(0, LINES).map((item) => ({
          key: item.id,
          text: `${item.actor?.displayName ?? 'Someone'} ${activityText(item)}`,
          meta: shortAgo(item.createdAt),
        })),
      };
    })(),

    FINANCES: (() => {
      const data = finances.data;
      if (!data) {
        return {
          primary: null,
          qualifier: null,
          urgent: false,
          loading: finances.isPending && can('finance.view'),
          lines: [],
        };
      }
      const money = (cents: number) => formatMoney(cents, data.currency);
      const myId = me.data?.user.id;
      const mine = data.balances.members.find((m) => m.userId === myId)?.owedCents ?? 0;
      const touched = data.totals.incomeCents > 0 || data.totals.expenseCents > 0;
      // An empty range on a band with history (the 1st of the month, say) is
      // still a real figure, $0, not "Nothing yet", which reads as no entries.
      const hasHistory =
        touched ||
        data.balances.bandFundCents !== 0 ||
        data.balances.owedCents !== 0 ||
        data.owed.length > 0;
      // What needs a hand: for an admin, members to pay back; for a member,
      // what the band still owes them.
      const toPayBack = can('finance.manage') ? data.owed : [];
      const owedToMe = data.owed.filter((e) => e.handledById === myId);
      // The same big number as the Finances page: the band fund, all time.
      const fund = data.balances.bandFundCents;
      // Band fund first: the owed note comes after it so a narrow card cuts
      // the note, never the label.
      const owedNote =
        toPayBack.length > 0
          ? `${money(data.balances.owedCents)} to pay back`
          : mine > 0
            ? `${money(mine)} owed to you`
            : null;
      return {
        primary: hasHistory ? (fund < 0 ? `−${money(-fund)}` : money(fund)) : null,
        primaryTone: fund < 0 ? 'negative' : undefined,
        qualifier: hasHistory ? ['band fund', owedNote].filter(Boolean).join(' · ') : null,
        urgent: toPayBack.length > 0,
        loading: false,
        lines: [
          ...(toPayBack.length > 0 ? toPayBack : owedToMe).map((entry) => ({
            key: entry.id,
            text: entry.description || categoryLabel(entry.category),
            meta: 'owed back',
            tone: 'negative' as const,
            amount: money(entry.amountCents),
            owed: true,
          })),
          ...data.totals.byCategory.map((c) => ({
            key: c.category,
            text: categoryLabel(c.category),
            meta: money(c.kind === 'INCOME' ? c.cents : -c.cents),
            tone: c.kind === 'INCOME' ? ('positive' as const) : ('negative' as const),
            amount: money(c.cents),
          })),
        ].slice(0, LINES),
      };
    })(),

    AVAILABILITY: (() => {
      const open = polls.data ?? [];
      const myId = me.data?.user.id;
      // Waiting on me: open polls I was asked on and haven't answered.
      const mine = open.filter((poll) =>
        poll.invitees.some((i) => i.userId === myId && i.answeredAt === null),
      );
      const tally = (poll: (typeof open)[number]) => {
        const answered = poll.invitees.filter((i) => i.answeredAt !== null).length;
        return { answered, waiting: poll.invitees.length - answered };
      };
      if (open.length === 1) {
        // One poll: who has answered and who hasn't.
        const poll = open[0];
        const { answered, waiting } = tally(poll);
        return {
          primary: `${answered}/${poll.invitees.length}`,
          qualifier: `answered · ${pollTitle(poll)}`,
          urgent: mine.length > 0,
          loading: false,
          lines: [...poll.invitees]
            .sort((a, b) => Number(a.answeredAt !== null) - Number(b.answeredAt !== null))
            .slice(0, LINES)
            .map((i) => ({
              key: i.userId,
              text: i.displayName,
              meta: i.answeredAt === null ? 'waiting' : 'answered',
            })),
          ...(waiting === 0 ? { qualifier: `everyone answered · ${pollTitle(poll)}` } : {}),
        };
      }
      // Several: how many are open, and how many need me.
      return {
        primary: open.length > 0 ? String(open.length) : null,
        qualifier:
          open.length > 0
            ? [`open ${open.length === 1 ? 'poll' : 'polls'}`, mine.length > 0 ? `${mine.length} need you` : null]
                .filter(Boolean)
                .join(' · ')
            : null,
        urgent: mine.length > 0,
        empty: 'No open polls',
        loading: polls.isPending,
        lines: open.slice(0, LINES).map((poll) => {
          const { answered } = tally(poll);
          return {
            key: poll.id,
            text: pollTitle(poll),
            meta: `${formatPollDay(poll.days[0])} · ${answered}/${poll.invitees.length}`,
          };
        }),
      };
    })(),

    // A page, not a card — never in the layout, but the record must be total.
    CALENDAR: {
      primary: null,
      qualifier: null,
      urgent: false,
      loading: false,
      lines: [],
    },
  };

  const card = (widgetType: CardWidgetType): HubCard => ({
    widgetType,
    title: WIDGET_META[widgetType].title,
    slot: resolveWidgetColor(theme, widgetType, WIDGET_META[widgetType].defaultColor ?? 'base'),
    icon: WIDGET_ICONS[widgetType],
    kind: HERO_WIDGETS.includes(widgetType) ? 'hero' : 'stat',
    ...summaries[widgetType],
  });

  const cards = Object.fromEntries(
    layout.items.map((item) => [item.widgetType, card(item.widgetType)]),
  ) as Record<CardWidgetType, HubCard>;

  return {
    cards,
    items: layout.items,
    source: layout.source,
    loading: layout.loading,
    error: layout.error,
  };
}

/** The fields the layout supplies, which each summary does not. */
type CardChrome = Pick<HubCard, 'widgetType' | 'title' | 'slot' | 'icon' | 'kind'>;

/**
 * Shows, rehearsals and meetings are the same card over a different event
 * type: the next date, and either where it is or how many follow.
 */
function nextEventCard(
  query: ReturnType<typeof useEvents>,
  qualify?: (event: { location: string | null }) => string | null,
): Omit<HubCard, keyof CardChrome> {
  const events = query.data ?? [];
  const next = events[0];
  const fallback = events.length > 1 ? `${events.length - 1} more` : null;

  return {
    primary: next ? shortDate(next.startsAt) : null,
    qualifier: next ? (qualify?.(next) ?? null) || fallback : null,
    urgent: next !== undefined && isToday(next.startsAt),
    loading: query.isPending,
    lines: events.slice(0, LINES).map((event) => ({
      key: event.id,
      text: event.title,
      meta: shortDate(event.startsAt),
      startsAt: event.startsAt,
      place: event.location,
    })),
  };
}

function taskLine(task: { id: string; title: string; dueDate: string | null }): HubLine {
  return {
    key: task.id,
    text: task.title,
    meta: task.dueDate ? shortDate(dueDay(task.dueDate)) : null,
  };
}

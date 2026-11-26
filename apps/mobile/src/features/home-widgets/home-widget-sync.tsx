import { useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import {
  useActivityFeed,
  useBandNotes,
  useBoard,
  useEvents,
  useFinanceSummary,
  useFocus,
  useGoals,
  useInbox,
  useMe,
  useMyEventReminders,
  useMyTaskReminders,
  usePermissions,
  useReminders,
  useTasks,
} from '@artist/api-client';
import { monthToDate, resolveBoardTheme } from '@artist/shared';
import { useSelectedBoard } from '@/features/board/selected-board';
import { useMascot } from '@/features/mascot/mascot-preference';
import { reportError } from '@/lib/report-error';
import type { WidgetInput } from './model';
import { publishWidgets } from './publish';
import type { WidgetSource } from './source';

/** How long to wait for queries to settle before redrawing the widgets. */
const SETTLE_MS = 1500;

/**
 * Keeps the home screen widgets showing the band that is open in the app.
 *
 * Reads the same queries the hub does (same keys, so nothing is fetched
 * twice), turns them into a `WidgetSource` and publishes it whenever it
 * changes, and once more as the app goes to the background. Widgets can't
 * reach the API themselves, so what they show is as fresh as the last time
 * the app had data. Mounted once, inside the tabs, where a board is selected.
 */
export function HomeWidgetSync() {
  const { board, boards, loading } = useSelectedBoard();
  if (loading) return null;
  if (!board) return <Publish source={boards.length === 0 ? { kind: 'empty', state: 'noBand' } : null} />;
  if (board.subscriptionRequired) return <Publish source={{ kind: 'empty', state: 'locked' }} />;
  return <BandSync key={board.id} boardId={board.id} />;
}

function BandSync({ boardId }: { boardId: string }) {
  const { board } = useSelectedBoard();
  const { mascot } = useMascot();
  const me = useMe(true);
  const meId = me.data?.user.id;
  const detail = useBoard(boardId);
  const { can } = usePermissions();
  // Fixed per mount: `from` and the month are part of the query keys.
  const from = useMemo(() => new Date().toISOString(), []);
  const month = useMemo(() => monthToDate(), []);

  const events = useEvents(boardId, { from, limit: 40 });
  const tasks = useTasks(boardId, meId ? { assigneeId: meId, sort: 'dueDate' } : {});
  const reminders = useReminders(boardId);
  const myTaskReminders = useMyTaskReminders(boardId);
  const myEventReminders = useMyEventReminders(boardId);
  const focus = useFocus(boardId);
  const goals = useGoals(boardId);
  const finance = useFinanceSummary(boardId, month, can('finance.view'));
  const activity = useActivityFeed(boardId);
  const inbox = useInbox();
  const notes = useBandNotes(boardId);

  const settled =
    !!meId && !!board && !events.isPending && !tasks.isPending && !detail.isPending;

  const source = useMemo<WidgetSource | null>(() => {
    if (!settled || !board || !meId) return null;
    const input: WidgetInput = {
      board: {
        id: board.id,
        name: detail.data?.name ?? board.name,
        palette: board.palette,
        theme: detail.data ? resolveBoardTheme(detail.data.theme) : null,
        locked: false,
      },
      me: { id: meId },
      events: events.data ?? [],
      tasks: tasks.data ?? [],
      reminders: reminders.data ?? [],
      myTaskReminders: Object.fromEntries(myTaskReminders.data ?? []),
      myEventReminders: Object.fromEntries(myEventReminders.data ?? []),
      focus: focus.data ?? [],
      goals: goals.data ?? [],
      finance: finance.data ?? null,
      activity: activity.data?.pages[0]?.items ?? [],
      inbox: inbox.data ?? [],
      notes: notes.data ?? [],
      mascot,
    };
    return { kind: 'band', input };
  }, [
    settled, board, meId, detail.data, events.data, tasks.data, reminders.data,
    myTaskReminders.data, myEventReminders.data, focus.data, goals.data,
    finance.data, activity.data, inbox.data, notes.data, mascot,
  ]);

  return <Publish source={source} />;
}

/** Publishes `source` once it stops changing, and again on backgrounding. */
function Publish({ source }: { source: WidgetSource | null }) {
  const latest = useRef(source);
  const lastSent = useRef<string | null>(null);
  latest.current = source;

  useEffect(() => {
    if (!source) return;
    const timer = setTimeout(() => send(source, lastSent), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [source]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // Going to the background is the moment the widgets are looked at next,
      // and the last chance before the OS suspends us. Force a send so the
      // "Updated" time and relative words are current.
      if (state === 'background' && latest.current) {
        lastSent.current = null;
        send(latest.current, lastSent);
      }
    });
    return () => sub.remove();
  }, []);

  return null;
}

/**
 * Dev only: the widget lab (`/widget-lab`) sets this while it shows the sample
 * band, so a refetch of the real band doesn't paint over it.
 */
export const widgetLab = { paused: false };

function send(source: WidgetSource, lastSent: { current: string | null }) {
  if (__DEV__ && widgetLab.paused) return;
  const json = JSON.stringify(source);
  if (json === lastSent.current) return;
  lastSent.current = json;
  publishWidgets(source).catch((error: unknown) => reportError(error, { where: 'homeWidgets' }));
}

/** Clears the widgets on sign-out, so the next person doesn't see the last band. */
export function publishSignedOut() {
  if (__DEV__ && widgetLab.paused) return;
  publishWidgets({ kind: 'empty', state: 'signedOut' }).catch((error: unknown) =>
    reportError(error, { where: 'homeWidgets' }),
  );
}

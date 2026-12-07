/**
 * A made-up band with something in every widget, for the dev-only widget lab
 * (`/widget-lab`) and for design screenshots. Dates are relative to `now` so
 * the countdowns always read sensibly. Never shipped to users: only the lab
 * imports it, and the lab renders nothing outside development builds.
 */
import type { BoardPalette, FinanceSummaryDto, NoteDto } from '@artist/shared';
import type {
  ActivityItemDto,
  EventDto,
  GoalDto,
  MentionNotificationDto,
  ReminderDto,
  TaskDto,
} from '@artist/api-client';
import type { WidgetInput } from './model';

const BOARD = 'sample-board';
const ME = 'sample-me';

function at(now: Date, days: number, hour: number, minute = 0): string {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, minute).toISOString();
}
/** A due date: a calendar day stored as UTC midnight, as the API sends it. */
function due(now: Date, days: number): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString();
}
function ago(now: Date, minutes: number): string {
  return new Date(now.getTime() - minutes * 60_000).toISOString();
}

const BOOKED = { id: 'st-booked', name: 'Confirmed', color: '#2f9e5b', category: 'BOOKED' as const };
const HOLD = { id: 'st-hold', name: 'On hold', color: '#e0a526', category: 'HOLD' as const };

function event(
  now: Date,
  id: string,
  type: EventDto['type'],
  title: string,
  days: number,
  hour: number,
  location: string | null,
  address: string | null,
  status: typeof BOOKED | typeof HOLD | null = null,
): EventDto {
  return {
    id, boardId: BOARD, type, title, location, address,
    startsAt: at(now, days, hour), endsAt: null, archivedAt: null,
    createdAt: ago(now, 9000), updatedAt: ago(now, 600),
    showStatusId: status?.id ?? null, showStatus: status, taskCount: 0,
  };
}

function task(now: Date, id: string, title: string, dueIn: number | null, priority: TaskDto['priority'] = 'MEDIUM', done = false): TaskDto {
  return {
    id, boardId: BOARD, title, priority, statusId: done ? 'done' : 'todo',
    status: { id: done ? 'done' : 'todo', name: done ? 'Done' : 'To do', color: '#888888', isDone: done },
    dueDate: dueIn === null ? null : due(now, dueIn), sortOrder: 0, parentTaskId: null,
    goal: null, event: null, archivedAt: null, createdAt: ago(now, 5000), updatedAt: ago(now, 100),
    assignees: [{ id: ME, displayName: 'You', avatarUrl: null }], checklist: [],
    subtaskCount: 0, openSubtaskCount: 0, checklistCount: 0,
  };
}

function goal(now: Date, id: string, title: string, period: GoalDto['period'], total: number, open: number): GoalDto {
  return {
    id, boardId: BOARD, title, period, dueDate: null, completedAt: null, archivedAt: null,
    createdAt: ago(now, 40000), updatedAt: ago(now, 300), taskCount: total, openTaskCount: open,
  };
}

function activity(now: Date, id: string, who: string, type: ActivityItemDto['type'], meta: Record<string, unknown>, minutesAgo: number): ActivityItemDto {
  return { id, type, actor: { id: who, displayName: who, avatarUrl: null }, meta, createdAt: ago(now, minutesAgo) };
}

export function sampleInput(now = new Date(), palette: BoardPalette = 'playful'): WidgetInput {
  const events = [
    event(now, 'e1', 'SHOW', 'Neon Harbor at The Lantern', 3, 21, 'The Lantern', '412 Grand St, Brooklyn, NY 11211', BOOKED),
    event(now, 'r1', 'REHEARSAL', 'Full run through', 1, 19, 'Studio B', '88 Ash Ave, Queens, NY 11101'),
    event(now, 'm1', 'MEETING', 'Merch + setlist call', 2, 12, 'Video call', null),
    event(now, 'e2', 'SHOW', 'Winter Lights Festival', 9, 20, 'Pier 17 Stage', '89 South St, New York, NY 10038', BOOKED),
    event(now, 'e3', 'SHOW', 'Record store session', 16, 18, 'Spin Cycle Records', '233 Bedford Ave, Brooklyn, NY 11211', HOLD),
    event(now, 'e4', 'SHOW', 'Hometown show', 24, 21, 'The Velvet Room', '17 Main St, Hudson, NY 12534', BOOKED),
    event(now, 'r2', 'REHEARSAL', 'New songs', 8, 18, 'Studio B', '88 Ash Ave, Queens, NY 11101'),
  ];
  const tasks = [
    task(now, 't1', 'Send stage plot to The Lantern', -1, 'HIGH'),
    task(now, 't2', 'Confirm van pickup time', 0, 'HIGH'),
    task(now, 't3', 'Print 50 setlists', 2),
    task(now, 't4', 'Restring the Tele', 2, 'LOW'),
    task(now, 't5', 'Post the festival announcement', 5),
    task(now, 't6', 'Mix notes for "Low Tide"', null),
    task(now, 't7', 'Order more tote bags', 12, 'LOW'),
  ];
  const reminders: ReminderDto[] = [
    { id: 'rm1', boardId: BOARD, title: 'Load-in at The Lantern', remindAt: at(now, 3, 17, 30), done: false, archivedAt: null, createdAt: ago(now, 900) },
    { id: 'rm2', boardId: BOARD, title: 'Pay the rehearsal room', remindAt: at(now, 1, 10), done: false, archivedAt: null, createdAt: ago(now, 900) },
    { id: 'rm3', boardId: BOARD, title: 'Bring the spare DI box', remindAt: null, done: false, archivedAt: null, createdAt: ago(now, 900) },
  ];
  const finance: FinanceSummaryDto = {
    currency: 'USD',
    totals: {
      incomeCents: 184000, expenseCents: 61250, netCents: 122750, expectedCents: 90000,
      byCategory: [],
      byMonth: [{ month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, incomeCents: 184000, expenseCents: 61250 }],
    },
    balances: {
      members: [{ userId: ME, paidCents: 14200, paidBackCents: 0, owedCents: 14200 }],
      bandFundCents: 248760,
      owedCents: 21900,
    },
    members: [],
    owed: [],
  };
  const inbox: MentionNotificationDto[] = [
    { id: 'i1', kind: 'MENTION', taskId: 't1', entryId: null, pollId: null, pollAnswered: null, pollClosed: null, boardId: BOARD, boardName: 'Neon Harbor', actorName: 'Maya Chen', taskTitle: 'Send stage plot to The Lantern', excerpt: '@you can you add the second vocal mic before Thursday?', createdAt: ago(now, 25) },
    { id: 'i2', kind: 'PAID_BACK', taskId: null, entryId: 'f1', pollId: null, pollAnswered: null, pollClosed: null, boardId: BOARD, boardName: 'Neon Harbor', actorName: 'Theo Park', taskTitle: 'Strings · $42.00', excerpt: 'Paid you back for strings', createdAt: ago(now, 190) },
    { id: 'i3', kind: 'MENTION', taskId: 't5', entryId: null, pollId: null, pollAnswered: null, pollClosed: null, boardId: BOARD, boardName: 'Neon Harbor', actorName: 'Jules Ortiz', taskTitle: 'Post the festival announcement', excerpt: '@you poster is in the drive, caption ideas welcome', createdAt: ago(now, 600) },
  ];
  const notes: NoteDto[] = [
    { id: 'n1', title: 'Setlist: The Lantern', body: 'Open with Low Tide, then Glasshouse, Paper Moon. Slow one in the middle (Salt). Close on Neon Harbor, encore Night Bus if the room is up for it.', createdAt: ago(now, 3000), updatedAt: ago(now, 45) },
    { id: 'n2', title: 'Festival day plan', body: 'Soundcheck 2:15. Green room after 4. Merch table needs two people from 6.', createdAt: ago(now, 5000), updatedAt: ago(now, 1400) },
    { id: 'n3', title: 'Gear list', body: 'Two DI boxes, spare snare head, 9V batteries, gaffer tape.', createdAt: ago(now, 9000), updatedAt: ago(now, 4000) },
    { id: 'n4', title: 'Lyric ideas', body: 'Something about the ferry at night.', createdAt: ago(now, 12000), updatedAt: ago(now, 9000) },
  ];
  return {
    board: { id: BOARD, name: 'Neon Harbor', palette, theme: null, locked: false },
    me: { id: ME },
    events,
    tasks,
    reminders,
    myTaskReminders: { t2: at(now, 0, 16) },
    myEventReminders: { e1: at(now, 3, 15) },
    focus: [
      { period: 'WEEK', text: 'Nail the new set for Saturday' },
      { period: 'YEAR', text: 'Release the first EP' },
    ],
    goals: [
      goal(now, 'g1', 'Release the Low Tide EP', 'YEARLY', 12, 5),
      goal(now, 'g2', 'Book 6 shows this month', 'MONTHLY', 6, 2),
      goal(now, 'g3', 'Grow the mailing list to 500', 'YEARLY', 5, 4),
      goal(now, 'g4', 'Finish merch redesign', 'MONTHLY', 4, 1),
    ],
    finance,
    activity: [
      activity(now, 'a1', 'Maya Chen', 'TASK_COMPLETED', { taskTitle: 'Book the van' }, 12),
      activity(now, 'a2', 'Theo Park', 'FINANCE_ENTRY_ADDED', { kind: 'EXPENSE', label: 'Strings', amount: '$42.00' }, 55),
      activity(now, 'a3', 'Jules Ortiz', 'COMMENT_ADDED', { taskTitle: 'Post the festival announcement' }, 130),
      activity(now, 'a4', 'Maya Chen', 'SHOW_STATUS_CHANGED', { eventTitle: 'Winter Lights Festival', fromStatus: 'On hold', toStatus: 'Confirmed' }, 300),
      activity(now, 'a5', 'Sam Rivera', 'TASK_CREATED', { taskTitle: 'Print 50 setlists' }, 640),
      activity(now, 'a6', 'Theo Park', 'GOAL_COMPLETED', { goalTitle: 'Record demos' }, 1500),
    ],
    inbox,
    notes,
  };
}

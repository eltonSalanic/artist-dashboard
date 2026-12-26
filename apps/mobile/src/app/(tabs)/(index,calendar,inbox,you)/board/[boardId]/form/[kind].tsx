import { useLocalSearchParams } from 'expo-router';
import {
  EventTypes,
  FinanceKinds,
  PollKinds,
  type PollKind,
  NoteItemKinds,
  LinkParentKinds,
  type LinkParentKind,
  type EventType,
  type FinanceKind,
  type NoteItemKind,
} from '@artist/shared';
import { BoardPermissions } from '@/features/board/board-permissions';
import { EventForm } from '@/features/forms/event-form';
import { FinanceForm } from '@/features/forms/finance-form';
import { FocusForm } from '@/features/forms/focus-form';
import { GoalForm } from '@/features/forms/goal-form';
import { ItemLinkForm } from '@/features/forms/item-link-form';
import { ItemNoteForm } from '@/features/forms/item-note-form';
import { ReminderForm } from '@/features/forms/reminder-form';
import { TaskForm } from '@/features/forms/task-form';
import { FillInForm } from '@/features/polls/fill-in-form';
import { PollAnswerForm } from '@/features/polls/poll-answer-form';
import { PollForm } from '@/features/polls/poll-form';

/**
 * `/board/:boardId/form/:kind` — every create and edit form, as a modal.
 *
 *   ?id=…            edit that item; absent, create one
 *   ?parentTaskId=…  a new subtask (kind `task`)
 *   ?goalId=…, ?eventId=…  a new task already linked to that goal or event
 *   ?type=SHOW|…     what a new event starts as (kind `event`)
 *   ?on=TASK|…&parentId=…  what a titled note hangs off (kind `item-note`;
 *                    kind `note` is one of the band's own, on nothing)
 *   ?money=INCOME|EXPENSE  what a new ledger entry starts as (kind `finance`)
 *   ?eventId=…       the show a ledger entry belongs to
 *   ?poll=CONFIRM|FIND  which availability poll to start (kind `poll`), and
 *     &type=…&day=…&start=…&end=…&title=…&location=…&address=…  what it starts
 *     filled in with, and &eventId=… the event it asks about (from the event
 *     page's Confirm: its answers then show on the event)
 *   ?id=…            the poll to answer (kind `poll-answer`)
 *   ?id=…            the poll to add a fill-in to (kind `fill-in`)
 *   ?pollId=…&day=…&start=…&end=…  a new event filled in from a poll (kind `event`)
 *
 * One route rather than ten: the forms share their frame, and the stack only
 * has to be told once that this is a modal.
 */
export default function Form() {
  const {
    boardId,
    kind,
    id,
    parentTaskId,
    goalId,
    eventId,
    type,
    on,
    parentId,
    money,
    poll,
    pollId,
    day,
    start,
    end,
    title,
    location,
    address,
  } = useLocalSearchParams<{
      boardId: string;
      kind: string;
      id?: string;
      parentTaskId?: string;
      goalId?: string;
      eventId?: string;
      type?: string;
      on?: string;
      parentId?: string;
      money?: string;
      poll?: string;
      pollId?: string;
      day?: string;
      start?: string;
      end?: string;
      title?: string;
      location?: string;
      address?: string;
    }>();

  // Query parameters come from a URL, so they can be anything.
  const eventType = (EventTypes as readonly string[]).includes(type ?? '')
    ? (type as EventType)
    : undefined;

  const form = (() => {
    switch (kind) {
      case 'event':
        return (
          <EventForm
            boardId={boardId}
            eventId={id}
            type={eventType}
            fromPoll={pollId && day ? { pollId, day, start: minute(start), end: minute(end) } : undefined}
          />
        );
      case 'poll':
        return (
          <PollForm
            boardId={boardId}
            kind={(PollKinds as readonly string[]).includes(poll ?? '') ? (poll as PollKind) : 'CONFIRM'}
            seed={{
              eventType,
              day: day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined,
              start: minute(start),
              end: minute(end),
              title,
              location,
              address,
              forEventId: eventId,
            }}
          />
        );
      case 'poll-answer':
        return id ? <PollAnswerForm boardId={boardId} pollId={id} /> : null;
      case 'fill-in':
        return id ? <FillInForm boardId={boardId} pollId={id} /> : null;
      case 'reminder':
        return <ReminderForm boardId={boardId} reminderId={id} />;
      case 'goal':
        return <GoalForm boardId={boardId} goalId={id} />;
      case 'focus':
        return <FocusForm boardId={boardId} />;
      case 'note':
        // A note in the band's Notes widget, attached to nothing.
        return <ItemNoteForm boardId={boardId} kind="BAND" noteId={id} />;
      case 'finance':
        return (
          <FinanceForm
            boardId={boardId}
            entryId={id}
            eventId={eventId}
            kind={
              (FinanceKinds as readonly string[]).includes(money ?? '')
                ? (money as FinanceKind)
                : undefined
            }
          />
        );
      case 'item-link':
        return (LinkParentKinds as readonly string[]).includes(on ?? '') && parentId ? (
          <ItemLinkForm boardId={boardId} kind={on as LinkParentKind} parentId={parentId} />
        ) : null;
      case 'item-note':
        return (NoteItemKinds as readonly string[]).includes(on ?? '') && parentId ? (
          <ItemNoteForm
            boardId={boardId}
            kind={on as NoteItemKind}
            parentId={parentId}
            noteId={id}
          />
        ) : null;
      default:
        return (
          <TaskForm
            boardId={boardId}
            taskId={id}
            parentTaskId={parentTaskId}
            goalId={goalId}
            eventId={eventId}
          />
        );
    }
  })();

  return <BoardPermissions boardId={boardId}>{form}</BoardPermissions>;
}

/** A minute of the day from a URL, or null when it isn't one. */
function minute(value: string | undefined): number | null {
  const n = Number(value);
  return value !== undefined && Number.isInteger(n) && n >= 0 && n <= 1440 ? n : null;
}

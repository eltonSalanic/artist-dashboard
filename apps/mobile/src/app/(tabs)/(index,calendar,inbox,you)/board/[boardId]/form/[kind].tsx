import { useLocalSearchParams } from 'expo-router';
import {
  EventTypes,
  FinanceKinds,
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
 *
 * One route rather than ten: the forms share their frame, and the stack only
 * has to be told once that this is a modal.
 */
export default function Form() {
  const { boardId, kind, id, parentTaskId, goalId, eventId, type, on, parentId, money } =
    useLocalSearchParams<{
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
    }>();

  // Query parameters come from a URL, so they can be anything.
  const eventType = (EventTypes as readonly string[]).includes(type ?? '')
    ? (type as EventType)
    : undefined;

  const form = (() => {
    switch (kind) {
      case 'event':
        return <EventForm boardId={boardId} eventId={id} type={eventType} />;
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

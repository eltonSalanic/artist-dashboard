import { router, Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useGoal, usePermissions, useTasks } from '@artist/api-client';
import { daysFromToday, type GoalPeriod } from '@artist/shared';
import { SectionCards } from '@/components/section';
import { DetailLoading, DetailMissing, HeaderEdit } from '@/features/board/detail-poster';
import {
  ActionCapsule,
  CAPSULE_ROOM,
  DetailHeader,
  FactGrid,
  FactTile,
  type CapsuleAction,
} from '@/features/board/detail-tiles';
import { daysAway, dueDay, shortDate } from '@/features/board/format';
import { useGoalCompletion } from '@/features/board/goal-completion';
import { useWidgetInk } from '@/features/board/spoke-header';
import { ItemLinksSection } from '@/features/item-links/item-links-section';
import { ItemNotesSection, noteFormHref } from '@/features/item-notes/item-notes-section';
import { LinkedTasks } from '@/features/links/linked-tasks';
import { spacing, useThemeColors } from '@/theme';

// Web's labels (`goalPeriodLabel`), as in the goal form.
const PERIOD_LABEL: Record<GoalPeriod, string> = {
  YEARLY: 'Yearly',
  MONTHLY: 'Monthly',
  DAILY: 'Daily',
};

/**
 * One goal and the tasks that make it up — the phone had the goal's fields
 * (its edit form) but nowhere to see what it was made of, so completing a
 * goal finished tasks nobody on the phone could see.
 *
 * Open to every member. Edit in the header and the complete button are for
 * whoever may manage goals; linking tasks is for whoever may edit tasks.
 * Wrapped by its route in `BoardPermissions`.
 */
export function GoalDetailScreen({ boardId, goalId }: { boardId: string; goalId: string }) {
  const colors = useThemeColors();
  const goal = useGoal(boardId, goalId);
  const completion = useGoalCompletion(boardId);
  const ink = useWidgetInk(boardId, 'GOALS');
  const { can } = usePermissions();
  const canManage = can('goal.manage');
  const archived = goal.data ? goal.data.archivedAt !== null : false;
  // The list the tasks card below shows, so the progress tile costs no request.
  const tasks = useTasks(boardId, { goalId, includeArchived: archived });

  if (goal.isPending) return <DetailLoading />;

  if (goal.isError || !goal.data) {
    return (
      <DetailMissing what="Goal" reason="It may have been deleted, or belong to another band." />
    );
  }

  const g = goal.data;
  const done = completion.pendingDone(g);
  const due = g.dueDate ? dueDay(g.dueDate) : null;
  const overdue = due !== null && !done && daysFromToday(due) < 0;
  const roots = (tasks.data ?? []).filter((t) => t.parentTaskId === null);
  const finished = roots.filter((t) => t.status.isDone).length;

  const actions: CapsuleAction[] = [
    ...(canManage && !archived
      ? [
          {
            key: 'complete',
            label: done ? 'Reopen goal' : 'Complete goal',
            icon: done
              ? { sf: 'arrow.uturn.backward', md: 'undo' }
              : { sf: 'checkmark', md: 'check' },
            disabled: completion.isPending,
            onPress: () => completion.toggle(g),
          } satisfies CapsuleAction,
        ]
      : []),
    ...(can('task.editFields') && !archived
      ? [
          {
            key: 'task',
            label: 'Add task',
            icon: { sf: 'plus.circle', md: 'add-circle-outline' },
            accessibilityLabel: 'Add a linked task',
            onPress: () => router.push(`/board/${boardId}/form/task?goalId=${g.id}`),
          } satisfies CapsuleAction,
        ]
      : []),
    ...(canManage
      ? [
          {
            key: 'note',
            label: 'Note',
            icon: { sf: 'note.text.badge.plus', md: 'note-add' },
            accessibilityLabel: 'Add note',
            onPress: () => router.push(noteFormHref(boardId, 'GOAL', g.id)),
          } satisfies CapsuleAction,
        ]
      : []),
  ];

  return (
    <>
      <Stack.Screen
        options={{
          headerRight:
            canManage && !archived
              ? () => (
                  <HeaderEdit
                    label="Edit goal"
                    onPress={() => router.push(`/board/${boardId}/form/goal?id=${g.id}`)}
                  />
                )
              : undefined,
        }}
      />
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView
          style={{ flex: 1 }}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: spacing.md + (actions.length > 0 ? CAPSULE_ROOM : 0),
            gap: spacing.md,
          }}
        >
          <DetailHeader
            boardId={boardId}
            ink={ink}
            label={`${PERIOD_LABEL[g.period]} goal`}
            aside={archived ? 'Archived' : null}
            title={g.title}
            done={done}
          />

          <FactGrid>
            <FactTile
              ink={ink}
              icon={{ sf: 'target', md: 'track-changes' }}
              label="State"
              value={archived ? 'Archived' : done ? 'Completed' : 'Open'}
            />
            <FactTile
              ink={ink}
              icon={{ sf: 'calendar', md: 'event' }}
              label="Due"
              value={due ? shortDate(due) : 'No date'}
              empty={due === null}
              sub={due && !done ? (overdue ? `Overdue · ${daysAway(due)}` : daysAway(due)) : null}
              alert={overdue}
            />
            <FactTile
              ink={ink}
              icon={{ sf: 'checklist', md: 'checklist' }}
              label="Tasks done"
              value={tasks.isPending ? '…' : roots.length === 0 ? 'None yet' : `${finished} of ${roots.length}`}
              empty={tasks.isPending || roots.length === 0}
            />
            <FactTile
              ink={ink}
              icon={{ sf: 'repeat', md: 'repeat' }}
              label="Period"
              value={PERIOD_LABEL[g.period]}
            />
          </FactGrid>

          <SectionCards>
            <ItemNotesSection boardId={boardId} kind="GOAL" parentId={g.id} canEdit={canManage} />

            <ItemLinksSection boardId={boardId} kind="GOAL" parentId={g.id} />

            <LinkedTasks boardId={boardId} link={{ goalId: g.id }} archived={archived} />
          </SectionCards>
        </ScrollView>
        <ActionCapsule ink={ink} actions={actions} />
      </View>
    </>
  );
}

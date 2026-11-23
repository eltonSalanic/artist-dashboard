import { router, Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { usePermissions, useReminder, useUpdateReminder } from '@artist/api-client';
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
import { daysAway, shortDate, timeOfDay } from '@/features/board/format';
import { useWidgetInk } from '@/features/board/spoke-header';
import { ItemLinksSection } from '@/features/item-links/item-links-section';
import { ItemNotesSection, noteFormHref } from '@/features/item-notes/item-notes-section';
import { spacing, useThemeColors } from '@/theme';

/**
 * One reminder, read in full — web's reminder modal, with its titled notes,
 * for every member, not only the ones who may edit it.
 *
 * Edit in the header and the done button are for whoever may manage
 * reminders. Wrapped by its route in `BoardPermissions`.
 */
export function ReminderDetailScreen({
  boardId,
  reminderId,
}: {
  boardId: string;
  reminderId: string;
}) {
  const colors = useThemeColors();
  const reminder = useReminder(boardId, reminderId);
  const update = useUpdateReminder(boardId);
  const ink = useWidgetInk(boardId, 'REMINDERS');
  const { can } = usePermissions();
  const canManage = can('reminder.manage');

  if (reminder.isPending) return <DetailLoading />;

  if (reminder.isError || !reminder.data) {
    return (
      <DetailMissing what="Reminder" reason="It may have been deleted, or belong to another band." />
    );
  }

  const r = reminder.data;
  const archived = r.archivedAt !== null;
  // A tick in flight shows where it is going.
  const done = update.isPending ? (update.variables?.dto.done ?? r.done) : r.done;
  const overdue = !done && r.remindAt !== null && new Date(r.remindAt) <= new Date();

  const actions: CapsuleAction[] = canManage && !archived
    ? [
        {
          key: 'done',
          label: done ? 'Mark not done' : 'Mark done',
          icon: done
            ? { sf: 'arrow.uturn.backward', md: 'undo' }
            : { sf: 'checkmark', md: 'check' },
          disabled: update.isPending,
          onPress: () => update.mutate({ reminderId: r.id, dto: { done: !r.done } }),
        },
        {
          key: 'note',
          label: 'Note',
          icon: { sf: 'note.text.badge.plus', md: 'note-add' },
          accessibilityLabel: 'Add note',
          onPress: () => router.push(noteFormHref(boardId, 'REMINDER', r.id)),
        },
      ]
    : [];

  return (
    <>
      <Stack.Screen
        options={{
          headerRight:
            canManage && !archived
              ? () => (
                  <HeaderEdit
                    label="Edit reminder"
                    onPress={() => router.push(`/board/${boardId}/form/reminder?id=${r.id}`)}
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
            label="Reminder"
            aside={archived ? 'Archived' : null}
            title={r.title}
            done={done}
          />

          <FactGrid>
            {r.remindAt ? (
              <FactTile
                ink={ink}
                icon={{ sf: 'calendar', md: 'event' }}
                label="Date"
                value={shortDate(r.remindAt)}
                sub={done ? null : daysAway(r.remindAt)}
              />
            ) : null}
            {r.remindAt ? (
              <FactTile
                ink={ink}
                icon={{ sf: 'clock', md: 'schedule' }}
                label="Time"
                value={timeOfDay(r.remindAt)}
              />
            ) : null}
            <FactTile
              ink={ink}
              icon={{ sf: 'bell', md: 'notifications-none' }}
              label="State"
              value={archived ? 'Archived' : done ? 'Done' : overdue ? 'Due now' : r.remindAt ? 'Upcoming' : 'Standing note'}
              sub={r.remindAt ? null : 'No date set'}
              alert={overdue}
            />
          </FactGrid>

          <SectionCards>
            <ItemNotesSection
              boardId={boardId}
              kind="REMINDER"
              parentId={r.id}
              canEdit={canManage}
            />

            <ItemLinksSection boardId={boardId} kind="REMINDER" parentId={r.id} />
          </SectionCards>
        </ScrollView>
        <ActionCapsule ink={ink} actions={actions} />
      </View>
    </>
  );
}

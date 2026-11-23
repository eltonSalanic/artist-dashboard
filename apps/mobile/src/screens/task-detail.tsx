import { router, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, View, type TextInput as NativeTextInput } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  useCanChangeStatus,
  useChecklist,
  usePermissions,
  useTask,
} from '@artist/api-client';
import { daysFromToday } from '@artist/shared';
import { TextInput } from '@/components/text-input';
import { Badge } from '@/components/badge';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { Dot, Row } from '@/components/row';
import { Section, SectionCards } from '@/components/section';
import { TaskAttachments } from '@/features/attachments/task-attachments';
import { DetailLoading, DetailMissing, HeaderEdit } from '@/features/board/detail-poster';
import {
  ActionCapsule,
  CAPSULE_ROOM,
  DetailHeader,
  FactGrid,
  FactTile,
  useScrollAnchors,
  type CapsuleAction,
} from '@/features/board/detail-tiles';
import { daysAway, dueDay, shortDate } from '@/features/board/format';
import { useWidgetInk } from '@/features/board/spoke-header';
import { ItemLinksSection } from '@/features/item-links/item-links-section';
import { TaskReminderSection } from '@/features/tasks/task-reminder-section';
import { ItemNotesSection } from '@/features/item-notes/item-notes-section';
import { CommentsSection } from '@/features/comments/comments-section';
import {
  posterInput,
  posterRadius,
  spacing,
  useThemeColors,
  useTokens,
} from '@/theme';

const PRIORITY = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' } as const;

/**
 * One task. Status, the checklist, comments and attachments are writable
 * here by any member; the task's own fields (title, description, dates,
 * assignees) are an admin's, behind Edit.
 *
 * Reached from any task row, and addressable, so a mention notification can
 * open the task it is about rather than the board root. Wrapped by its route
 * in `BoardPermissions`, so every control answers for this task's band.
 *
 * A slim block in the To-Do widget's colour names it — a due task wears the
 * same colour on the calendar — then the facts as tiles (status, due,
 * priority, your reminder), the rest as cards, and Status / Comment / Attach in
 * the capsule at the bottom.
 */
export function TaskDetailScreen({
  boardId,
  taskId,
}: {
  boardId: string;
  taskId: string;
}) {
  const colors = useThemeColors();
  const task = useTask(boardId, taskId);
  const canChangeStatus = useCanChangeStatus();
  const { can } = usePermissions();
  const ink = useWidgetInk(boardId, 'TODOS');
  const { scroll, anchor, scrollTo } = useScrollAnchors<'comments' | 'files'>();
  const composer = useRef<NativeTextInput>(null);
  const attachments = useRef<{ add: () => void }>(null);

  if (task.isPending) return <DetailLoading />;

  if (task.isError || !task.data) {
    return (
      <DetailMissing
        what="Task"
        // Also what a notification for someone else's board looks like.
        reason="It may have been deleted, archived, or belong to another band."
      />
    );
  }

  const t = task.data;
  const openStatus = canChangeStatus(t.assignees)
    ? () => router.push(`/board/${boardId}/status/${t.id}`)
    : undefined;
  const due = t.dueDate ? dueDay(t.dueDate) : null;
  const overdue = due !== null && !t.status.isDone && daysFromToday(due) < 0;

  const actions: CapsuleAction[] = [
    ...(openStatus
      ? [
          {
            key: 'status',
            label: t.status.isDone ? 'Reopen' : 'Status',
            icon: t.status.isDone
              ? { sf: 'arrow.uturn.backward', md: 'undo' }
              : { sf: 'checkmark.circle', md: 'check-circle-outline' },
            accessibilityLabel: 'Change status',
            accessibilityHint: 'Opens the status list',
            onPress: openStatus,
          } satisfies CapsuleAction,
        ]
      : []),
    ...(can('task.comment')
      ? [
          {
            key: 'comment',
            label: 'Comment',
            icon: { sf: 'text.bubble', md: 'chat-bubble-outline' },
            accessibilityHint: 'Jumps to the comment box',
            onPress: () => {
              scrollTo('comments');
              // After the scroll has started, so the keyboard lifts the field
              // it is already heading to.
              setTimeout(() => composer.current?.focus(), 350);
            },
          } satisfies CapsuleAction,
        ]
      : []),
    ...(can('file.upload')
      ? [
          {
            key: 'attach',
            label: 'Attach',
            icon: { sf: 'paperclip', md: 'attach-file' },
            accessibilityLabel: 'Add attachment',
            onPress: () => {
              scrollTo('files');
              attachments.current?.add();
            },
          } satisfies CapsuleAction,
        ]
      : []),
  ];

  return (
    // The composer sits at the bottom of a long scroll, so the keyboard would
    // cover it. iOS's scroll view insets itself for the keyboard; Android is
    // edge-to-edge, where the window no longer resizes, so it gets padding.
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={process.env.EXPO_OS === 'android' ? 'padding' : undefined}
    >
      <Stack.Screen
        options={{
          headerRight: can('task.editFields')
            ? () => (
                <HeaderEdit
                  label="Edit task"
                  onPress={() => router.push(`/board/${boardId}/form/task?id=${t.id}`)}
                />
              )
            : undefined,
        }}
      />
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        // A tap on "Comment" or a mention chip must land while the keyboard is
        // up, not just dismiss it.
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: spacing.md,
          paddingBottom: spacing.md + (actions.length > 0 ? CAPSULE_ROOM : 0),
          gap: spacing.md,
        }}
      >
        <DetailHeader
          boardId={boardId}
          ink={ink}
          label={t.parentTaskId === null ? 'Task' : 'Subtask'}
          // Reached from the Archive; Edit → Unarchive brings it back.
          aside={t.archivedAt ? 'Archived' : null}
          title={t.title}
          done={t.status.isDone}
        />

        <FactGrid>
          <FactTile
            ink={ink}
            icon={{ sf: 'circle.dashed', md: 'donut-large' }}
            label="Status"
            value={t.status.name}
            lead={<Dot color={t.status.color} size={11} />}
            onPress={openStatus}
            accessibilityHint="Changes the status"
          />
          <FactTile
            ink={ink}
            icon={{ sf: 'calendar', md: 'event' }}
            label="Due"
            value={due ? shortDate(due) : 'No date'}
            empty={due === null}
            sub={due && !t.status.isDone ? (overdue ? `Overdue · ${daysAway(due)}` : daysAway(due)) : null}
            alert={overdue}
          />
          <FactTile
            ink={ink}
            icon={{ sf: 'flag', md: 'outlined-flag' }}
            label="Priority"
            value={PRIORITY[t.priority]}
          />
          <FactTile
            ink={ink}
            icon={{ sf: 'person.2', md: 'people-outline' }}
            label="Assigned"
            // A long list of names gets the whole row.
            wide={t.assignees.length > 2}
            value={
              t.assignees.length === 0
                ? 'No one'
                : t.assignees.length === 1
                  ? t.assignees[0].displayName
                  : `${t.assignees.length} people`
            }
            empty={t.assignees.length === 0}
            sub={
              t.assignees.length > 1
                ? t.assignees.map((person) => person.displayName).join(', ')
                : null
            }
          />
          {/* Personal, and spent once it rings: hidden on a finished or
              archived task, where the reminder job would skip it. */}
          {!t.status.isDone && !t.archivedAt && (
            <FactTile ink={ink} wide icon={{ sf: 'bell', md: 'notifications-none' }} label="Remind me at" value="">
              <TaskReminderSection boardId={boardId} taskId={t.id} bare />
            </FactTile>
          )}
        </FactGrid>

        <SectionCards>
          <ItemNotesSection
            boardId={boardId}
            kind="TASK"
            parentId={t.id}
            canEdit={can('task.editFields')}
          />

          <ItemLinksSection boardId={boardId} kind="TASK" parentId={t.id} />

          {(t.goal !== null || t.event !== null) && (
            <Section title="PART OF">
              <View>
                {t.goal && (
                  <Row
                    first
                    title={t.goal.title}
                    meta="goal"
                    onPress={() => router.push(`/board/${boardId}/goal/${t.goal!.id}`)}
                  />
                )}
                {t.event && (
                  <Row
                    first={t.goal === null}
                    title={t.event.title}
                    meta={t.event.type.toLowerCase()}
                    trailing={shortDate(t.event.startsAt)}
                    onPress={() => router.push(`/board/${boardId}/event/${t.event!.id}`)}
                  />
                )}
              </View>
            </Section>
          )}

          <ChecklistSection boardId={boardId} taskId={t.id} items={t.checklist} />

          {/* Web offers subtasks on root tasks only; so does this. */}
          {(t.subtasks.length > 0 || (t.parentTaskId === null && can('task.createSubtask'))) && (
            <Section
              title={t.subtasks.length > 0 ? `SUBTASKS · ${t.subtasks.length}` : 'SUBTASKS'}
              action={
                t.parentTaskId === null && can('task.createSubtask') ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add subtask"
                    hitSlop={10}
                    onPress={() =>
                      router.push(`/board/${boardId}/form/task?parentTaskId=${t.id}`)
                    }
                  >
                    <PosterText variant="chip" color={colors.primary}>
                      Add
                    </PosterText>
                  </Pressable>
                ) : undefined
              }
            >
              {t.subtasks.length === 0 ? (
                <PosterText variant="cardMeta" color={colors.mutedForeground}>
                  No subtasks yet.
                </PosterText>
              ) : (
                <View>
                  {t.subtasks.map((subtask, index) => (
                    <Row
                      key={subtask.id}
                      first={index === 0}
                      title={subtask.title}
                      meta={subtask.status.name}
                      dim={subtask.status.isDone}
                      lead={<Dot color={subtask.status.color} />}
                      trailing={subtask.dueDate ? shortDate(dueDay(subtask.dueDate)) : undefined}
                      onPress={() => router.push(`/board/${boardId}/task/${subtask.id}`)}
                    />
                  ))}
                </View>
              )}
            </Section>
          )}

          <View {...anchor('files')}>
            <TaskAttachments boardId={boardId} parent={{ taskId: t.id }} ref={attachments} />
          </View>

          <View {...anchor('comments')}>
            <CommentsSection boardId={boardId} taskId={t.id} composerRef={composer} />
          </View>
        </SectionCards>

        <PosterText
          variant="cardMeta"
          color={colors.mutedForeground}
          style={{ textAlign: 'center' }}
        >
          {`Created by ${t.createdBy.displayName}`}
        </PosterText>
      </ScrollView>
      <ActionCapsule ink={ink} actions={actions} />
    </KeyboardAvoidingView>
  );
}

/**
 * The checklist: tick, add and remove, as on web, where any member may do all
 * three (the API gates none of them). Always drawn, even empty — the add field
 * is how a checklist starts.
 *
 * Remove is a quiet × at the row's end rather than a swipe: web deletes on one
 * click with no confirmation, and a swipe would be the only one on these
 * screens.
 */
function ChecklistSection({
  boardId,
  taskId,
  items,
}: {
  boardId: string;
  taskId: string;
  items: { id: string; text: string; done: boolean }[];
}) {
  const tokens = useTokens();
  const checklist = useChecklist(boardId, taskId);
  const [draft, setDraft] = useState('');
  const done = items.filter((i) => i.done).length;

  // Return hands over the field's own text: `draft` can trail a fast typist
  // (or a paste) by a keystroke. Only that text is cleared once it saves, so
  // anything typed while it was saving stays in the field.
  const add = (typed: string = draft) => {
    const text = typed.trim();
    if (!text || checklist.add.isPending) return;
    checklist.add.mutate(text, {
      onSuccess: () => setDraft((current) => (current.trim() === text ? '' : current)),
    });
  };

  return (
    <Section title={items.length > 0 ? `CHECKLIST · ${done}/${items.length}` : 'CHECKLIST'}>
      {items.map((item, index) => {
        // While a tick is in flight, show where it is going. The mutation
        // stays pending until the refetch lands, so this never flickers
        // back to the old value in between.
        const pending =
          checklist.update.isPending && checklist.update.variables?.itemId === item.id;
        const removing =
          checklist.remove.isPending && checklist.remove.variables === item.id;
        const ticked = pending ? (checklist.update.variables?.dto.done ?? item.done) : item.done;
        return (
          <Row
            key={item.id}
            first={index === 0}
            title={item.text}
            dim={ticked || removing}
            onPress={
              pending || removing
                ? undefined
                : () => {
                    void Haptics.selectionAsync();
                    checklist.update.mutate({ itemId: item.id, dto: { done: !item.done } });
                  }
            }
            accessibilityActions={[{ name: 'delete', label: 'Remove item' }]}
            onAccessibilityAction={(name) => {
              if (name === 'delete') checklist.remove.mutate(item.id);
            }}
            lead={
              <Icon
                name={
                  ticked
                    ? { sf: 'checkmark.circle.fill', md: 'check-circle' }
                    : { sf: 'circle', md: 'radio-button-unchecked' }
                }
                size={17}
                color={ticked ? tokens.primary : undefined}
              />
            }
            trailing={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${item.text}`}
                hitSlop={10}
                disabled={removing}
                onPress={() => {
                  void Haptics.selectionAsync();
                  checklist.remove.mutate(item.id);
                }}
                style={({ pressed }) => ({ opacity: pressed ? 0.4 : 1, padding: spacing.xs })}
              >
                <Icon name={{ sf: 'xmark', md: 'close' }} size={14} color={tokens.mutedForeground} />
              </Pressable>
            }
          />
        );
      })}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          marginTop: items.length > 0 ? spacing.xs : 0,
        }}
      >
        <TextInput
          accessibilityLabel="New checklist item"
          placeholder="Add checklist item…"
          placeholderTextColor={tokens.mutedForeground}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={(event) => add(event.nativeEvent.text)}
          // Keep the keyboard up, so a list can be typed in one go.
          submitBehavior="submit"
          returnKeyType="done"
          // Never locked while saving: on iOS a field made uneditable loses
          // focus, which would drop the keyboard between items.
          style={[
            posterInput,
            {
              flex: 1,
              color: tokens.foreground,
              backgroundColor: tokens.muted,
              borderRadius: posterRadius.block,
              borderCurve: 'continuous',
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm + 3,
            },
          ]}
        />
        {draft.trim() !== '' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add checklist item"
            hitSlop={10}
            disabled={checklist.add.isPending}
            onPress={() => add()}
          >
            <PosterText variant="chip" color={tokens.primary}>
              {checklist.add.isPending ? 'Adding…' : 'Add'}
            </PosterText>
          </Pressable>
        )}
      </View>
    </Section>
  );
}


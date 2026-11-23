import { useMyTaskReminders, useSetTaskReminder } from '@artist/api-client';
import { MyReminderSection } from '@/features/reminders/my-reminder-section';

/**
 * "Remind me at" on a to-do. Hidden on a finished or archived task by its
 * screen: the reminder job skips those, so a time set there would never ring.
 */
export function TaskReminderSection({
  boardId,
  taskId,
  bare = false,
}: {
  boardId: string;
  taskId: string;
  /** Just the picker and its note, for a screen that gives it its own heading. */
  bare?: boolean;
}) {
  const mine = useMyTaskReminders(boardId);
  const setReminder = useSetTaskReminder(boardId);
  return (
    <MyReminderSection
      saved={mine.data?.get(taskId) ?? null}
      onSave={(remindAt) => setReminder.mutate({ taskId, remindAt })}
      bare={bare}
    />
  );
}

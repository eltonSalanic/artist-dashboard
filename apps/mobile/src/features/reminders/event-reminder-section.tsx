import { useMyEventReminders, useSetEventReminder } from '@artist/api-client';
import { MyReminderSection } from './my-reminder-section';

/**
 * "Remind me at" on a show, rehearsal or meeting. Hidden on an archived event
 * by its screen: the reminder job skips those.
 */
export function EventReminderSection({
  boardId,
  eventId,
  bare = false,
}: {
  boardId: string;
  eventId: string;
  /** Just the picker and its note, for a screen that gives it its own heading. */
  bare?: boolean;
}) {
  const mine = useMyEventReminders(boardId);
  const setReminder = useSetEventReminder(boardId);
  return (
    <MyReminderSection
      saved={mine.data?.get(eventId) ?? null}
      onSave={(remindAt) => setReminder.mutate({ eventId, remindAt })}
      bare={bare}
    />
  );
}

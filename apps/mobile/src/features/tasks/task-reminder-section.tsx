import { useEffect, useRef, useState } from 'react';
import { useMyTaskReminders, useSetTaskReminder } from '@artist/api-client';
import { DateField } from '@/components/date-field';
import { PosterText } from '@/components/poster-text';
import { Section } from '@/components/section';
import { useTokens } from '@/theme';

/** iOS's compact picker reports every spin of the wheel; save once it settles. */
const SAVE_AFTER_MS = 600;

/**
 * "Remind me at" on a to-do. Personal: only the person who sets it gets the
 * notification, so every member can set one, including on a task they can't
 * edit. Once the time passes the reminder is spent and the row reads empty
 * again.
 *
 * Hidden on a finished or archived task: the reminder job skips those, so a
 * time set there would never ring.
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
  const tokens = useTokens();
  const mine = useMyTaskReminders(boardId);
  const setReminder = useSetTaskReminder(boardId);
  const saved = mine.data?.get(taskId) ?? null;

  // Local so the picker answers instantly; the server catches up after a beat.
  const [value, setValue] = useState<Date | null>(saved ? new Date(saved) : null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The first load (and a reminder that has just fired) lands after mount.
  useEffect(() => {
    if (timer.current === null) setValue(saved ? new Date(saved) : null);
  }, [saved]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onChange = (next: Date | null) => {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    if (next !== null && next.getTime() <= Date.now()) {
      timer.current = null;
      setError('Pick a time that hasn’t passed yet.');
      return;
    }
    setError(null);
    timer.current = setTimeout(() => {
      timer.current = null;
      setReminder.mutate({ taskId, remindAt: next ? next.toISOString() : null });
    }, SAVE_AFTER_MS);
  };

  const body = (
    <>
      <DateField
        // Short, so the date and time pills fit beside it on one line.
        label="When"
        mode="datetime"
        value={value}
        onChange={onChange}
        error={error}
      />
      <PosterText variant="cardMeta" color={tokens.mutedForeground}>
        Only you get this reminder. The rest of the band won’t see it.
      </PosterText>
    </>
  );

  return bare ? body : <Section title="REMIND ME AT">{body}</Section>;
}

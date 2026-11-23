import { useEffect, useRef, useState } from 'react';
import { DateField } from '@/components/date-field';
import { PosterText } from '@/components/poster-text';
import { Section } from '@/components/section';
import { useTokens } from '@/theme';

/** iOS's compact picker reports every spin of the wheel; save once it settles. */
const SAVE_AFTER_MS = 600;

/** Said under the field, so nobody wonders who else gets pinged. */
export const MY_REMINDER_HINT = 'Only you get this reminder. The rest of the band won’t see it.';

export const PAST_REMINDER_ERROR = 'Pick a time that hasn’t passed yet.';

/**
 * "Remind me at" on a detail screen: a personal alarm, so every member can
 * set one, including on something they can't edit. Saves itself a beat after
 * the picker settles. Once the time passes the reminder is spent and the row
 * reads empty again.
 */
export function MyReminderSection({
  saved,
  onSave,
  bare = false,
}: {
  /** The caller's upcoming reminder, as an ISO instant, or null. */
  saved: string | null;
  onSave: (remindAt: string | null) => void;
  /** Just the picker and its note, for a screen that gives it its own heading. */
  bare?: boolean;
}) {
  const tokens = useTokens();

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
      setError(PAST_REMINDER_ERROR);
      return;
    }
    setError(null);
    timer.current = setTimeout(() => {
      timer.current = null;
      onSave(next ? next.toISOString() : null);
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
        {MY_REMINDER_HINT}
      </PosterText>
    </>
  );

  return bare ? body : <Section title="REMIND ME AT">{body}</Section>;
}

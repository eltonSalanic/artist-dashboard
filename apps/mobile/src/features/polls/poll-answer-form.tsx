import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useAnswerPoll, useMe, usePoll } from '@artist/api-client';
import {
  formatPollDay,
  pollQuestion,
  pollTitle,
  pollWeekday,
  type DayAnswer,
  type PollDto,
} from '@artist/shared';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { FactGrid, FactTile } from '@/features/board/detail-tiles';
import { useWidgetInk } from '@/features/board/spoke-header';
import { FormGate } from '@/features/forms/form-gate';
import { FormScreen } from '@/features/forms/form-screen';
import { useRequiredFields } from '@/features/forms/required-fields';
import { posterRadius, spacing, useTokens } from '@/theme';
import { TimeSelect } from './time-select';

type Draft = { start: number | null; end: number | null };

/**
 * Entering your availability on a Find poll: the days it asks about as a
 * calendar, every day "not available" until tapped. With Find Time on, each
 * free day takes one or more time slots, and one day's slots can be copied to
 * every other free day.
 */
export function PollAnswerForm({ boardId, pollId }: { boardId: string; pollId: string }) {
  const poll = usePoll(boardId, pollId);
  const me = useMe(true);
  const myId = me.data?.user.id;
  const mine = poll.data?.invitees.find((i) => i.userId === myId);
  return (
    <FormGate
      allowed={!!mine && !poll.data?.closedAt}
      pending={poll.isPending || me.isPending}
      missing={!poll.data}
      what="poll"
    >
      {poll.data && mine ? <AnswerFields boardId={boardId} poll={poll.data} saved={mine.days} /> : null}
    </FormGate>
  );
}

function AnswerFields({
  boardId,
  poll,
  saved,
}: {
  boardId: string;
  poll: PollDto;
  saved: DayAnswer[] | null;
}) {
  const answer = useAnswerPoll(boardId);
  const tokens = useTokens();
  const ink = useWidgetInk(boardId, 'AVAILABILITY');
  const initial = Object.fromEntries(
    (saved ?? []).map((d) => [d.day, d.slots.map((s) => ({ start: s.start, end: s.end }))]),
  ) as Record<string, Draft[]>;
  const [free, setFree] = useState<Record<string, Draft[]>>(initial);
  const freeDays = poll.days.filter((d) => free[d] !== undefined);

  const toggle = (day: string) => {
    void Haptics.selectionAsync();
    setFree((prev) => {
      const next = { ...prev };
      if (next[day]) delete next[day];
      else next[day] = poll.findTime ? [{ start: null, end: null }] : [];
      return next;
    });
  };
  const setSlots = (day: string, slots: Draft[]) => setFree((prev) => ({ ...prev, [day]: slots }));
  const copyToAll = (day: string) => {
    const slots = free[day] ?? [];
    setFree((prev) =>
      Object.fromEntries(Object.keys(prev).map((d) => [d, slots.map((s) => ({ ...s }))])),
    );
  };

  // A time started but not finished (or ending before it starts) is flagged
  // straight away. A day with no time filled in yet is only flagged once Save
  // is tapped: tapping a day adds an empty time, and that isn't a mistake yet.
  const halfFilled = poll.findTime
    ? freeDays.find((d) =>
        free[d].some(
          (s) =>
            (s.start === null) !== (s.end === null) ||
            (s.start !== null && s.end !== null && s.end <= s.start),
        ),
      )
    : undefined;
  const empty = poll.findTime
    ? freeDays.find(
        (d) => free[d].length === 0 || free[d].some((s) => s.start === null && s.end === null),
      )
    : undefined;
  const slotsRow = useRef<View>(null);
  const required = useRequiredFields([
    {
      name: 'slots',
      ref: slotsRow,
      missing: empty !== undefined,
      message: empty ? unfinished(empty) : '',
    },
  ]);
  const incomplete = halfFilled ?? (required.error('slots') ? empty : undefined);
  const dirty = JSON.stringify(free) !== JSON.stringify(initial);

  const save = () =>
    answer.mutateAsync({
      pollId: poll.id,
      dto: {
        days: freeDays.map((day) => ({
          day,
          slots: poll.findTime
            ? free[day].map((s) => ({ start: s.start as number, end: s.end as number }))
            : [],
        })),
      },
    });

  return (
    <FormScreen
      title="Your Availability"
      dirty={dirty}
      // A first answer can be "none of these days"; after that, only changes.
      canSave={halfFilled === undefined && (dirty || saved === null)}
      saving={answer.isPending}
      onSave={save}
      required={required}
    >
      <View style={{ gap: spacing.xs }}>
        <PosterText variant="title" color={tokens.foreground}>
          {pollTitle(poll)}
        </PosterText>
        <PosterText variant="body" color={tokens.mutedForeground}>
          {pollQuestion(poll)}
        </PosterText>
        {poll.description ? (
          <PosterText
            variant="paragraph"
            color={tokens.foreground}
            style={{ marginTop: spacing.sm }}
          >
            {poll.description}
          </PosterText>
        ) : null}
      </View>

      <Calendar days={poll.days} free={freeDays} onToggle={toggle} />

      {freeDays.length === 0 ? (
        <PosterText variant="cardMeta" color={tokens.mutedForeground}>
          Tap the days you’re free. Days you leave alone count as not available.
        </PosterText>
      ) : null}

      {poll.findTime && freeDays.length > 0 ? (
        <View ref={slotsRow}>
          <FactGrid>
            {freeDays.map((day) => (
              <FactTile
                key={day}
                ink={ink}
                wide
                label={formatPollDay(day, { weekday: true })}
                value=""
                invalid={incomplete === day}
              >
                <SlotEditor
                  slots={free[day]}
                  onChange={(slots) => setSlots(day, slots)}
                  onCopy={freeDays.length > 1 ? () => copyToAll(day) : undefined}
                />
              </FactTile>
            ))}
          </FactGrid>
        </View>
      ) : null}
      {incomplete ? (
        <PosterText variant="cardMeta" color={tokens.destructive}>
          {unfinished(incomplete)}
        </PosterText>
      ) : null}
    </FormScreen>
  );
}

const unfinished = (day: string) =>
  `Add a start and end to every time on ${formatPollDay(day)}, or untap the day.`;

function SlotEditor({
  slots,
  onChange,
  onCopy,
}: {
  slots: Draft[];
  onChange: (slots: Draft[]) => void;
  onCopy?: () => void;
}) {
  const tokens = useTokens();
  const update = (index: number, patch: Partial<Draft>) =>
    onChange(slots.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  return (
    <View style={{ gap: spacing.sm }}>
      {slots.map((slot, index) => (
        <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <TimeSelect
              label="From"
              placeholder="From"
              value={slot.start}
              onChange={(start) =>
                update(index, {
                  start,
                  ...(slot.end !== null && start !== null && slot.end <= start ? { end: null } : {}),
                })
              }
            />
          </View>
          <PosterText variant="body" color={tokens.mutedForeground}>
            to
          </PosterText>
          <View style={{ flex: 1 }}>
            <TimeSelect
              label="To"
              placeholder="To"
              value={slot.end}
              withEnd
              min={slot.start ?? undefined}
              onChange={(end) => update(index, { end })}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove this time"
            hitSlop={10}
            disabled={slots.length === 1}
            onPress={() => onChange(slots.filter((_, i) => i !== index))}
            style={{ opacity: slots.length === 1 ? 0.3 : 1 }}
          >
            <Icon name={{ sf: 'minus.circle.fill', md: 'remove-circle' }} size={22} color={tokens.mutedForeground} />
          </Pressable>
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button
          title="Add a time"
          size="sm"
          variant="secondary"
          onPress={() => onChange([...slots, { start: null, end: null }])}
        />
        {onCopy ? (
          <Button title="Copy to all free days" size="sm" variant="ghost" onPress={onCopy} />
        ) : null}
      </View>
    </View>
  );
}

const WEEK_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * The poll's days on a calendar. Days between them the poll doesn't ask
 * about stay blank, so the weeks still line up.
 */
function Calendar({
  days,
  free,
  onToggle,
}: {
  days: string[];
  free: string[];
  onToggle: (day: string) => void;
}) {
  const tokens = useTokens();
  const asked = new Set(days);
  const first = days[0];
  const last = days[days.length - 1];
  const all: string[] = [];
  for (let d = new Date(`${first}T00:00:00Z`); d.toISOString().slice(0, 10) <= last; d.setUTCDate(d.getUTCDate() + 1)) {
    all.push(d.toISOString().slice(0, 10));
  }
  const cells: (string | null)[] = [...Array.from({ length: pollWeekday(first) }, () => null), ...all];
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: 'row' }}>
        {WEEK_LETTERS.map((letter, i) => (
          <PosterText key={i} variant="label" color={tokens.mutedForeground} style={{ flex: 1, textAlign: 'center' }}>
            {letter}
          </PosterText>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((day, i) => {
          const cell = { width: `${100 / 7}%` as const, aspectRatio: 1, padding: 3 };
          if (day === null || !asked.has(day)) {
            return (
              <View key={day ?? `blank-${i}`} style={cell}>
                {day ? (
                  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                    <PosterText variant="meta" color={tokens.mutedForeground} style={{ opacity: 0.4 }}>
                      {String(Number(day.slice(8)))}
                    </PosterText>
                  </View>
                ) : null}
              </View>
            );
          }
          const on = free.includes(day);
          return (
            <View key={day} style={cell}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${formatPollDay(day, { weekday: true })}: ${on ? 'available' : 'not available'}`}
                onPress={() => onToggle(day)}
                style={({ pressed }) => ({
                  flex: 1,
                  borderRadius: posterRadius.block,
                  borderCurve: 'continuous',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: on ? tokens.primary : tokens.muted,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <PosterText variant="body" color={on ? tokens.primaryForeground : tokens.foreground}>
                  {String(Number(day.slice(8)))}
                </PosterText>
              </Pressable>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md, justifyContent: 'center' }}>
        <Legend color={tokens.primary} label="Available" />
        <Legend color={tokens.muted} label="Not available" />
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const tokens = useTokens();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
      <PosterText variant="meta" color={tokens.mutedForeground}>
        {label}
      </PosterText>
    </View>
  );
}

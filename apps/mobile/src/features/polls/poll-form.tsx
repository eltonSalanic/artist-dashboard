import { useRef, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  EventTypes,
  POLL_MAX_SPAN_DAYS,
  daySpan,
  formatPollDay,
  pollTitle,
  pollWeekday,
  type EventType,
  type PollKind,
} from '@artist/shared';
import {
  useBoard,
  useCreatePoll,
  useEventPeople,
  useMe,
  usePermissions,
} from '@artist/api-client';
import { ChoiceChips } from '@/components/choice-chips';
import { DateField } from '@/components/date-field';
import { InfoButton } from '@/components/info-button';
import { PosterText } from '@/components/poster-text';
import { TextInput } from '@/components/text-input';
import { FactGrid, FactTile } from '@/features/board/detail-tiles';
import { useWidgetInk } from '@/features/board/spoke-header';
import { FormGate } from '@/features/forms/form-gate';
import { FormPoster } from '@/features/forms/form-poster';
import { FormScreen, type LeaveForm } from '@/features/forms/form-screen';
import { ChoiceTile, DateTile, VenueTile } from '@/features/forms/form-tiles';
import { useRequiredFields } from '@/features/forms/required-fields';
import { posterInput, posterRadius, spacing, useThemeColors, useTokens } from '@/theme';
import { dayOf, pollDate } from './poll-time';
import { withPending } from './fill-in-list';
import { FillInNames } from './fill-in-names';
import { TimeSelect } from './time-select';

const TYPE_LABEL: Record<EventType, string> = {
  REHEARSAL: 'Rehearsal',
  MEETING: 'Meeting',
  SHOW: 'Show',
};

const KIND_LABEL: Record<PollKind, string> = {
  CONFIRM: 'Confirm Availability',
  FIND: 'Find Availability',
};

/** One line at the top of the form saying what the poll does. */
const KIND_ABOUT: Record<PollKind, string> = {
  CONFIRM: 'Ask the band if they’re free for a set day and time.',
  FIND: 'Pick a range of days and let the band mark when they’re free.',
};

/**
 * Starting an availability poll. Confirm asks about one day (and maybe a
 * time); Find asks about a span of days, with the days the band can't do
 * untapped, and with Find Time on, asks for times as well.
 */
export function PollForm({
  boardId,
  kind,
  seed = {},
}: {
  boardId: string;
  kind: PollKind;
  seed?: PollSeed;
}) {
  const { can } = usePermissions();
  // Started from an event: the fill-ins already on it are asked too.
  const people = useEventPeople(boardId, seed.forEventId ?? null);
  const fillIns = people.data?.people.filter((p) => p.fillIn).map((p) => p.name);
  return (
    <FormGate
      allowed={can('poll.manage')}
      pending={!!seed.forEventId && people.isPending}
      missing={false}
      what="poll"
    >
      <PollFields boardId={boardId} kind={kind} seed={{ ...seed, fillIns }} />
    </FormGate>
  );
}

/**
 * What a new poll starts filled in with. An event card's availability button
 * sends its next event (Confirm) or just its type (Find). The form is only
 * "changed", and asks before closing, once it differs from this.
 */
export interface PollSeed {
  eventType?: EventType;
  /** YYYY-MM-DD; Confirm only. */
  day?: string;
  start?: number | null;
  end?: number | null;
  title?: string;
  location?: string;
  address?: string;
  /** The event the poll asks about; its answers then show on the event. */
  forEventId?: string;
  fillIns?: string[];
}

function PollFields({
  boardId,
  kind,
  seed,
}: {
  boardId: string;
  kind: PollKind;
  seed: PollSeed;
}) {
  const create = useCreatePoll(boardId);
  const board = useBoard(boardId);
  const me = useMe(true);
  const tokens = useTokens();
  const colors = useThemeColors();
  const ink = useWidgetInk(boardId, 'AVAILABILITY');
  const myId = me.data?.user.id;
  const others = (board.data?.members ?? []).filter((m) => m.userId !== myId);

  const [title, setTitle] = useState(seed.title ?? '');
  const [eventType, setEventType] = useState<EventType>(seed.eventType ?? 'REHEARSAL');
  const [location, setLocation] = useState(seed.location ?? '');
  const [address, setAddress] = useState(seed.address ?? '');
  const [description, setDescription] = useState('');
  // Everyone but you, to start with: you're always on it.
  const [invitees, setInvitees] = useState<string[] | null>(null);
  const picked = invitees ?? others.map((m) => m.userId);

  // People outside the band: asked by a link the admin sends them.
  const [fillIns, setFillIns] = useState<string[]>(seed.fillIns ?? []);
  const [fillInDraft, setFillInDraft] = useState('');

  // Confirm
  const seededDay = kind === 'CONFIRM' && seed.day ? seed.day : null;
  const [day, setDay] = useState<Date | null>(() => (seededDay ? pollDate(seededDay) : null));
  const seededStart = seededDay ? (seed.start ?? null) : null;
  const seededEnd = seededStart === null ? null : (seed.end ?? null);
  const [start, setStart] = useState<number | null>(seededStart);
  const [end, setEnd] = useState<number | null>(seededEnd);

  // Find
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [findTime, setFindTime] = useState(false);

  const span = from && to ? daySpan(dayOf(from), dayOf(to)) : [];
  const days = span.filter((d) => !skipped.includes(d));
  const backwards = !!from && !!to && dayOf(to) < dayOf(from);
  const tooLong = span.length > POLL_MAX_SPAN_DAYS;

  const dayRow = useRef<View>(null);
  const fromRow = useRef<View>(null);
  const toRow = useRef<View>(null);
  const required = useRequiredFields(
    kind === 'CONFIRM'
      ? [{ name: 'day', ref: dayRow, missing: !day, message: 'Pick the day' }]
      : [
          { name: 'from', ref: fromRow, missing: !from, message: 'Pick the first day' },
          { name: 'to', ref: toRow, missing: !to, message: 'Pick the last day' },
        ],
  );

  const dirty =
    title !== (seed.title ?? '') ||
    location !== (seed.location ?? '') ||
    address !== (seed.address ?? '') ||
    description !== '' ||
    fillIns.length !== (seed.fillIns ?? []).length ||
    fillInDraft !== '' ||
    (day === null ? '' : dayOf(day)) !== (seededDay ?? '') ||
    start !== seededStart ||
    end !== seededEnd ||
    from !== null ||
    to !== null;
  const findProblem =
    kind === 'FIND' && from && to
      ? backwards
        ? 'The last day can’t be before the first.'
        : tooLong
          ? `Pick ${POLL_MAX_SPAN_DAYS} days or fewer.`
          : days.length === 0
            ? 'Leave at least one day on.'
            : null
      : null;

  const save = async (leave: LeaveForm) => {
    // A name typed but not added yet still counts.
    const names = withPending(fillIns, fillInDraft);
    const common = {
      eventType,
      title: title.trim() || undefined,
      description: description.trim() || undefined,
      location: location.trim() || undefined,
      address: address.trim() || undefined,
      inviteeIds: picked,
      fillIns: names.length > 0 ? names : undefined,
      forEventId: seed.forEventId,
    };
    const poll =
      kind === 'CONFIRM'
        ? await create.mutateAsync({
            kind: 'CONFIRM',
            ...common,
            day: dayOf(day!),
            startMinute: start,
            endMinute: start === null ? null : end,
          })
        : await create.mutateAsync({ kind: 'FIND', ...common, days, findTime });
    leave(() => router.replace(`/board/${boardId}/poll/${poll.id}`));
  };

  const label = KIND_LABEL[kind];
  const inputStyle = [
    posterInput,
    {
      color: tokens.foreground,
      backgroundColor: tokens.muted,
      borderRadius: posterRadius.block,
      borderCurve: 'continuous' as const,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 3,
    },
  ];

  return (
    <FormScreen
      title={label}
      dirty={dirty}
      canSave={findProblem === null}
      saving={create.isPending}
      onSave={save}
      postered
      required={required}
    >
      <PosterText variant="cardMeta" color={tokens.mutedForeground}>
        {KIND_ABOUT[kind]}
      </PosterText>
      <FormPoster
        boardId={boardId}
        ink={ink}
        label={label}
        fieldLabel="Title"
        placeholder={pollTitle({ title: null, eventType })}
        value={title}
        onChangeText={setTitle}
        maxLength={200}
      />
      <FactGrid>
        <ChoiceTile
          ink={ink}
          label="For a"
          wide={kind === 'FIND'}
          choices={EventTypes.map((t) => ({ value: t, label: TYPE_LABEL[t] }))}
          value={eventType}
          onChange={setEventType}
        />
        {kind === 'CONFIRM' ? (
          <DateTile
            ink={ink}
            label="Day"
            value={day}
            onChange={setDay}
            clearable={false}
            required
            ref={dayRow}
            error={required.error('day')}
          />
        ) : null}
        {kind === 'CONFIRM' ? (
          <FactTile ink={ink} wide label="Time" value="">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <TimeSelect
                  label="Starts"
                  placeholder="Any time"
                  value={start}
                  clearable
                  onChange={(next) => {
                    setStart(next);
                    if (next === null || (end !== null && end <= next)) setEnd(null);
                  }}
                />
              </View>
              <PosterText variant="body" color={tokens.mutedForeground}>
                to
              </PosterText>
              <View style={{ flex: 1, opacity: start === null ? 0.4 : 1 }} pointerEvents={start === null ? 'none' : 'auto'}>
                <TimeSelect
                  label="Ends"
                  placeholder="End"
                  value={end}
                  clearable
                  withEnd
                  min={start ?? undefined}
                  onChange={setEnd}
                />
              </View>
            </View>
          </FactTile>
        ) : null}
      </FactGrid>

      {kind === 'FIND' ? (
        <FactGrid>
          <FactTile
            ink={ink}
            wide
            label="Possible dates"
            value=""
            required
            invalid={!!(required.error('from') || required.error('to') || findProblem)}
            corner={<InfoButton topic="possibleDates" />}
          >
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <PosterText variant="cardMeta" color={tokens.mutedForeground}>
                  From
                </PosterText>
                <DateField
                  bare
                  label="From"
                  value={from}
                  onChange={(next) => {
                    setFrom(next);
                    setSkipped([]);
                  }}
                  clearable={false}
                  required
                  ref={fromRow}
                  error={required.error('from')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PosterText variant="cardMeta" color={tokens.mutedForeground}>
                  To
                </PosterText>
                <DateField
                  bare
                  label="To"
                  value={to}
                  onChange={(next) => {
                    setTo(next);
                    setSkipped([]);
                  }}
                  clearable={false}
                  required
                  ref={toRow}
                  error={required.error('to')}
                />
              </View>
            </View>
            {findProblem ? (
              <PosterText variant="meta" color={tokens.destructive}>
                {findProblem}
              </PosterText>
            ) : null}
            {span.length > 0 && !backwards && !tooLong ? (
              <DayToggles
                days={span}
                off={skipped}
                onToggle={(d) =>
                  setSkipped((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]))
                }
              />
            ) : null}
          </FactTile>
        </FactGrid>
      ) : null}

      {kind === 'FIND' ? (
        <FactGrid>
          <FactTile ink={ink} wide label="Find Time" value="" corner={<InfoButton topic="availability" />}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <PosterText variant="cardMeta" color={tokens.mutedForeground} style={{ flex: 1 }}>
                {findTime
                  ? 'Members add the times they’re free on each day, and Band Wall finds a time that works for everyone.'
                  : 'Members only mark the days they’re free.'}
              </PosterText>
              <Switch
                accessibilityLabel="Find Time"
                value={findTime}
                onValueChange={setFindTime}
                trackColor={{ true: colors.primary }}
                thumbColor={findTime ? colors.primaryForeground : undefined}
              />
            </View>
          </FactTile>
        </FactGrid>
      ) : null}

      <FactGrid>
        <VenueTile
          ink={ink}
          wide
          name={location}
          onChangeName={setLocation}
          address={address}
          onChangeAddress={setAddress}
        />
        <FactTile ink={ink} wide label="Description" value="">
          <TextInput
            accessibilityLabel="Description"
            placeholder="What it’s for, what to bring…"
            placeholderTextColor={tokens.mutedForeground}
            value={description}
            onChangeText={setDescription}
            maxLength={10_000}
            multiline
            style={[inputStyle, { minHeight: 80, textAlignVertical: 'top' }]}
          />
        </FactTile>
      </FactGrid>

      {others.length > 0 && (
        <ChoiceChips
          label="Members to notify"
          hint="You must answer too. Only the people selected will be invited to answer."
          multiple
          choices={others.map((m) => ({ value: m.userId, label: m.displayName }))}
          value={picked}
          onChange={setInvitees}
        />
      )}
      <FillInNames
        names={fillIns}
        onChange={setFillIns}
        draft={fillInDraft}
        onChangeDraft={setFillInDraft}
      />
    </FormScreen>
  );
}

const WEEK_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Every day in the span as a small calendar, all on to start with; tap one
 * the band can't do (a Sunday, a holiday) to leave it out.
 */
function DayToggles({
  days,
  off,
  onToggle,
}: {
  days: string[];
  off: string[];
  onToggle: (day: string) => void;
}) {
  const tokens = useTokens();
  // Blank cells before the first day so each column is a weekday.
  const lead = pollWeekday(days[0]);
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...days];
  const on = days.length - off.length;
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <PosterText variant="caption" color={tokens.foreground}>
        Days to ask about
      </PosterText>
      <PosterText variant="cardMeta" color={tokens.mutedForeground}>
        {`${on} of ${days.length} days. Tap a day the band can’t do to leave it out.`}
      </PosterText>
      <View style={{ flexDirection: 'row' }}>
        {WEEK_LETTERS.map((letter, i) => (
          <PosterText
            key={i}
            variant="label"
            color={tokens.mutedForeground}
            style={{ flex: 1, textAlign: 'center' }}
          >
            {letter}
          </PosterText>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((day, i) =>
          day === null ? (
            <View key={`blank-${i}`} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />
          ) : (
            <View key={day} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 3 }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !off.includes(day) }}
                accessibilityLabel={formatPollDay(day, { weekday: true })}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onToggle(day);
                }}
                style={({ pressed }) => ({
                  flex: 1,
                  borderRadius: posterRadius.block,
                  borderCurve: 'continuous',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: off.includes(day) ? tokens.muted : tokens.primary,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <PosterText
                  variant="body"
                  color={off.includes(day) ? tokens.mutedForeground : tokens.primaryForeground}
                  style={off.includes(day) ? { textDecorationLine: 'line-through' } : undefined}
                >
                  {String(Number(day.slice(8)))}
                </PosterText>
              </Pressable>
            </View>
          ),
        )}
      </View>
    </View>
  );
}

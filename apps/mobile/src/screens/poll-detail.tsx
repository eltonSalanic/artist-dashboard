import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  notify,
  useAnswerPoll,
  useBoard,
  useClosePoll,
  useDeletePoll,
  useFillInLink,
  useMe,
  useNudgePoll,
  usePermissions,
  usePoll,
  useRemoveFillIn,
} from '@artist/api-client';
import {
  NUDGE_WAIT_MINUTES,
  POLL_MAX_FILL_INS,
  formatMinute,
  formatPollDay,
  inviteeLabel,
  pollTitle,
  type MeetOption,
  type PollDto,
  type PollInviteeDto,
} from '@artist/shared';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { Row } from '@/components/row';
import { Section, SectionCards } from '@/components/section';
import { DetailLoading, DetailMissing } from '@/features/board/detail-poster';
import {
  ActionCapsule,
  CAPSULE_ROOM,
  DetailHeader,
  FactGrid,
  FactTile,
  type CapsuleAction,
} from '@/features/board/detail-tiles';
import { pollDays } from '@/features/board/spokes/availability';
import { useWidgetInk } from '@/features/board/spoke-header';
import { HeatMap } from '@/features/polls/heat-map';
import { MeetTimes } from '@/features/polls/meet-times';
import { shareFillInLink } from '@/features/polls/share-fill-in-link';
import { spacing, useScheme, useThemeColors, useTokens } from '@/theme';
import { MONEY_COLORS } from '@/theme/money-colors';

const TYPE_LABEL = { SHOW: 'Show', REHEARSAL: 'Rehearsal', MEETING: 'Meeting' } as const;

/** The event form, filled in from the poll and a day (and maybe a time). */
export function createEventHref(
  boardId: string,
  poll: PollDto,
  day: string,
  start: number | null,
  end: number | null,
): string {
  const params = new URLSearchParams({ type: poll.eventType, pollId: poll.id, day });
  if (start !== null) params.set('start', String(start));
  if (end !== null) params.set('end', String(end));
  return `/board/${boardId}/form/event?${params.toString()}`;
}

/**
 * One availability poll: what it asks, your answer, who has answered, and
 * for a Find poll, the times that work and everyone's availability as a heat
 * map. Admins nudge, close, and turn it into an event from here.
 */
export function PollDetailScreen({
  boardId,
  pollId,
  openAnswer = false,
}: {
  boardId: string;
  pollId: string;
  /** From a push or inbox row that asks you: go on to the answer sheet. */
  openAnswer?: boolean;
}) {
  const colors = useThemeColors();
  const tokens = useTokens();
  const poll = usePoll(boardId, pollId);
  const me = useMe(true);
  const { can } = usePermissions();
  const answer = useAnswerPoll(boardId);
  const nudge = useNudgePoll(boardId);
  const close = useClosePoll(boardId);
  const remove = useDeletePoll(boardId);
  const board = useBoard(boardId);
  const link = useFillInLink(boardId);
  const removeFillIn = useRemoveFillIn(boardId);
  const ink = useWidgetInk(boardId, 'AVAILABILITY');
  // Read once when the screen opens: whether the last nudge was under an hour
  // ago. The server refuses an early one anyway.
  const [openedAt] = useState(() => Date.now());

  // A Find poll is answered on its own sheet, so a push or inbox row asking
  // you lands there, with this screen under it for Back. Once only.
  const answerOpened = useRef(false);
  const myId = me.data?.user.id;
  const askMe =
    openAnswer &&
    poll.data?.kind === 'FIND' &&
    poll.data.closedAt === null &&
    poll.data.invitees.some((i) => i.userId === myId);
  useEffect(() => {
    if (!askMe || answerOpened.current) return;
    answerOpened.current = true;
    router.push(`/board/${boardId}/form/poll-answer?id=${pollId}`);
  }, [askMe, boardId, pollId]);

  if (poll.isPending) return <DetailLoading />;
  if (poll.isError || !poll.data) {
    return <DetailMissing what="Poll" reason="It may have been deleted, or belong to another band." />;
  }

  const p = poll.data;
  const mine = p.invitees.find((i) => i.userId === myId);
  const open = p.closedAt === null;
  const manage = can('poll.manage');
  const waiting = p.invitees.filter((i) => i.answeredAt === null);
  const answeredCount = p.invitees.length - waiting.length;
  const nudgedRecently =
    p.nudgedAt !== null && openedAt - new Date(p.nudgedAt).getTime() < NUDGE_WAIT_MINUTES * 60_000;

  const makeEvent = (option?: MeetOption) => {
    const day = option?.day ?? p.days[0];
    const start = option ? option.start : p.startMinute;
    const end = option ? option.end : p.endMinute;
    router.push(createEventHref(boardId, p, day, start, end));
  };

  const doNudge = () =>
    nudge.mutate(p.id, {
      onSuccess: ({ nudged }) =>
        notify.success(nudged === 1 ? 'Nudged 1 person.' : `Nudged ${nudged} people.`),
    });

  // From the admin's own phone, so the fill-in sees a number they know.
  const sendLink = (invitee: PollInviteeDto) =>
    link.mutate(
      { pollId: p.id, inviteeId: invitee.userId },
      {
        onSuccess: (fresh) => {
          shareFillInLink(fresh, p, board.data?.name ?? 'the band').catch(() =>
            notify.error('The share sheet didn’t open. Try again.'),
          );
        },
      },
    );

  const fillInOptions = (invitee: PollInviteeDto) =>
    Alert.alert(invitee.displayName, 'A fill-in. They answer from a private link, without the app.', [
      ...(open ? [{ text: 'Send link', onPress: () => sendLink(invitee) }] : []),
      {
        text: 'Remove from poll',
        style: 'destructive' as const,
        onPress: () => removeFillIn.mutate({ pollId: p.id, inviteeId: invitee.userId }),
      },
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  const canAddFillIn =
    manage && open && p.invitees.filter((i) => i.fillIn).length < POLL_MAX_FILL_INS;

  const confirmDelete = () =>
    Alert.alert('Delete this poll?', 'Everyone’s answers go with it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => remove.mutate(p.id, { onSuccess: () => router.back() }),
      },
    ]);

  const actions: CapsuleAction[] = manage
    ? [
        // A poll started from an event already has its event: booking it again
        // would make a second copy.
        ...(p.eventId === null &&
        p.forEventId === null &&
        (p.kind === 'CONFIRM' || !open || answeredCount > 0)
          ? [
              {
                key: 'event',
                label: 'Create event',
                icon: { sf: 'calendar.badge.plus', md: 'event' },
                accessibilityLabel: `Create a ${TYPE_LABEL[p.eventType].toLowerCase()} for this`,
                onPress: () => makeEvent(),
              } satisfies CapsuleAction,
            ]
          : []),
        ...(open && waiting.some((i) => i.userId !== myId && !i.fillIn)
          ? [
              {
                key: 'nudge',
                label: 'Nudge',
                icon: { sf: 'bell.badge', md: 'notifications-active' },
                disabled: nudgedRecently || nudge.isPending,
                accessibilityHint: nudgedRecently
                  ? 'You can nudge again an hour after the last one'
                  : 'Pings every bandmate who hasn’t answered',
                onPress: doNudge,
              } satisfies CapsuleAction,
            ]
          : []),
        {
          key: 'close',
          label: open ? 'Close' : 'Reopen',
          icon: open ? { sf: 'lock', md: 'lock' } : { sf: 'lock.open', md: 'lock-open' },
          disabled: close.isPending,
          onPress: () => close.mutate({ pollId: p.id, reopen: !open }),
        },
      ]
    : [];

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: manage
            ? () => (
                <Button title="Delete" variant="destructive" size="sm" onPress={confirmDelete} />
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
            label={p.kind === 'CONFIRM' ? 'Confirm availability' : 'Find availability'}
            aside={open ? null : 'Closed'}
            title={pollTitle(p)}
          />

          <FactGrid>
            <FactTile ink={ink} label={p.kind === 'CONFIRM' ? 'Day' : 'Days'} value={pollDays(p)}
              sub={p.kind === 'FIND' ? `${p.days.length} ${p.days.length === 1 ? 'day' : 'days'}${p.findTime ? ' · with times' : ''}` : formatPollDay(p.days[0], { weekday: true }).split(',')[0]}
            />
            {p.kind === 'CONFIRM' ? (
              <FactTile
                ink={ink}
                label="Time"
                value={p.startMinute === null ? 'Any time' : formatMinute(p.startMinute)}
                empty={p.startMinute === null}
                sub={p.endMinute !== null ? `until ${formatMinute(p.endMinute)}` : null}
              />
            ) : null}
            <FactTile ink={ink} label="For a" value={TYPE_LABEL[p.eventType]} />
            <FactTile
              ink={ink}
              label="Answered"
              value={`${answeredCount}/${p.invitees.length}`}
              sub={waiting.length === 0 ? 'Everyone' : `${waiting.length} waiting`}
            />
            {p.location || p.address ? (
              <FactTile
                ink={ink}
                wide
                label="Location"
                value={p.location ?? p.address ?? ''}
                sub={p.location && p.address ? p.address : null}
              />
            ) : null}
            {p.forEventId && !p.eventId ? (
              <FactTile
                ink={ink}
                wide
                label="Event"
                value={`For a ${TYPE_LABEL[p.eventType].toLowerCase()}`}
                sub="Answers show on the event"
                onPress={() => router.push(`/board/${boardId}/event/${p.forEventId}`)}
                accessibilityHint="Opens the event this poll asks about"
              />
            ) : null}
            {p.eventId ? (
              <FactTile
                ink={ink}
                wide
                label="Event"
                value={`${TYPE_LABEL[p.eventType]} created`}
                onPress={() => router.push(`/board/${boardId}/event/${p.eventId}`)}
                accessibilityHint="Opens the event made from this poll"
              />
            ) : null}
          </FactGrid>

          {p.description ? (
            <PosterText variant="paragraph" color={tokens.foreground}>
              {p.description}
            </PosterText>
          ) : null}

          {mine && open && p.kind === 'CONFIRM' ? (
            <YourAnswer
              poll={p}
              mine={mine}
              pending={answer.isPending}
              onAnswer={(available) => answer.mutate({ pollId: p.id, dto: { available } })}
            />
          ) : null}

          <SectionCards>
            {p.kind === 'FIND' && answeredCount > 0 ? (
              <Section title="Recommended Meet Times">
                <MeetTimes poll={p} onPick={manage && p.eventId === null && p.forEventId === null ? makeEvent : undefined} />
              </Section>
            ) : null}

            <Section
              title="Who was asked"
              action={
                canAddFillIn ? (
                  <Button
                    title="Add fill-in"
                    variant="secondary"
                    size="sm"
                    onPress={() => router.push(`/board/${boardId}/form/fill-in?id=${p.id}`)}
                  />
                ) : undefined
              }
            >
              <View>
                {p.invitees.map((invitee, index) => (
                  <Row
                    key={invitee.userId}
                    first={index === 0}
                    title={invitee.userId === myId ? `${invitee.displayName} (you)` : invitee.displayName}
                    meta={
                      [
                        invitee.fillIn ? 'Fill-in' : null,
                        !invitee.answeredAt
                          ? 'Hasn’t answered'
                          : p.kind === 'FIND'
                            ? `${invitee.days?.length ?? 0}/${p.days.length} days`
                            : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || null
                    }
                    onPress={manage && invitee.fillIn ? () => fillInOptions(invitee) : undefined}
                    lead={<Marker poll={p} invitee={invitee} />}
                    trailing={
                      manage && open && invitee.fillIn && !invitee.answeredAt ? (
                        <Button
                          title="Send link"
                          size="sm"
                          disabled={link.isPending}
                          onPress={() => sendLink(invitee)}
                        />
                      ) : p.kind === 'FIND' ? (
                        invitee.userId === myId && open ? (
                          <Button
                            title={invitee.answeredAt ? 'Change availability' : 'Enter availability'}
                            variant={invitee.answeredAt ? 'secondary' : 'primary'}
                            size="sm"
                            onPress={() => router.push(`/board/${boardId}/form/poll-answer?id=${p.id}`)}
                          />
                        ) : null
                      ) : (
                        <AnswerText invitee={invitee} />
                      )
                    }
                  />
                ))}
              </View>
            </Section>

            {/* Like Recommended Meet Times, hidden until someone answers: an
                empty grid only says "the 0 who answered". */}
            {p.kind === 'FIND' && p.findTime && answeredCount > 0 ? (
              <Section title="Everyone’s availability">
                <HeatMap poll={p} />
              </Section>
            ) : null}

            {p.kind === 'FIND' && !p.findTime && answeredCount > 0 ? (
              <Section title="Everyone’s availability">
                <DayTally poll={p} />
              </Section>
            ) : null}
          </SectionCards>
        </ScrollView>
        <ActionCapsule ink={ink} actions={actions} />
      </View>
    </>
  );
}

/** Answering a Confirm poll: Yes or No. A Find poll is answered from your row under Who was asked. */
function YourAnswer({
  poll,
  mine,
  pending,
  onAnswer,
}: {
  poll: PollDto;
  mine: PollInviteeDto;
  pending: boolean;
  onAnswer: (available: boolean) => void;
}) {
  const tokens = useTokens();
  const current = mine.answeredAt ? mine.available : null;
  return (
    <View style={{ gap: spacing.sm }}>
      <PosterText variant="caption" color={tokens.foreground}>
        {current === null ? 'Are you available?' : 'Your answer'}
      </PosterText>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button
          title={current === true ? '✓ Yes' : 'Yes'}
          variant={current === true ? 'primary' : 'secondary'}
          disabled={pending}
          style={{ flex: 1 }}
          onPress={() => onAnswer(true)}
        />
        <Button
          title={current === false ? '✓ No' : 'No'}
          variant={current === false ? 'primary' : 'secondary'}
          disabled={pending}
          style={{ flex: 1 }}
          onPress={() => onAnswer(false)}
        />
      </View>
    </View>
  );
}

/** A tick for an answer, a clock for someone still to answer. */
function Marker({ poll, invitee }: { poll: PollDto; invitee: PollInviteeDto }) {
  const tokens = useTokens();
  const money = MONEY_COLORS[useScheme()];
  if (!invitee.answeredAt) {
    return <Icon name={{ sf: 'clock', md: 'schedule' }} size={18} color={tokens.mutedForeground} />;
  }
  if (poll.kind === 'CONFIRM' && invitee.available === false) {
    return <Icon name={{ sf: 'xmark.circle.fill', md: 'cancel' }} size={18} color={money.negative} />;
  }
  return <Icon name={{ sf: 'checkmark.circle.fill', md: 'check-circle' }} size={18} color={money.positive} />;
}

function AnswerText({ invitee }: { invitee: PollInviteeDto }) {
  const tokens = useTokens();
  const text = !invitee.answeredAt
    ? 'Waiting'
    : invitee.available
      ? 'Yes'
      : 'No';
  return (
    <PosterText variant="meta" color={tokens.mutedForeground}>
      {text}
    </PosterText>
  );
}

/** A Find poll without times: each day, and who is free on it. */
function DayTally({ poll }: { poll: PollDto }) {
  const tokens = useTokens();
  const money = MONEY_COLORS[useScheme()];
  const answered = poll.invitees.filter((i) => i.answeredAt !== null);
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      {poll.days.map((day) => {
        const free = answered.filter((i) => i.days?.some((d) => d.day === day));
        const share = answered.length === 0 ? 0 : free.length / answered.length;
        return (
          <View key={day} style={{ gap: 3 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <PosterText variant="body" color={tokens.foreground}>
                {formatPollDay(day, { weekday: true })}
              </PosterText>
              <PosterText variant="meta" color={tokens.mutedForeground}>
                {`${free.length}/${answered.length}`}
              </PosterText>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: tokens.muted, overflow: 'hidden' }}>
              <View style={{ width: `${share * 100}%`, height: 8, backgroundColor: money.positive }} />
            </View>
            {free.length > 0 ? (
              <PosterText variant="meta" color={tokens.mutedForeground}>
                {free.map(inviteeLabel).join(', ')}
              </PosterText>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

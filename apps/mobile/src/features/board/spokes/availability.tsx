import { View } from 'react-native';
import { router } from 'expo-router';
import { useMe, usePermissions, usePolls } from '@artist/api-client';
import { formatPollDay, pollTitle, type PollDto } from '@artist/shared';
import { Button } from '@/components/button';
import { Row } from '@/components/row';
import { PosterText } from '@/components/poster-text';
import { SpokeList } from '@/components/spoke-list';
import { spacing, useTokens } from '@/theme';
import { SpokeHeader } from '../spoke-header';

/** "Dec 10" or "Dec 10 – Dec 20": the days a poll asks about. */
export function pollDays(poll: Pick<PollDto, 'days'>): string {
  const first = poll.days[0];
  const last = poll.days[poll.days.length - 1];
  return first === last ? formatPollDay(first) : `${formatPollDay(first)} – ${formatPollDay(last)}`;
}

/**
 * Availability: the band's polls, open ones first. An admin starts one here,
 * either kind; everyone taps through to answer or to see the results.
 */
export function AvailabilitySpoke({ boardId }: { boardId: string }) {
  const polls = usePolls(boardId);
  const me = useMe(true);
  const { can } = usePermissions();
  const tokens = useTokens();
  const myId = me.data?.user.id;
  const all = polls.data ?? [];
  const open = all.filter((p) => p.closedAt === null);
  const closed = all.filter((p) => p.closedAt !== null);
  const needMe = open.filter((p) =>
    p.invitees.some((i) => i.userId === myId && i.answeredAt === null),
  ).length;

  const start = can('poll.manage') ? (
    <View style={{ flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.md }}>
      <Button
        title="Confirm Availability"
        size="sm"
        style={{ flex: 1 }}
        onPress={() => router.push(`/board/${boardId}/form/poll?poll=CONFIRM`)}
      />
      <Button
        title="Find Availability"
        size="sm"
        variant="secondary"
        style={{ flex: 1 }}
        onPress={() => router.push(`/board/${boardId}/form/poll?poll=FIND`)}
      />
    </View>
  ) : null;

  const row = (poll: PollDto, index: number) => {
    const answered = poll.invitees.filter((i) => i.answeredAt !== null).length;
    const mine = poll.invitees.find((i) => i.userId === myId);
    const waitingOnMe = !poll.closedAt && mine !== undefined && mine.answeredAt === null;
    return (
      <Row
        key={poll.id}
        first={index === 0}
        title={pollTitle(poll)}
        meta={`${poll.kind === 'CONFIRM' ? 'Confirm' : 'Find'} · ${pollDays(poll)}`}
        dim={poll.closedAt !== null}
        trailing={
          <PosterText
            variant="meta"
            color={waitingOnMe ? tokens.primary : tokens.mutedForeground}
          >
            {waitingOnMe ? 'Answer' : `${answered}/${poll.invitees.length}`}
          </PosterText>
        }
        onPress={() => router.push(`/board/${boardId}/poll/${poll.id}`)}
      />
    );
  };

  return (
    <SpokeList
      pending={polls.isPending}
      error={polls.error}
      onRetry={() => void polls.refetch()}
      empty={all.length === 0}
      emptyIcon={{ sf: 'calendar.badge.checkmark', md: 'event-available' }}
      emptyTitle="No open polls"
      emptyBody={
        can('poll.manage')
          ? 'Ask the band if they’re free on a day, or find a day and time that works for everyone.'
          : 'When an admin asks the band when they’re free, it shows up here.'
      }
      header={
        <>
          <SpokeHeader
            boardId={boardId}
            widgetType="AVAILABILITY"
            summary={
              all.length > 0
                ? [`${open.length} open`, needMe > 0 ? `${needMe} need you` : null]
                    .filter(Boolean)
                    .join(' · ')
                : null
            }
          />
          {start}
        </>
      }
    >
      {open.map(row)}
      {closed.length > 0 && (
        <PosterText
          variant="label"
          color={tokens.mutedForeground}
          style={{ paddingTop: spacing.lg, paddingBottom: spacing.xs }}
        >
          CLOSED
        </PosterText>
      )}
      {closed.map(row)}
    </SpokeList>
  );
}

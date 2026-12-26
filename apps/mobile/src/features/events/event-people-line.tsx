import { Pressable } from 'react-native';
import { router } from 'expo-router';
import { useEventPeople } from '@artist/api-client';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { spacing, useTokens } from '@/theme';
import { headcount } from './event-people';

/**
 * Who can go, as one line of counts under an event's title: "3 can go · 1
 * can't · 2 pending". Tapping it opens the sheet with everyone, where
 * answers, fill-ins and Confirm live.
 */
export function EventPeopleLine({ boardId, eventId }: { boardId: string; eventId: string }) {
  const tokens = useTokens();
  const people = useEventPeople(boardId, eventId);
  if (!people.data) return null;
  const counts = headcount(people.data.people);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Who can go: ${counts}`}
      accessibilityHint="Shows everyone and lets you change who can go"
      onPress={() => router.push(`/board/${boardId}/event-people/${eventId}` as never)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.xs,
        minHeight: 44,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name={{ sf: 'person.2.fill', md: 'groups' }} size={18} color={tokens.mutedForeground} />
      <PosterText variant="body" color={tokens.foreground} style={{ flex: 1 }}>
        {counts}
      </PosterText>
      <Icon name={{ sf: 'chevron.right', md: 'chevron-right' }} size={14} color={tokens.mutedForeground} />
    </Pressable>
  );
}

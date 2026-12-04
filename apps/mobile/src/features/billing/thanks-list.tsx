import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useThanksList } from '@artist/api-client';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { spacing, usePosterCanvas } from '@/theme';
import { SUPPORTER_GOLD } from './supporters';

/**
 * The Thanks list, at the foot of the home page: everyone who supports Band
 * Wall and asked to be named, A to Z, as "Name · Project". A small gold heart
 * marks the monthly supporters. Quiet on purpose — it is under the cards, and
 * it hides itself until there is someone on it.
 */
export function ThanksList() {
  const canvas = usePosterCanvas();
  const thanks = useThanksList();
  const people = thanks.data ?? [];
  if (people.length === 0) return null;

  return (
    <View
      accessibilityRole="summary"
      style={{ alignItems: 'center', gap: spacing.sm, paddingTop: spacing.lg, paddingBottom: spacing.md }}
    >
      <PosterText variant="label" color={canvas.soft} accessibilityRole="header">
        THANKS FOR KEEPING BAND WALL FREE
      </PosterText>
      <View style={{ alignItems: 'center', gap: 2 }}>
        {people.map((p, i) => (
          <View
            key={`${p.name}-${i}`}
            accessible
            accessibilityLabel={`${p.name}${p.project ? `, ${p.project}` : ''}${p.monthly ? ', monthly supporter' : ''}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <PosterText variant="body" color={canvas.ink} style={{ textAlign: 'center' }}>
              {p.name}
              {p.project ? (
                <PosterText variant="body" color={canvas.soft}>
                  {` · ${p.project}`}
                </PosterText>
              ) : null}
            </PosterText>
            {p.monthly && (
              <Icon name={{ sf: 'heart.fill', md: 'favorite' }} size={11} color={SUPPORTER_GOLD} />
            )}
          </View>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/support')}
        hitSlop={8}
        style={({ pressed }) => ({ minHeight: 36, justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
      >
        <PosterText variant="meta" color={canvas.soft} style={{ textDecorationLine: 'underline' }}>
          Support Band Wall
        </PosterText>
      </Pressable>
    </View>
  );
}

import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSupportHistory } from '@artist/api-client';
import type { SupportHistoryItemDto } from '@artist/shared';
import { PosterText } from '@/components/poster-text';
import { posterRadius, spacing, usePosterCanvas } from '@/theme';

/** Rows shown before "Show all". */
const FIRST_ROWS = 5;

const when = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/**
 * "Your support", at the bottom of the Support sheet: every tip and every
 * month of monthly support you've paid, newest first. Only ever your own, and
 * nothing at all until you've paid something.
 */
export function SupportHistory() {
  const canvas = usePosterCanvas();
  const history = useSupportHistory();
  const [all, setAll] = useState(false);
  const items = history.data ?? [];
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, FIRST_ROWS);

  return (
    <View style={{ gap: spacing.xs }}>
      <PosterText variant="label" color={canvas.soft} accessibilityRole="header">
        YOUR SUPPORT
      </PosterText>
      <View
        style={{
          paddingHorizontal: spacing.md,
          borderRadius: posterRadius.block,
          borderCurve: 'continuous',
          backgroundColor: canvas.ink + '0D',
        }}
      >
        {shown.map((item, i) => (
          <HistoryRow key={`${item.at}-${i}`} item={item} first={i === 0} />
        ))}
      </View>
      {items.length > FIRST_ROWS && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAll((a) => !a)}
          hitSlop={8}
          style={({ pressed }) => ({ alignSelf: 'center', minHeight: 32, justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
        >
          <PosterText variant="meta" color={canvas.soft} style={{ textDecorationLine: 'underline' }}>
            {all ? 'Show less' : `Show all ${items.length}`}
          </PosterText>
        </Pressable>
      )}
    </View>
  );
}

function HistoryRow({ item, first }: { item: SupportHistoryItemDto; first: boolean }) {
  const canvas = usePosterCanvas();
  const monthly = item.kind === 'monthly';
  const kind = monthly ? 'Monthly' : 'One time';
  const amount = item.amount == null ? null : `$${item.amount}${monthly ? '/mo' : ''}`;
  return (
    <View
      accessible
      accessibilityLabel={`${kind}${item.amount == null ? '' : `, $${item.amount}`}, ${when(item.at)}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        minHeight: 48,
        paddingVertical: spacing.sm,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: canvas.ink + '14',
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <PosterText variant="rowTitle" color={canvas.ink}>
          {kind}
        </PosterText>
        <PosterText variant="cardMeta" color={canvas.soft}>
          {when(item.at)}
        </PosterText>
      </View>
      {amount && (
        <PosterText variant="rowTitle" color={canvas.ink}>
          {amount}
        </PosterText>
      )}
    </View>
  );
}

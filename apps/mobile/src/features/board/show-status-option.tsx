import { ActivityIndicator, Pressable, View } from 'react-native';
import type { ShowStatusDto } from '@artist/api-client';
import { showStatusLine } from '@artist/shared';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { Dot } from '@/components/row';
import { face, posterRadius, spacing, usePosterCanvas } from '@/theme';

/**
 * One show status in a picker: its colour, its name, and what picking it
 * means. Shared by the show screen's status sheet and the new-show form, so
 * the two lists read the same.
 */
export function ShowStatusOption({
  status,
  selected,
  busy = false,
  disabled = false,
  onPress,
}: {
  status: ShowStatusDto;
  selected: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const canvas = usePosterCanvas();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, busy, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 52,
        paddingHorizontal: spacing.sm + 4,
        borderRadius: posterRadius.block,
        borderCurve: 'continuous',
        backgroundColor: selected || pressed ? canvas.faint : 'transparent',
      })}
    >
      <Dot color={status.color} size={14} />
      <View style={{ flex: 1, gap: 1 }}>
        <PosterText
          variant="rowTitle"
          color={canvas.ink}
          style={selected && { fontFamily: face.heavy }}
        >
          {status.name}
        </PosterText>
        {/* What picking it does, since a band names its own statuses
            and "hold" is trade talk. */}
        <PosterText variant="cardMeta" color={canvas.soft}>
          {showStatusLine(status)}
        </PosterText>
      </View>
      <View style={{ width: 22, alignItems: 'center' }}>
        {busy ? (
          <ActivityIndicator size="small" color={canvas.ink} />
        ) : selected ? (
          <Icon name={{ sf: 'checkmark', md: 'check' }} size={17} color={canvas.ink} />
        ) : null}
      </View>
    </Pressable>
  );
}

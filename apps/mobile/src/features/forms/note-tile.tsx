import { TextInput } from '@/components/text-input';
import { FactTile } from '@/features/board/detail-tiles';
import { posterInput, posterRadius, spacing, useTokens, type WidgetInk } from '@/theme';

/**
 * A few lines of free text in a tile: the first note on a new show, written
 * on its form. The venue tile's box, grown to a paragraph.
 */
export function NoteTile({
  ink,
  label,
  placeholder,
  value,
  onChangeText,
  maxLength,
}: {
  ink: WidgetInk;
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  maxLength?: number;
}) {
  const tokens = useTokens();
  return (
    <FactTile ink={ink} label={label} value="" wide>
      <TextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={tokens.mutedForeground}
        value={value}
        onChangeText={onChangeText}
        maxLength={maxLength}
        multiline
        textAlignVertical="top"
        style={[
          posterInput,
          {
            minHeight: 120,
            color: tokens.foreground,
            backgroundColor: tokens.muted,
            borderRadius: posterRadius.block,
            borderCurve: 'continuous',
            paddingHorizontal: spacing.md,
            paddingTop: spacing.sm + 3,
            paddingBottom: spacing.sm + 3,
          },
        ]}
      />
    </FactTile>
  );
}

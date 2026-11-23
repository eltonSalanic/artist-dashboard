import { Pressable, View } from 'react-native';
import { Icon } from '@/components/icon';
import { TextInput } from '@/components/text-input';
import { posterInput, radius, spacing, useTokens } from '@/theme';

/**
 * The capsule search box over a list: the finance ledger (what it was for,
 * the note, who was paid) and the band's notes.
 */
export function SearchField({
  value,
  onChange,
  placeholder = 'Search entries…',
  label = 'Search entries',
}: {
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  /** What a screen reader calls the box. */
  label?: string;
}) {
  const tokens = useTokens();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        // A capsule, as a banking app's search is.
        borderRadius: radius.full,
        backgroundColor: tokens.muted,
      }}
    >
      <Icon
        name={{ sf: 'magnifyingglass', md: 'search' }}
        size={15}
        color={tokens.mutedForeground}
      />
      <TextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={tokens.mutedForeground}
        value={value}
        onChangeText={onChange}
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        style={[
          posterInput,
          {
            flex: 1,
            color: tokens.foreground,
            paddingVertical: spacing.sm + 3,
          },
        ]}
      />
      {value !== '' && process.env.EXPO_OS === 'android' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={10}
          onPress={() => onChange('')}
        >
          <Icon
            name={{ sf: 'xmark.circle.fill', md: 'cancel' }}
            size={16}
            color={tokens.mutedForeground}
          />
        </Pressable>
      )}
    </View>
  );
}

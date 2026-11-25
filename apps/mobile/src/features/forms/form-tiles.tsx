import type { Ref } from 'react';
import { ActionSheetIOS, Alert, View, type TextInputProps } from 'react-native';
import * as Haptics from 'expo-haptics';
import { DateField } from '@/components/date-field';
import { TextInput } from '@/components/text-input';
import { FactTile } from '@/features/board/detail-tiles';
import { posterInput, posterRadius, spacing, useTokens, type WidgetInk } from '@/theme';

/*
 * The form's short fields as the detail screen's fact tiles, so a form reads
 * as the screen it saves into: the same label and large value, and a
 * tap where the detail tile shows a value.
 */

/**
 * One of a few fixed choices (priority, type, period). A tap opens the
 * platform's own list — an action sheet on iOS, a dialog on Android, each of
 * which holds three choices — rather than a row of chips that only fits by
 * wrapping in half a phone.
 */
export function ChoiceTile<T extends string>({
  ink,
  label,
  choices,
  value,
  onChange,
  wide,
}: {
  ink: WidgetInk;
  label: string;
  choices: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  wide?: boolean;
}) {
  const current = choices.find((c) => c.value === value)?.label ?? value;
  const pick = (index: number) => {
    const choice = choices[index];
    if (!choice) return;
    void Haptics.selectionAsync();
    onChange(choice.value);
  };
  const open = () => {
    if (process.env.EXPO_OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: label,
          options: [...choices.map((c) => c.label), 'Cancel'],
          cancelButtonIndex: choices.length,
        },
        pick,
      );
    } else {
      Alert.alert(
        label,
        undefined,
        choices.map((c, index) => ({ text: c.label, onPress: () => pick(index) })),
        { cancelable: true },
      );
    }
  };
  return (
    <FactTile
      ink={ink}
      label={label}
      value={current}
      wide={wide}
      onPress={open}
      picker
      accessibilityHint={`Changes the ${label.toLowerCase()}`}
    />
  );
}

/** A date, or a date and time, as a tile holding the system's own picker. */
export function DateTile({
  ink,
  label,
  value,
  onChange,
  mode = 'date',
  clearable,
  emptyLabel,
  required,
  error,
  wide,
  ref,
}: {
  ink: WidgetInk;
  label: string;
  value: Date | null;
  onChange: (value: Date | null) => void;
  mode?: 'date' | 'datetime';
  clearable?: boolean;
  emptyLabel?: string;
  required?: boolean;
  error?: string | null;
  /** A date and time needs the row: the system pill is two pills wide. */
  wide?: boolean;
  ref?: Ref<View>;
}) {
  return (
    <FactTile
      ink={ink}
      label={label}
      value=""
      wide={wide ?? mode === 'datetime'}
      required={required}
      invalid={error != null && error !== ''}
    >
      <DateField
        bare
        label={label}
        mode={mode}
        value={value}
        onChange={onChange}
        clearable={clearable}
        emptyLabel={emptyLabel}
        required={required}
        error={error}
        ref={ref}
      />
    </FactTile>
  );
}

/** A short line of text (a venue, its address) typed straight into a tile. */
export function TextTile({
  ink,
  label,
  placeholder,
  value,
  onChangeText,
  maxLength,
  wide,
  textContentType,
  autoComplete,
}: {
  ink: WidgetInk;
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  maxLength?: number;
  /** Both columns, for a value that runs long (a street address). */
  wide?: boolean;
  /** Lets the keyboard suggest the right thing (an address). */
  textContentType?: TextInputProps['textContentType'];
  autoComplete?: TextInputProps['autoComplete'];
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
        textContentType={textContentType}
        autoComplete={autoComplete}
        returnKeyType="done"
        style={[
          posterInput,
          {
            color: tokens.foreground,
            backgroundColor: tokens.muted,
            borderRadius: posterRadius.block,
            borderCurve: 'continuous',
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm + 3,
          },
        ]}
      />
    </FactTile>
  );
}

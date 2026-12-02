import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { posterInput, posterRadius, spacing, useTokens } from '@/theme';
import { FieldLabel } from './field-label';
import { Icon } from './icon';
import { PosterText } from './poster-text';
import { TextInput } from './text-input';

export interface PickOption {
  value: string;
  label: string;
  /** A quieter second line: a date, a period. */
  meta?: string | null;
  /** Offers a remove button on the row, e.g. a band's own category. */
  onRemove?: () => void;
}

/**
 * A last row that lets people add their own option: tapped, it turns into a
 * text box, and what they add is picked. `onAdd` resolves to the value to
 * pick, or null when it couldn't be added (it says why itself).
 */
export interface PickAdder {
  label: string;
  placeholder: string;
  maxLength?: number;
  onAdd: (text: string) => Promise<string | null>;
}

/**
 * One choice from a list too long for chips — a band's goals, its upcoming
 * shows. Closed it is one row saying what is chosen; tapped it opens in place
 * into the options, and a pick closes it again.
 *
 * In place rather than a picker sheet: the forms are modals, and a sheet over
 * a modal is a second layer to dismiss for what is one tap.
 *
 * `null` is "none", offered first as `noneLabel`. Leave `noneLabel` out for
 * a field that always has a value (a category): then every row is a real
 * choice and none of them is drawn as a placeholder.
 */
export function PickOne({
  label,
  hint,
  noneLabel,
  options,
  value,
  onChange,
  adder,
}: {
  label: string;
  /** One plain line under the field's heading saying what it is for. */
  hint?: string;
  noneLabel?: string;
  options: PickOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  adder?: PickAdder;
}) {
  const tokens = useTokens();
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value) ?? null;

  const all: (PickOption | { value: null; label: string; meta?: undefined })[] =
    noneLabel === undefined ? options : [{ value: null, label: noneLabel }, ...options];
  const shown = chosen?.label ?? noneLabel ?? '';

  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <FieldLabel hint={hint}>{label}</FieldLabel>
      <View
        style={{
          borderRadius: posterRadius.block,
          borderCurve: 'continuous',
          backgroundColor: tokens.muted,
          overflow: 'hidden',
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${shown}`}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((was) => !was)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            minHeight: 44,
            paddingHorizontal: spacing.md,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <PosterText
            variant="field"
            numberOfLines={1}
            color={chosen ? tokens.foreground : tokens.mutedForeground}
            style={{ flex: 1 }}
          >
            {shown}
          </PosterText>
          <Icon
            name={
              open
                ? { sf: 'chevron.up', md: 'expand-less' }
                : { sf: 'chevron.down', md: 'expand-more' }
            }
            size={13}
            color={tokens.mutedForeground}
          />
        </Pressable>

        {open && (
          <View accessibilityRole="radiogroup" accessibilityLabel={label}>
            {all.map((option) => {
              const selected = option.value === value;
              return (
                <Pressable
                  key={option.value ?? '__none'}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    minHeight: 44,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: tokens.border,
                    backgroundColor: pressed ? tokens.accent : undefined,
                  })}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <PosterText
                      variant="field"
                      numberOfLines={2}
                      color={option.value === null ? tokens.mutedForeground : tokens.foreground}
                    >
                      {option.label}
                    </PosterText>
                    {option.meta ? (
                      <PosterText variant="meta" color={tokens.mutedForeground} numberOfLines={1}>
                        {option.meta}
                      </PosterText>
                    ) : null}
                  </View>
                  {selected && (
                    <Icon
                      name={{ sf: 'checkmark', md: 'check' }}
                      size={15}
                      color={tokens.foreground}
                    />
                  )}
                  {'onRemove' in option && option.onRemove && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${option.label}`}
                      hitSlop={8}
                      onPress={option.onRemove}
                      style={({ pressed }) => ({ padding: spacing.xs, opacity: pressed ? 0.5 : 1 })}
                    >
                      <Icon
                        name={{ sf: 'xmark.circle.fill', md: 'cancel' }}
                        size={17}
                        color={tokens.mutedForeground}
                      />
                    </Pressable>
                  )}
                </Pressable>
              );
            })}
            {adder && (
              <AddRow
                adder={adder}
                onAdded={(added) => {
                  onChange(added);
                  setOpen(false);
                }}
              />
            )}
          </View>
        )}
      </View>
    </View>
  );
}

/** "+ New category": a row that opens into a text box with an Add button. */
function AddRow({ adder, onAdded }: { adder: PickAdder; onAdded: (value: string) => void }) {
  const tokens = useTokens();
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = text.trim() !== '' && !busy;

  const add = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const added = await adder.onAdd(text);
      if (added !== null) {
        setText('');
        setTyping(false);
        onAdded(added);
      }
    } finally {
      setBusy(false);
    }
  };

  const rowStyle = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: tokens.border,
  };

  if (!typing) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => setTyping(true)}
        style={({ pressed }) => [rowStyle, { backgroundColor: pressed ? tokens.accent : undefined }]}
      >
        <Icon name={{ sf: 'plus', md: 'add' }} size={14} color={tokens.foreground} />
        <PosterText variant="field" color={tokens.foreground} style={{ flex: 1 }}>
          {adder.label}
        </PosterText>
      </Pressable>
    );
  }

  return (
    <View style={[rowStyle, { paddingVertical: spacing.xs }]}>
      <TextInput
        autoFocus
        doneBar={false}
        value={text}
        onChangeText={setText}
        placeholder={adder.placeholder}
        placeholderTextColor={tokens.mutedForeground}
        maxLength={adder.maxLength}
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={() => void add()}
        accessibilityLabel={adder.label}
        style={[posterInput, { flex: 1, color: tokens.foreground, paddingVertical: spacing.xs }]}
      />
      {busy ? (
        <ActivityIndicator color={tokens.mutedForeground} />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          onPress={() => void add()}
          hitSlop={6}
          style={({ pressed }) => ({
            paddingHorizontal: spacing.sm + 2,
            paddingVertical: spacing.xs + 2,
            borderRadius: posterRadius.block,
            backgroundColor: tokens.foreground,
            opacity: !ready ? 0.35 : pressed ? 0.75 : 1,
          })}
        >
          <PosterText variant="field" color={tokens.background}>
            Add
          </PosterText>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cancel"
        hitSlop={8}
        onPress={() => {
          setText('');
          setTyping(false);
        }}
      >
        <Icon name={{ sf: 'xmark', md: 'close' }} size={14} color={tokens.mutedForeground} />
      </Pressable>
    </View>
  );
}

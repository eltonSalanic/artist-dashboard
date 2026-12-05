import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { formatMinute } from '@artist/shared';
import { PosterText } from '@/components/poster-text';
import { posterRadius, radius, spacing, usePosterCanvas, useShadows, useTokens } from '@/theme';
import { halfHours } from './poll-time';

const RISE = SlideInDown.duration(260).reduceMotion(ReduceMotion.System);
const ROW = 48;

/**
 * A time in a poll, in 30-minute steps: a pill that opens the list of half
 * hours. The system time picker would offer every minute, and a poll only
 * deals in half hours.
 */
export function TimeSelect({
  label,
  value,
  onChange,
  min,
  withEnd = false,
  placeholder = 'Time',
  clearable = false,
}: {
  /** Spoken, and the sheet's title. */
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  /** Only times after this one (an end after its start). */
  min?: number;
  /** Offer Midnight at the end of the day (an end time). */
  withEnd?: boolean;
  placeholder?: string;
  /** Offer "No time" at the top of the list. */
  clearable?: boolean;
}) {
  const tokens = useTokens();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value === null ? 'none' : formatMinute(value)}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          minHeight: 44,
          paddingHorizontal: spacing.md,
          justifyContent: 'center',
          alignItems: 'center',
          borderRadius: posterRadius.block,
          borderCurve: 'continuous',
          backgroundColor: tokens.muted,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <PosterText
          variant="body"
          color={value === null ? tokens.mutedForeground : tokens.foreground}
        >
          {value === null ? placeholder : formatMinute(value)}
        </PosterText>
      </Pressable>
      <TimeSheet
        visible={open}
        title={label}
        value={value}
        options={halfHours(withEnd).filter((m) => min === undefined || m > min)}
        clearable={clearable}
        onClose={() => setOpen(false)}
        onPick={(next) => {
          void Haptics.selectionAsync();
          onChange(next);
          setOpen(false);
        }}
      />
    </>
  );
}

function TimeSheet({
  visible,
  title,
  value,
  options,
  clearable,
  onClose,
  onPick,
}: {
  visible: boolean;
  title: string;
  value: number | null;
  options: number[];
  clearable: boolean;
  onClose: () => void;
  onPick: (value: number | null) => void;
}) {
  const canvas = usePosterCanvas();
  const tokens = useTokens();
  const shadows = useShadows();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const scroll = useRef<ScrollView>(null);

  // Opens on the picked time, or on 6 PM: bands mostly meet in the evening.
  const focus = value ?? 18 * 60;
  const at = Math.max(0, options.findIndex((m) => m >= focus) - 2);
  useEffect(() => {
    if (!visible) return;
    const id = setTimeout(() => scroll.current?.scrollTo({ y: at * ROW, animated: false }), 0);
    return () => clearTimeout(id);
  }, [visible, at]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.32)' }}
        />
        <Animated.View
          entering={RISE}
          accessibilityViewIsModal
          style={{
            maxHeight: height * 0.6,
            backgroundColor: canvas.background,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            borderCurve: 'continuous',
            boxShadow: shadows.overlay,
            paddingBottom: Math.max(insets.bottom, spacing.md),
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 36,
              height: 5,
              borderRadius: radius.full,
              backgroundColor: canvas.rule,
              marginTop: spacing.sm,
            }}
          />
          <View
            style={{
              marginHorizontal: spacing.md,
              paddingHorizontal: spacing.xs,
              paddingVertical: spacing.sm + 2,
              borderBottomWidth: 1,
              borderBottomColor: canvas.rule,
            }}
          >
            <PosterText variant="title" color={canvas.ink} accessibilityRole="header">
              {title}
            </PosterText>
          </View>
          <ScrollView ref={scroll} style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: spacing.md }}>
            {clearable && (
              <Option label="No time" selected={value === null} onPress={() => onPick(null)} muted={tokens.mutedForeground} ink={canvas.ink} />
            )}
            {options.map((minute) => (
              <Option
                key={minute}
                label={formatMinute(minute)}
                selected={value === minute}
                onPress={() => onPick(minute)}
                muted={tokens.mutedForeground}
                ink={canvas.ink}
              />
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

function Option({
  label,
  selected,
  onPress,
  ink,
  muted,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  ink: string;
  muted: string;
}) {
  const tokens = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        height: ROW,
        justifyContent: 'center',
        paddingHorizontal: spacing.sm,
        borderRadius: posterRadius.block,
        backgroundColor: selected ? tokens.muted : 'transparent',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <PosterText variant="rowTitle" color={selected ? ink : label === 'No time' ? muted : ink}>
        {label}
      </PosterText>
    </Pressable>
  );
}

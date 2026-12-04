import { useEffect, useSyncExternalStore } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { radius, spacing, usePosterCanvas } from '@/theme';
import { SUPPORTER_GOLD, useCrowned } from './supporters';

const openSupport = () => router.push('/support');

/*
 * The "Just kidding" welcome asks the You tab to show where support lives.
 * It is a tiny in-memory request rather than a route param: the You tab is
 * usually mounted already, and a param on a mounted tab is easy to lose.
 */
let requested = 0;
let handled = 0;
const listeners = new Set<() => void>();

/** Ask the You tab to scroll to the Support row, pulse it and open the sheet. */
export function requestSupportPulse() {
  requested += 1;
  listeners.forEach((l) => l());
}

/**
 * For the You tab: calls `onRequest` once per request, after a short beat for
 * the tab switch and layout to settle.
 */
export function useSupportPulseRequest(onRequest: () => void) {
  const request = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => requested,
  );
  useEffect(() => {
    if (request <= handled) return;
    // Marked handled inside the timer, so an effect re-run (Strict Mode)
    // can't cancel the timer and swallow the request.
    const timer = setTimeout(() => {
      handled = request;
      onRequest();
    }, 300);
    return () => clearTimeout(timer);
    // onRequest is read when the timer fires; only a new request re-runs this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);
}

/**
 * "Support Band Wall", in the You tab's Help section: opens the Support sheet.
 *
 * `pulse` is bumped when the "Just kidding" welcome sends someone here: the row
 * glows gold twice so they see where it lives, then the sheet opens itself.
 */
export function SupportRow({ pulse }: { pulse: number }) {
  const canvas = usePosterCanvas();
  const crowned = useCrowned();
  const reduce = useReducedMotion();
  const glow = useSharedValue(0);

  useEffect(() => {
    if (pulse === 0) return;
    const beat = reduce ? 260 : 320;
    glow.set(
      withDelay(
        // Lets the scroll down to the row land first.
        350,
        withSequence(
          withRepeat(
            withSequence(withTiming(1, { duration: beat }), withTiming(0.15, { duration: beat })),
            2,
            false,
          ),
          withTiming(0, { duration: beat }, (done) => {
            if (done) scheduleOnRN(openSupport);
          }),
        ),
      ),
    );
  }, [pulse, reduce, glow]);

  const halo = useAnimatedStyle(() => ({
    opacity: glow.get(),
    transform: [{ scale: reduce ? 1 : 0.98 + glow.get() * 0.03 }],
  }));

  return (
    <View>
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: -spacing.sm,
            right: -spacing.sm,
            borderRadius: radius.lg,
            borderCurve: 'continuous',
            backgroundColor: SUPPORTER_GOLD + '33',
            borderWidth: 2,
            borderColor: SUPPORTER_GOLD,
          },
          halo,
        ]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Pay what you want, once or monthly"
        onPress={openSupport}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md - 4,
          minHeight: 52,
          paddingVertical: spacing.sm,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Icon name={{ sf: 'heart', md: 'favorite-border' }} size={22} color={canvas.ink} />
        <View style={{ flex: 1, gap: 2 }}>
          <PosterText variant="rowTitle" color={canvas.ink}>
            Support Band Wall
          </PosterText>
          <PosterText variant="cardMeta" color={canvas.soft}>
            {crowned ? "You're a supporter. Thank you!" : 'It’s free. Pay what you want, if you can'}
          </PosterText>
        </View>
        <Icon name={{ sf: 'chevron.right', md: 'chevron-right' }} size={13} color={canvas.soft} />
      </Pressable>
    </View>
  );
}

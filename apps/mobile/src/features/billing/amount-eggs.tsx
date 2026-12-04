import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { PosterText } from '@/components/poster-text';

/** How long an egg stays before it fades. */
const STAY_MS = 1700;
const SWING_MS = 190;

/**
 * Two open palms either side of the amount doing the "6-7": weighing it up,
 * one hand up while the other goes down, then they fade. With Reduce Motion
 * they just appear and fade. Remounted (by key) each time $67 is landed on.
 */
export function SixSevenHands() {
  const reduce = useReducedMotion();
  const shown = useSharedValue(0);
  const swing = useSharedValue(0);

  useEffect(() => {
    shown.set(
      withSequence(
        reduce ? withTiming(1, { duration: 120 }) : withSpring(1, { damping: 12, stiffness: 320 }),
        withDelay(STAY_MS, withTiming(0, { duration: 260 })),
      ),
    );
    if (!reduce) {
      swing.set(
        withRepeat(
          withSequence(
            withTiming(1, { duration: SWING_MS, easing: Easing.inOut(Easing.quad) }),
            withTiming(-1, { duration: SWING_MS, easing: Easing.inOut(Easing.quad) }),
          ),
          4,
          false,
        ),
      );
    }
  }, [reduce, shown, swing]);

  const left = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: swing.get() * -12 }, { scale: 0.6 + shown.get() * 0.4 }],
  }));
  const right = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: swing.get() * 12 }, { scale: 0.6 + shown.get() * 0.4 }, { scaleX: -1 }],
  }));

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <Animated.View style={left}>
        <Text style={{ fontSize: 40 }}>🫴</Text>
      </Animated.View>
      <Animated.View style={right}>
        <Text style={{ fontSize: 40 }}>🫴</Text>
      </Animated.View>
    </View>
  );
}

/** A small "nice" that pops up beside $69 and fades. Remounted each landing. */
export function Nice({ color }: { color: string }) {
  const reduce = useReducedMotion();
  const shown = useSharedValue(0);

  useEffect(() => {
    shown.set(
      withSequence(
        reduce ? withTiming(1, { duration: 120 }) : withSpring(1, { damping: 10, stiffness: 300 }),
        withDelay(STAY_MS - 400, withTiming(0, { duration: 260 })),
      ),
    );
  }, [reduce, shown]);

  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [
      { rotate: '-12deg' },
      { scale: reduce ? 1 : 0.4 + shown.get() * 0.6 },
      { translateY: (1 - shown.get()) * 8 },
    ],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ position: 'absolute', right: -50, top: -2 }, style]}
    >
      <PosterText variant="title" color={color}>
        nice
      </PosterText>
    </Animated.View>
  );
}

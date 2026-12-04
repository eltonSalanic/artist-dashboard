import { useEffect, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { PosterText } from '@/components/poster-text';
import { radius, spacing } from '@/theme';

const THUMB = 30;
const TRACK = 6;
const SNAP = { damping: 18, stiffness: 260, mass: 0.6 } as const;

/**
 * A slider that only lands on the given amounts. Dragging (or tapping the
 * track) moves the thumb freely and reports each stop it passes, so the big
 * amount above and the haptic tick follow the finger; letting go springs it
 * onto the nearest stop. VoiceOver adjusts it a stop at a time.
 */
export function AmountSlider({
  labels,
  index,
  onChange,
  ink,
  soft,
  fill,
}: {
  /** One per stop, under the track ("$3", "$10"…). */
  labels: string[];
  index: number;
  onChange: (index: number) => void;
  /** Thumb and filled track. */
  ink: string;
  /** Empty track and the stop labels. */
  soft: string;
  /** The thumb's centre, so it reads as a knob on any page. */
  fill: string;
}) {
  const count = labels.length;
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const last = useSharedValue(index);
  const span = Math.max(1, width - THUMB);
  const stepOf = (i: number) => THUMB / 2 + (i * span) / (count - 1);

  // Follows the index when it changes from outside (the mode toggle, VoiceOver).
  useEffect(() => {
    if (width === 0) return;
    last.set(index);
    x.set(withSpring(stepOf(index), SNAP));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stepOf only depends on width and count
  }, [index, width, count]);

  const follow = (atX: number) => {
    'worklet';
    const clamped = Math.min(Math.max(atX, THUMB / 2), THUMB / 2 + span);
    x.set(clamped);
    const i = Math.round(((clamped - THUMB / 2) / span) * (count - 1));
    if (i !== last.get()) {
      last.set(i);
      scheduleOnRN(onChange, i);
    }
  };

  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => follow(e.x))
    .onUpdate((e) => follow(e.x))
    .onFinalize(() => {
      x.set(withSpring(THUMB / 2 + (last.get() * span) / (count - 1), SNAP));
    });

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() - THUMB / 2 }] }));
  const filled = useAnimatedStyle(() => ({ width: x.get() }));

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Amount"
      accessibilityValue={{ text: labels[index] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const next = index + (e.nativeEvent.actionName === 'increment' ? 1 : -1);
        if (next >= 0 && next < count) onChange(next);
      }}
      style={{ gap: spacing.sm }}
    >
      <GestureDetector gesture={pan}>
        <View
          onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
          style={{ height: THUMB + 14, justifyContent: 'center' }}
        >
          <View
            style={{
              position: 'absolute',
              left: THUMB / 2,
              right: THUMB / 2,
              height: TRACK,
              borderRadius: radius.full,
              backgroundColor: soft + '40',
            }}
          />
          <Animated.View
            style={[
              { position: 'absolute', left: 0, height: TRACK, borderRadius: radius.full, backgroundColor: ink },
              filled,
            ]}
          />
          {width > 0 &&
            labels.map((label, i) => (
              <View
                key={label}
                style={{
                  position: 'absolute',
                  left: stepOf(i) - 3,
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: i <= index ? fill : soft,
                }}
              />
            ))}
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: 0,
                width: THUMB,
                height: THUMB,
                borderRadius: THUMB / 2,
                backgroundColor: fill,
                borderWidth: 4,
                borderColor: ink,
              },
              thumb,
            ]}
          />
        </View>
      </GestureDetector>
      <View style={{ height: 18 }}>
        {width > 0 &&
          labels.map((label, i) => (
            <PosterText
              key={label}
              variant="meta"
              color={i === index ? ink : soft}
              style={{ position: 'absolute', left: stepOf(i) - 30, width: 60, textAlign: 'center' }}
            >
              {label}
            </PosterText>
          ))}
      </View>
    </View>
  );
}

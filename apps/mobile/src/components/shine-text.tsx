import { useEffect, useState } from 'react';
import { View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useScheme } from '@/theme';
import { PosterText, type PosterVariant } from './poster-text';

/**
 * A supporter's gold, for their name. A deeper gold on the light scheme, so
 * the name still reads on white; the brighter one on dark.
 */
export const NAME_GOLD = { light: '#9C6A00', dark: '#E8B10D' } as const;
/** The light that passes across a gold name. */
const SHINE = { light: '#F2C94C', dark: '#FFF3C4' } as const;

/** One pass of the shine, then the pause before the next. */
const PASS_MS = 900;
const PAUSE_MS = 2400;
/** The shine's two bands: a soft wide one, and a bright narrow core. */
const BANDS = [
  { width: 34, opacity: 0.45 },
  { width: 12, opacity: 1 },
] as const;
const SLANT = '-20deg';
const UNSLANT = '20deg';

/**
 * A line of text in gold with a shine passing across it every few seconds,
 * for a supporter's name. With `gold` false it is plain `PosterText` in
 * `color`, so a list can pass every name through it.
 *
 * No gradient library: the shine is the same text again in a lighter gold,
 * seen through a slanted window that slides across. The window is slanted
 * one way and the text inside it the other, so the copy lines up exactly
 * with the gold under it. With Reduce Motion on the name is gold and still.
 */
export function ShineText({
  gold,
  variant,
  color,
  style,
  containerStyle,
  children,
  ...text
}: {
  gold: boolean;
  variant: PosterVariant;
  /** The colour when not gold. */
  color: string;
  /** The text's own style. */
  style?: StyleProp<TextStyle>;
  /** Layout for the gold version's wrapper (flex, margins); the plain text takes it too. */
  containerStyle?: StyleProp<ViewStyle>;
  children: string;
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
  minimumFontScale?: number;
}) {
  if (!gold) {
    return (
      <PosterText variant={variant} color={color} style={[containerStyle as TextStyle, style]} {...text}>
        {children}
      </PosterText>
    );
  }
  return (
    <GoldText variant={variant} style={style} containerStyle={containerStyle} {...text}>
      {children}
    </GoldText>
  );
}

function GoldText({
  variant,
  style,
  containerStyle,
  children,
  ...text
}: {
  variant: PosterVariant;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  children: string;
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
  minimumFontScale?: number;
}) {
  const scheme = useScheme();
  const reduceMotion = useReducedMotion();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion || !box) return;
    progress.value = 0;
    progress.value = withRepeat(
      withSequence(
        withTiming(1, { duration: PASS_MS, easing: Easing.inOut(Easing.quad) }),
        withDelay(PAUSE_MS, withTiming(0, { duration: 0 })),
      ),
      -1,
    );
  }, [reduceMotion, box, progress]);

  return (
    <View
      style={containerStyle}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== box?.width || height !== box?.height) setBox({ width, height });
      }}
    >
      <PosterText variant={variant} color={NAME_GOLD[scheme]} style={style} {...text}>
        {children}
      </PosterText>
      {box && !reduceMotion &&
        BANDS.map((band) => (
          <Band key={band.width} band={band} box={box} progress={progress}>
            <PosterText
              variant={variant}
              color={SHINE[scheme]}
              style={style}
              {...text}
              accessible={false}
              importantForAccessibility="no"
            >
              {children}
            </PosterText>
          </Band>
        ))}
    </View>
  );
}

/** One slanted window onto the lighter copy, sliding from left to right. */
function Band({
  band,
  box,
  progress,
  children,
}: {
  band: { width: number; opacity: number };
  box: { width: number; height: number };
  progress: SharedValue<number>;
  children: React.ReactNode;
}) {
  // Starts fully off the left edge and ends fully off the right, slant included.
  const reach = band.width + box.height;
  const window = useAnimatedStyle(() => ({
    transform: [{ translateX: -reach + progress.value * (box.width + reach * 2) }, { skewX: SLANT }],
  }));
  const copy = useAnimatedStyle(() => ({
    transform: [
      { translateX: reach - progress.value * (box.width + reach * 2) },
      { skewX: UNSLANT },
    ],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: 0,
          left: 0,
          width: band.width,
          height: box.height,
          overflow: 'hidden',
          opacity: band.opacity,
        },
        window,
      ]}
    >
      <Animated.View style={[{ width: box.width, height: box.height }, copy]}>{children}</Animated.View>
    </Animated.View>
  );
}

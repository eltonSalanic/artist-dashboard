import { useEffect, useState } from 'react';
import { View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  makeMutable,
  useAnimatedStyle,
  useReducedMotion,
  withRepeat,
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

/**
 * One beat: the shine crosses in the first `PASS` of it, then rests, so a
 * new pass starts every 1.5 seconds. The sparkles twinkle on the same beat.
 */
const CYCLE_MS = 1500;
const PASS = 0.6;
/** Sparkles per name: a few, so it glints rather than glitters. */
const SPARKLES = 3;
/** The shine's two bands: a soft wide one, and a bright narrow core. */
const BANDS = [
  { width: 34, opacity: 0.45 },
  { width: 12, opacity: 1 },
] as const;
const SLANT = '-20deg';
const UNSLANT = '20deg';

/**
 * A line of text in gold with a shine passing across it every 1.5 seconds and
 * a few tiny sparkles twinkling around it,
 * for a supporter's name. With `gold` false it is plain `PosterText` in
 * `color`, so a list can pass every name through it.
 *
 * No gradient library: the shine is the same text again in a lighter gold,
 * seen through a slanted window that slides across. The window is slanted
 * one way and the text inside it the other, so the copy lines up exactly
 * with the gold under it. The sparkles are small four-point stars in the
 * shine's colour. With Reduce Motion on the name is gold and still: no shine,
 * no sparkles.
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
  // Where the words themselves sit: a name in a wide row is narrower than its
  // box, and the sparkles belong around the words, not the empty space.
  const [ink, setInk] = useState<{ x: number; width: number; line: number } | null>(null);
  const animate = !reduceMotion && box !== null;
  useBeat(animate);

  return (
    <View
      style={containerStyle}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== box?.width || height !== box?.height) setBox({ width, height });
      }}
    >
      <PosterText
        variant={variant}
        color={NAME_GOLD[scheme]}
        style={style}
        {...text}
        onTextLayout={(e) => {
          const lines = e.nativeEvent.lines;
          if (lines.length === 0) return;
          const x = Math.min(...lines.map((l) => l.x));
          const width = Math.max(...lines.map((l) => l.x + l.width)) - x;
          const line = lines[0].height;
          if (x !== ink?.x || width !== ink?.width || line !== ink?.line) setInk({ x, width, line });
        }}
      >
        {children}
      </PosterText>
      {animate &&
        BANDS.map((band) => (
          <Band key={band.width} band={band} box={box} progress={beat}>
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
      {animate &&
        sparkleSpots(children).map((spot, i) => (
          <Sparkle
            key={i}
            spot={spot}
            box={{
              x: ink?.x ?? 0,
              width: ink?.width ?? box.width,
              height: box.height,
              line: ink?.line ?? box.height,
            }}
            color={SHINE[scheme]}
          />
        ))}
    </View>
  );
}

/**
 * The one clock every gold name runs on, 0 to 1 each beat, so a long list of
 * supporters costs one animation, not one per name (and they shine together).
 * It runs while at least one gold name is on screen.
 */
const beat = makeMutable(0);
let watchers = 0;

function useBeat(on: boolean) {
  useEffect(() => {
    if (!on) return;
    watchers += 1;
    if (watchers === 1) {
      beat.value = 0;
      beat.value = withRepeat(withTiming(1, { duration: CYCLE_MS, easing: Easing.linear }), -1);
    }
    return () => {
      watchers -= 1;
      if (watchers === 0) cancelAnimation(beat);
    };
  }, [on]);
}

/** Where the shine is: across in the first part of the beat, then resting off the right. */
function shineAt(t: number) {
  'worklet';
  const x = Math.min(1, t / PASS);
  // Ease in and out, like the quad it was.
  return x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x);
}

interface SparkleSpot {
  /** Where, as fractions of the name's box; may sit a little outside it. */
  x: number;
  y: number;
  /** When in the beat it twinkles, 0 to 1. */
  at: number;
  /** Its size, as a fraction of one line's height. */
  size: number;
}

/**
 * The sparkles' spots, picked from the name itself so they stay put between
 * renders and differ from name to name. Spread along the name, alternating
 * above and below its middle, each twinkling at its own moment in the beat.
 */
function sparkleSpots(text: string): SparkleSpot[] {
  let seed = 7;
  for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) >>> 0;
  const next = () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return (seed >>> 8) / 0xffffff;
  };
  return Array.from({ length: SPARKLES }, (_, i) => ({
    x: (i + 0.15 + next() * 0.7) / SPARKLES,
    // Just above the letters or just below them, never across them.
    y: i % 2 === 0 ? 0.02 + next() * 0.12 : 0.86 + next() * 0.1,
    at: (i / SPARKLES + next() * 0.15) % 1,
    size: 0.26 + next() * 0.12,
  }));
}

/** How long a sparkle is lit, as a share of the beat. */
const TWINKLE = 0.34;

/** A small four-point star that swells in, glints and fades on its beat. */
function Sparkle({
  spot,
  box,
  color,
}: {
  spot: SparkleSpot;
  /** The words' own extent across, and the line box's height. */
  box: { x: number; width: number; height: number; line: number };
  color: string;
}) {
  const size = Math.max(7, Math.round(box.line * spot.size));
  const style = useAnimatedStyle(() => {
    // How far into its twinkle, wrapping round the beat.
    const since = (beat.value - spot.at + 1) % 1;
    const p = since < TWINKLE ? since / TWINKLE : 1;
    const glow = p >= 1 ? 0 : Math.sin(p * Math.PI);
    return {
      opacity: glow,
      transform: [{ scale: 0.3 + glow * 0.7 }, { rotate: `${p * 90}deg` }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: box.x + spot.x * box.width - size / 2,
          top: spot.y * box.height - size / 2,
          width: size,
          height: size,
        },
        style,
      ]}
    >
      <Star size={size} color={color} />
    </Animated.View>
  );
}

/**
 * A four-point star: two thin rhombuses crossed, each a square turned to a
 * diamond and then squeezed, so the points come out sharp. Views only, so it
 * needs no font glyph or icon set.
 */
function Star({ size, color }: { size: number; color: string }) {
  const side = size / Math.SQRT2;
  const diamond = {
    position: 'absolute' as const,
    left: (size - side) / 2,
    top: (size - side) / 2,
    width: side,
    height: side,
    backgroundColor: color,
  };
  return (
    <View style={{ width: size, height: size }}>
      <View style={[diamond, { transform: [{ scaleX: 0.3 }, { rotate: '45deg' }] }]} />
      <View style={[diamond, { transform: [{ scaleY: 0.3 }, { rotate: '45deg' }] }]} />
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
    transform: [
      { translateX: -reach + shineAt(progress.value) * (box.width + reach * 2) },
      { skewX: SLANT },
    ],
  }));
  const copy = useAnimatedStyle(() => ({
    transform: [
      { translateX: reach - shineAt(progress.value) * (box.width + reach * 2) },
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

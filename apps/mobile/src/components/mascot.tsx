import { useEffect, useRef, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import LottieView, { type AnimationObject } from 'lottie-react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { MASCOT_LOTTIE, type MascotName, type MascotPose } from '../../assets/mascots/lottie';
import { MONTH_LETTERING, PHRASE_LETTERING } from '../../assets/mascots/lottie/lettering';
import { PROP_LOTTIE } from '../../assets/mascots/lottie/props';
import { useCrowned } from '@/features/billing/supporters';
import { useMascot } from '@/features/mascot/mascot-preference';
import { contrast, spacing, useScheme } from '@/theme';
import { PosterText } from './poster-text';

export type { MascotName, MascotPose };
/** The poses both characters have, so a screen can ask for one without knowing who. */
export type SharedPose = MascotPose<'dez'> & MascotPose<'bunz'>;

/**
 * Whether to draw in white: on the dark theme, or on `on` (the colour behind
 * the drawing, a band's colour block, say) when white reads better there.
 */
function useWhiteInk(on?: string): boolean {
  const dark = useScheme() === 'dark';
  return on ? contrast('#FFFFFF', on) > contrast('#080706', on) : dark;
}

/**
 * One of the Band Wall mascots, looping its hand-drawn boil.
 *
 * The animations are generated from the SVGs in `assets/mascots/src` by
 * `npm run mascots`. Height follows the animation's own aspect ratio, so a
 * caller only sets the width. With Reduce Motion on, it holds the first frame.
 *
 * The ink is near-black, so on the dark theme a pose plays its twin drawn in
 * white (`heroDark` for `hero`) when it has one.
 */
export function Mascot<N extends MascotName>({
  name,
  pose = 'hero' as MascotPose<N>,
  width = 160,
  playing = true,
  style,
  accessibilityLabel,
  on,
}: {
  name: N;
  pose?: MascotPose<N>;
  width?: number;
  /** False holds the first frame. */
  playing?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  /** The colour behind it, when that isn't the page's own (see `useWhiteInk`). */
  on?: string;
}) {
  const poses = MASCOT_LOTTIE[name] as Record<string, AnimationObject>;
  const dark = useWhiteInk(on) ? poses[`${String(pose)}Dark`] : undefined;
  return (
    <Boil
      source={dark ?? poses[pose as string]}
      width={width}
      playing={playing}
      style={style}
      accessibilityLabel={accessibilityLabel ?? `${name}, the Band Wall mascot`}
    />
  );
}

/** Lettering is drawn to one size; this keeps it that size on every screen. */
const LETTERING_SCALE = 0.9;
/**
 * The widest a line of lettering is shown: 1.4 times the mascot under it. Only
 * the longest lines ("NO REHEARSALS YET.") are scaled down to fit.
 */
const LETTERING_MAX = 252;
/** Every placement's mascot is this wide, so the figure is one size across screens. */
export const MASCOT_WIDTH = 180;

/**
 * "NOTHING IN <MONTH>." in the mascots' own hand lettering, drawn per month by
 * `npm run mascots` (`scripts/month-lettering.mjs`) to match the "NO GIGS YET."
 * in the `empty` pose. `month` is 0 for January.
 */
export function MonthLettering({ month, monthName }: { month: number; monthName: string }) {
  return <Lettering pair={MONTH_LETTERING[month]} label={`Nothing in ${monthName}.`} />;
}

/** One of the other lines `scripts/month-lettering.mjs` letters, like "NOTHING FOR YOU.". */
export function PhraseLettering({
  phrase,
  label,
  on,
  scale,
}: {
  phrase: keyof typeof PHRASE_LETTERING;
  /** For the screen reader, which can't read the drawing. */
  label: string;
  /** The colour behind it, when that isn't the page's own. */
  on?: string;
  /** Smaller than usual, for a screen that's short of room (1 is the usual size). */
  scale?: number;
}) {
  return <Lettering pair={PHRASE_LETTERING[phrase]} label={label} on={on} scale={scale} />;
}

function Lettering({
  pair,
  label,
  on,
  scale = 1,
}: {
  pair: readonly [unknown, unknown];
  label: string;
  on?: string;
  scale?: number;
}) {
  const [light, dark] = pair as unknown as [AnimationObject, AnimationObject];
  const source = useWhiteInk(on) ? dark : light;
  return (
    <Boil
      source={source}
      width={Math.min(source.w * LETTERING_SCALE, LETTERING_MAX) * scale}
      accessibilityRole="header"
      accessibilityLabel={label}
    />
  );
}

/**
 * Plays a boiling drawing on loop. Height follows the animation's own aspect
 * ratio. With Reduce Motion on, or `playing` false, it holds the first frame.
 */
function Boil({
  source,
  width,
  playing = true,
  style,
  accessibilityRole = 'image',
  accessibilityLabel,
}: {
  source: AnimationObject;
  width: number;
  playing?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityRole?: 'image' | 'header';
  accessibilityLabel: string;
}) {
  const ref = useRef<LottieView>(null);
  const reduceMotion = useReducedMotion();
  const animate = playing && !reduceMotion;
  const height = (width * source.h) / source.w;

  useEffect(() => {
    if (animate) ref.current?.play();
    else ref.current?.reset(); // back to the first frame, stopped
  }, [animate, source]);

  // LottieView takes no accessibility props, so the wrapper carries them.
  return (
    <View
      accessible
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      style={[{ width, height }, style]}
    >
      <LottieView
        ref={ref}
        source={source}
        autoPlay={animate}
        loop
        resizeMode="contain"
        style={{ width, height }}
      />
    </View>
  );
}

/**
 * Where the crown sits on each pose: the middle of its bottom edge and its
 * width, in the pose's own canvas units (measured off the drawings). A pose
 * with no entry (lettering over the head, a tiny icon) goes without.
 */
const CROWN_SPOTS: Record<MascotName, Partial<Record<string, { x: number; y: number; w: number }>>> = {
  dez: {
    hero: { x: 200, y: 140, w: 96 },
    sad: { x: 207, y: 150, w: 88 },
    celebrate: { x: 200, y: 118, w: 66 },
    celebrateBare: { x: 200, y: 118, w: 66 },
    emptyBare: { x: 177, y: 54, w: 58 },
    nudgeBare: { x: 155, y: 95, w: 58 },
  },
  bunz: {
    hero: { x: 200, y: 96, w: 84 },
    sad: { x: 200, y: 106, w: 80 },
    celebrate: { x: 202, y: 92, w: 60 },
    celebrateBare: { x: 202, y: 92, w: 60 },
    emptyBare: { x: 190, y: 54, w: 56 },
    nudgeBare: { x: 172, y: 70, w: 56 },
  },
};

/**
 * The mascot this phone picked on the You tab (dez until it picks). Screens
 * render this rather than `Mascot`, so a change of mind shows everywhere.
 *
 * A supporter sees it wearing a crown (only on their own phone: nobody else
 * sees your mascot). `crown` forces it on or off, for the Support sheet.
 */
export function MyMascot({
  pose,
  crown,
  ...rest
}: { pose: SharedPose; crown?: boolean } & Omit<Parameters<typeof Mascot>[0], 'name' | 'pose'>) {
  const { mascot } = useMascot();
  const crowned = useCrowned();
  const spot = CROWN_SPOTS[mascot][pose as string];
  const figure = <Mascot name={mascot} pose={pose} {...rest} />;
  if (!(crown ?? crowned) || !spot) return figure;

  const width = rest.width ?? 160;
  const canvas = (MASCOT_LOTTIE[mascot] as Record<string, AnimationObject>)[pose as string];
  return (
    <View style={rest.style}>
      <Mascot name={mascot} pose={pose} {...rest} style={undefined} />
      <Crown spot={spot} scale={width / canvas.w} on={rest.on} />
    </View>
  );
}

/** The supporter's crown, perched on the head at `spot`, a little askew. */
export function Crown({
  spot,
  scale,
  on,
}: {
  spot: { x: number; y: number; w: number };
  scale: number;
  on?: string;
}) {
  const source = (useWhiteInk(on) ? PROP_LOTTIE.crownDark : PROP_LOTTIE.crown) as AnimationObject;
  const width = spot.w * scale;
  const height = (width * source.h) / source.w;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: spot.x * scale - width / 2,
        // Sits a little into the head, the way a crown does.
        top: spot.y * scale - height * 0.88,
        transform: [{ rotate: '-8deg' }],
      }}
    >
      <Boil source={source} width={width} accessibilityLabel="Crown" />
    </View>
  );
}

/**
 * The mascot's block on a screen that has something to say: the line in its
 * hand lettering, the phone's mascot under it, and a plain line below. Fills
 * the room it's given and sits in the middle, the way the calendar's empty
 * month does, so every placement has the same sizes and gaps.
 */
export function MascotMessage({
  phrase,
  label,
  pose = 'emptyBare',
  body,
  color,
  children,
}: {
  phrase: keyof typeof PHRASE_LETTERING;
  /** What the lettering says, for the screen reader. */
  label: string;
  pose?: SharedPose;
  body?: string;
  /** The body line's colour. */
  color: string;
  /** Under the body line: a retry button, say. */
  children?: ReactNode;
}) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', gap: spacing.sm, paddingBottom: spacing.xl }}>
      <View style={{ alignSelf: 'center', alignItems: 'center', gap: spacing.md }}>
        <PhraseLettering phrase={phrase} label={label} />
        <MyMascot pose={pose} width={MASCOT_WIDTH} />
      </View>
      {body !== undefined && (
        <PosterText variant="body" color={color} style={{ textAlign: 'center' }}>
          {body}
        </PosterText>
      )}
      {children}
    </View>
  );
}

/** The logo lockups each character has, drawn for a light page and a dark one. */
type Lockup = 'tagged' | 'leaningMark' | 'leaningWordmark';

/**
 * The Band Wall logo with the phone's mascot in it, like `leaningWordmark`
 * (the mascot leaning on "band wall"). Takes the dark-page drawing on the dark
 * theme, or on `on` when that colour wants white ink.
 */
export function MascotLockup({
  lockup,
  width,
  on,
  style,
}: {
  lockup: Lockup;
  width: number;
  on?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { mascot } = useMascot();
  const lockups = MASCOT_LOTTIE[mascot] as Record<string, AnimationObject>;
  const source = lockups[`${lockup}${useWhiteInk(on) ? 'Dark' : 'Light'}`];
  return <Boil source={source} width={width} style={style} accessibilityLabel="Band Wall" />;
}

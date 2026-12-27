import { Children, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type ScrollView,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import {
  posterRadius,
  radius,
  spacing,
  useShadows,
  useThemeColors,
  type WidgetInk,
} from '@/theme';
import { BandTag } from './detail-poster';

/*
 * The "tiles" detail layout: a slim band in the widget's colour naming the
 * item, a grid of fact tiles under it (one fact each, the value set large so
 * the screen scans like a dashboard), the longer sections as cards, and the
 * screen's main actions in a capsule at the bottom, in reach of a thumb.
 */

/** Room the capsule takes at the foot of the scroll, so it never covers the last card. */
export const CAPSULE_ROOM = 56 + spacing.sm * 2;

/**
 * The top of the screen: the band, the kind, the title, on one compact block
 * in the widget's colour. The block is what ties the screen to the widget card
 * or calendar block it was opened from; the facts it used to carry moved into
 * the tiles below.
 */
export function DetailHeader({
  boardId,
  ink,
  label,
  aside,
  title,
  done = false,
}: {
  boardId: string;
  ink: WidgetInk;
  label: string;
  /** A second word after the kind: "Archived". */
  aside?: string | null;
  title: string;
  /** Finished: struck through, still legible. */
  done?: boolean;
}) {
  const shadows = useShadows();
  return (
    <View
      style={{
        backgroundColor: ink.bg,
        borderRadius: posterRadius.block,
        borderCurve: 'continuous',
        paddingHorizontal: spacing.md,
        paddingTop: spacing.md - 2,
        paddingBottom: spacing.md,
        gap: spacing.sm + 2,
        boxShadow: ink.plain ? shadows.card : shadows.edge,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          columnGap: spacing.sm,
          rowGap: spacing.xs,
        }}
      >
        <PosterText variant="label" color={ink.ink}>
          {label.toUpperCase()}
        </PosterText>
        {aside ? (
          <PosterText variant="label" color={ink.soft}>
            {`· ${aside.toUpperCase()}`}
          </PosterText>
        ) : null}
        <View style={{ flex: 1 }} />
        <BandTag boardId={boardId} ink={ink} />
      </View>
      <PosterText
        variant="title"
        color={ink.ink}
        accessibilityRole="header"
        style={[
          { fontSize: 24, lineHeight: 29, letterSpacing: -0.6 },
          done ? { textDecorationLine: 'line-through', opacity: 0.7 } : null,
        ]}
      >
        {title}
      </PosterText>
    </View>
  );
}

/** A tile's caption: the poster label a size up, so it reads as the tile's title. */
const TILE_LABEL = { fontSize: 13, lineHeight: 17 } as const;

type TileProps = {
  ink: WidgetInk;
  label: string;
  /** The fact, set large. Empty facts pass `empty` and say so in words. */
  value: string;
  /** One quieter line under the value: "In 4 days", "until 11 PM". */
  sub?: string | null;
  /** Something drawn before the value: a status's colour dot. */
  lead?: ReactNode;
  /** The value reads as missing ("No date"): muted rather than inked. */
  empty?: boolean;
  /** The sub line is a warning (overdue). */
  alert?: boolean;
  /** Both columns. A lone tile at the end of a row takes both anyway. */
  wide?: boolean;
  onPress?: () => void;
  /** The press opens a choice (a sheet), not a place: an up-down chevron. */
  picker?: boolean;
  accessibilityHint?: string;
  /** For a tile that holds a control instead of a value (the reminder picker). */
  children?: ReactNode;
  /** A form field that must be filled: a red asterisk after the label. */
  required?: boolean;
  /** A form field a save found missing: a red outline. */
  invalid?: boolean;
  /**
   * A small control in the label row's corner, where a tappable tile's
   * chevron sits: a date tile's clear button, kept off the value's line so
   * the system's date pill has the tile's whole width.
   */
  corner?: ReactNode;
};

/**
 * One fact as a small solid card: a small caps label, then the value large.
 * Tappable tiles carry a chevron in the corner and open what changes the fact
 * (the status sheet) or show more of it.
 */
export function FactTile({
  ink,
  label,
  value,
  sub,
  lead,
  empty = false,
  alert = false,
  onPress,
  picker = false,
  accessibilityHint,
  children,
  required = false,
  invalid = false,
  corner,
}: TileProps) {
  const colors = useThemeColors();
  const shadows = useShadows();

  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <PosterText
          variant="label"
          color={colors.mutedForeground}
          numberOfLines={1}
          style={[TILE_LABEL, { flex: 1 }]}
        >
          {label.toUpperCase()}
          {required && (
            <PosterText
              variant="label"
              color={colors.destructive}
              accessible={false}
              style={TILE_LABEL}
            >
              {' *'}
            </PosterText>
          )}
        </PosterText>
        {corner}
        {onPress && (
          <Icon
            name={
              picker
                ? { sf: 'chevron.up.chevron.down', md: 'unfold-more' }
                : { sf: 'chevron.right', md: 'chevron-right' }
            }
            size={12}
            color={colors.mutedForeground}
          />
        )}
      </View>
      {children ?? (
        <View style={{ gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 }}>
            {lead}
            <PosterText
              variant="title"
              color={empty ? colors.mutedForeground : colors.foreground}
              numberOfLines={3}
              style={{ flexShrink: 1 }}
            >
              {value}
            </PosterText>
          </View>
          {sub ? (
            <PosterText
              variant="cardMeta"
              color={alert ? colors.destructive : colors.mutedForeground}
              numberOfLines={2}
            >
              {sub}
            </PosterText>
          ) : null}
        </View>
      )}
    </>
  );

  const style = {
    flex: 1,
    gap: spacing.sm + 2,
    padding: spacing.md - 2,
    minHeight: 96,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderCurve: 'continuous' as const,
    boxShadow: shadows.card,
    // Always there, transparent, so an error outline doesn't shift the tile.
    borderWidth: 1.5,
    borderColor: invalid ? colors.destructive : 'transparent',
  };

  if (children) return <View style={style}>{body}</View>;

  const spoken = [label, value, sub].filter(Boolean).join(', ');
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={spoken} style={style}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
    >
      {body}
    </Pressable>
  );
}

/**
 * Two columns of tiles. A `wide` tile takes a row to itself, and so does a
 * tile left over at the end of a run. At the largest text sizes the grid
 * becomes one column, so a value never has to squeeze into half a phone.
 * Children that render nothing (`false`, `null`) are skipped.
 */
/**
 * Whether a tile takes the whole row. A form's `DateTile` decides its own
 * default (a date and time is two system pills wide, too wide for a half
 * tile), so its `mode` counts here when it doesn't say `wide` itself.
 */
function isWide(tile: ReactElement<TileProps>): boolean {
  const props = tile.props as TileProps & { mode?: 'date' | 'datetime' };
  return props.wide ?? props.mode === 'datetime';
}

export function FactGrid({ children }: { children: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  const single = fontScale >= 1.6;
  const tiles = Children.toArray(children).filter(isValidElement) as ReactElement<TileProps>[];

  const rows: ReactElement<TileProps>[][] = [];
  let pending: ReactElement<TileProps> | null = null;
  for (const tile of tiles) {
    if (single || isWide(tile)) {
      if (pending) rows.push([pending]);
      pending = null;
      rows.push([tile]);
    } else if (pending) {
      rows.push([pending, tile]);
      pending = null;
    } else {
      pending = tile;
    }
  }
  if (pending) rows.push([pending]);

  return (
    <View style={{ gap: spacing.sm + 2 }}>
      {rows.map((row, index) => (
        <View key={index} style={{ flexDirection: 'row', gap: spacing.sm + 2 }}>
          {row}
        </View>
      ))}
    </View>
  );
}

export type CapsuleAction = {
  key: string;
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/**
 * The screen's main actions, in a capsule floating at the bottom: the first is
 * the one the screen is for, filled in the widget's colour; the rest sit
 * beside it as toolbar buttons, a symbol over a word.
 *
 * Solid, not glass: no glass view ships in this build (it would need a native
 * module), and a hand-made blur reads as a fake. It sits above the tab bar or
 * the home indicator — the native safe area knows both — and steps aside while
 * the keyboard is up, so it never sits over the comment being typed.
 */
export function ActionCapsule({ ink, actions }: { ink: WidgetInk; actions: CapsuleAction[] }) {
  const colors = useThemeColors();
  const shadows = useShadows();
  const keyboard = useKeyboardShown();
  if (actions.length === 0 || keyboard) return null;

  const [primary, ...rest] = actions;
  const fill = ink.plain ? colors.foreground : ink.bg;
  const onFill = ink.plain ? colors.background : ink.ink;

  return (
    <SafeAreaView
      edges={['bottom']}
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', alignItems: 'center' }]}
    >
      <View
        accessibilityRole="toolbar"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs,
          maxWidth: '92%',
          marginBottom: spacing.sm,
          padding: 6,
          borderRadius: radius.full,
          backgroundColor: colors.card,
          boxShadow: shadows.overlay,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={primary.accessibilityLabel ?? primary.label}
          accessibilityHint={primary.accessibilityHint}
          accessibilityState={{ disabled: primary.disabled }}
          disabled={primary.disabled}
          onPress={primary.onPress}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs + 2,
            height: 44,
            paddingHorizontal: spacing.md,
            borderRadius: radius.full,
            backgroundColor: fill,
            flexShrink: 1,
            opacity: primary.disabled ? 0.5 : pressed ? 0.75 : 1,
          })}
        >
          <Icon name={primary.icon} size={16} color={onFill} />
          <PosterText
            variant="chip"
            color={onFill}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            style={{ flexShrink: 1 }}
          >
            {primary.label}
          </PosterText>
        </Pressable>
        {rest.map((action) => (
          <Pressable
            key={action.key}
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel ?? action.label}
            accessibilityHint={action.accessibilityHint}
            accessibilityState={{ disabled: action.disabled }}
            disabled={action.disabled}
            onPress={action.onPress}
            style={({ pressed }) => ({
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              minWidth: 60,
              height: 44,
              paddingHorizontal: spacing.xs + 2,
              borderRadius: radius.full,
              backgroundColor: pressed ? colors.muted : 'transparent',
              opacity: action.disabled ? 0.5 : 1,
            })}
          >
            <Icon name={action.icon} size={18} color={colors.foreground} />
            <PosterText
              variant="meta"
              color={colors.foreground}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              style={{ fontSize: 11, lineHeight: 13 }}
            >
              {action.label}
            </PosterText>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

/** True while the software keyboard is up (iOS reports it before it moves). */
function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const ios = process.env.EXPO_OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () =>
      setShown(true),
    );
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setShown(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}

/**
 * Named places on a detail screen's scroll, so a capsule button can bring a
 * section into view. Wrap a direct child of the scroll's content in
 * `<ScrollAnchor {...anchor(key)}>`; `scrollTo(key)` scrolls it to just under
 * the bar, then rings it for a moment so the eye lands on the right card.
 */
export function useScrollAnchors<K extends string>() {
  const scroll = useRef<ScrollView>(null);
  const ys = useRef<Partial<Record<K, number>>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // `n` counts jumps, so a second tap on the same button rings it again.
  const [lit, setLit] = useState<{ key: K | null; n: number }>({ key: null, n: 0 });
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return {
    scroll,
    anchor: (key: K) => ({
      onLayout: (event: LayoutChangeEvent) => {
        ys.current[key] = event.nativeEvent.layout.y;
      },
      litAt: lit.key === key ? lit.n : 0,
    }),
    scrollTo: (key: K) => {
      const y = ys.current[key];
      if (y === undefined) return;
      scroll.current?.scrollTo({ y: Math.max(0, y - spacing.sm), animated: true });
      // Ring it once the scroll has (about) landed, not while it is moving.
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setLit((prev) => ({ key, n: prev.n + 1 })), SCROLL_SETTLE_MS);
    },
  };
}

/** About how long an animated `scrollTo` takes on iOS and Android. */
const SCROLL_SETTLE_MS = 350;
/** How long the ring stays before it fades. */
const RING_HOLD_MS = 900;

/**
 * A section `scrollTo` can jump to. After a jump it draws a ring in the
 * widget's colour around the card, holds it, and fades it out. With Reduce
 * Motion on, the ring appears and goes without the fade.
 */
export function ScrollAnchor({
  ink,
  litAt,
  onLayout,
  children,
}: {
  ink: WidgetInk;
  litAt: number;
  onLayout: (event: LayoutChangeEvent) => void;
  children: ReactNode;
}) {
  const colors = useThemeColors();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(0);
  const [still, setStill] = useState(false);
  // A plain (uncoloured) widget's block is the card colour, which would not show.
  const ring = ink.plain ? colors.primary : ink.bg;

  useEffect(() => {
    if (litAt === 0) return;
    if (reduceMotion) {
      setStill(true);
      const done = setTimeout(() => setStill(false), RING_HOLD_MS + 600);
      return () => clearTimeout(done);
    }
    opacity.value = withSequence(
      withTiming(1, { duration: 180 }),
      withDelay(RING_HOLD_MS, withTiming(0, { duration: 600 })),
    );
  }, [litAt, reduceMotion, opacity]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View onLayout={onLayout}>
      {children}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            margin: -3,
            borderWidth: 3,
            borderColor: ring,
            borderRadius: radius.lg + 3,
            borderCurve: 'continuous',
          },
          reduceMotion ? { opacity: still ? 1 : 0 } : fade,
        ]}
      />
    </View>
  );
}

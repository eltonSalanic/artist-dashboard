import type { HexColor } from 'react-native-android-widget';
import type { HomeWidgetModel, WidgetPalette } from '../model';

/**
 * Android reads colours with `Color.parseColor`, which wants `#AARRGGBB`; the
 * model's translucent inks are CSS-style `#RRGGBBAA`. Every colour handed to a
 * widget goes through here.
 */
export function c(hex: string): HexColor {
  if (/^#[0-9a-f]{8}$/i.test(hex)) return `#${hex.slice(7, 9)}${hex.slice(1, 7)}` as HexColor;
  return hex as HexColor;
}

export type Scheme = 'light' | 'dark';

export function paletteOf(model: HomeWidgetModel, scheme: Scheme): WidgetPalette {
  return model.theme[scheme];
}

/** Figtree weights, by the file names the config plugin copied into assets. */
export const F = {
  black: 'Figtree_900Black',
  heavy: 'Figtree_800ExtraBold',
  bold: 'Figtree_700Bold',
  semi: 'Figtree_600SemiBold',
} as const;

/** Corner radius that matches the launcher's own widget rounding. */
export const RADIUS = 24;

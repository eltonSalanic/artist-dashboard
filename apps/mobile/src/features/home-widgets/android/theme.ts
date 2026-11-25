import type { HexColor } from 'react-native-android-widget';
import type { HomeWidgetModel, WidgetPalette } from '../model';

/**
 * A model colour as the widget library's type. The model's translucent inks
 * are CSS-style `#RRGGBBAA`, which the library itself reorders into Android's
 * `#AARRGGBB` (`convertColor`), so this only narrows the type; reordering
 * here as well made every soft label vanish on the light blocks.
 */
export function c(hex: string): HexColor {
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

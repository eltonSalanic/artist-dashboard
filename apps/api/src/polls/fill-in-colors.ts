import {
  BOARD_PALETTE_COLORS,
  SURFACE_TOKENS,
  oklchToHex,
  resolveBoardTheme,
  type ColorScheme,
} from '@artist/shared';

/** What the fill-in page and its preview are painted with. */
export interface FillInColors {
  /** The band's own colour, and what is written on it. */
  band: string;
  onBand: string;
  background: string;
  foreground: string;
  card: string;
  muted: string;
  mutedForeground: string;
  primary: string;
  primaryForeground: string;
  destructive: string;
}

/** The app's page colours, led by the first colour of the band's palette. */
export function fillInColors(
  theme: unknown,
  scheme: ColorScheme,
): FillInColors {
  const { palette } = resolveBoardTheme(theme);
  const lead = BOARD_PALETTE_COLORS[palette][scheme].c1;
  const page = SURFACE_TOKENS[scheme];
  return {
    band: oklchToHex(lead.bg),
    onBand: oklchToHex(lead.fg),
    background: oklchToHex(page.background),
    foreground: oklchToHex(page.foreground),
    card: oklchToHex(page.card),
    muted: oklchToHex(page.muted),
    mutedForeground: oklchToHex(page.mutedForeground),
    primary: oklchToHex(page.primary),
    primaryForeground: oklchToHex(page.primaryForeground),
    destructive: oklchToHex(page.destructive),
  };
}

/**
 * Every mascot picture a widget can show, by `<name>-<pose>-<ink|light>`:
 * `ink` is drawn in the mascot's own black (for light blocks), `light` in a
 * cream ink (for dark ones). Rendered from assets/mascots/src, first frame.
 */
export const MASCOT_IMAGES = {
  'dez-peek-ink': require('../../../assets/mascots/widget/dez-peek-ink.png'),
  'dez-peek-light': require('../../../assets/mascots/widget/dez-peek-light.png'),
  'dez-side-ink': require('../../../assets/mascots/widget/dez-side-ink.png'),
  'dez-side-light': require('../../../assets/mascots/widget/dez-side-light.png'),
  'dez-hero-ink': require('../../../assets/mascots/widget/dez-hero-ink.png'),
  'dez-hero-light': require('../../../assets/mascots/widget/dez-hero-light.png'),
  'dez-sad-ink': require('../../../assets/mascots/widget/dez-sad-ink.png'),
  'dez-sad-light': require('../../../assets/mascots/widget/dez-sad-light.png'),
  'bunz-peek-ink': require('../../../assets/mascots/widget/bunz-peek-ink.png'),
  'bunz-peek-light': require('../../../assets/mascots/widget/bunz-peek-light.png'),
  'bunz-side-ink': require('../../../assets/mascots/widget/bunz-side-ink.png'),
  'bunz-side-light': require('../../../assets/mascots/widget/bunz-side-light.png'),
  'bunz-hero-ink': require('../../../assets/mascots/widget/bunz-hero-ink.png'),
  'bunz-hero-light': require('../../../assets/mascots/widget/bunz-hero-light.png'),
  'bunz-sad-ink': require('../../../assets/mascots/widget/bunz-sad-ink.png'),
  'bunz-sad-light': require('../../../assets/mascots/widget/bunz-sad-light.png'),
} as const;

export type MascotImageKey = keyof typeof MASCOT_IMAGES;

/** Width ÷ height of each picture, so a widget can size it without loading it. */
export const MASCOT_RATIO: Record<string, number> = {
  'dez-peek': 240 / 175, 'dez-side': 152 / 240, 'dez-hero': 158 / 300, 'dez-sad': 143 / 300,
  'bunz-peek': 240 / 102, 'bunz-side': 201 / 240, 'bunz-hero': 213 / 287, 'bunz-sad': 180 / 280,
};

'use no memo';
// Not React components: the widget library calls these to build a tree.
import { FlexWidget, ImageWidget, OverlapWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { MASCOT_IMAGES, MASCOT_RATIO, type MascotImageKey } from '../mascot-images';

/** Room the widget keeps free on its right edge for the mascot. */
export const MASCOT_LANE = 56;

/**
 * Lays the band's mascot in the lane the widget kept free on its right (the
 * widget is drawn with `reserveRight = MASCOT_LANE`), so it never covers
 * text: a head peeking up from the bottom edge, or the figure standing.
 */
export function withMascot(model: HomeWidgetModel, view: React.JSX.Element, dark: boolean, big: boolean) {
  const mm = model.mascot;
  if (!mm || mm.style === 'off') return view;
  const pose = mm.style === 'peek' ? 'peek' : 'hero';
  const key = `${mm.name}-${pose}-${dark ? 'light' : 'ink'}` as MascotImageKey;
  const ratio = MASCOT_RATIO[`${mm.name}-${pose}`] ?? 1;
  // Bunz's pigtails make her read bigger than Dez at the same height.
  const scale = mm.name === 'bunz' ? 0.85 : 1;
  const w = Math.round(pose === 'peek' ? (MASCOT_LANE + 6) * scale : 62 * ratio * scale);
  const h = Math.round(w / ratio);
  return (
    <OverlapWidget style={{ width: 'match_parent', height: 'match_parent' }}>
      {view}
      <FlexWidget
        style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'flex-end', paddingRight: 6, paddingBottom: pose === 'peek' ? 0 : 6 }}
      >
        <ImageWidget image={MASCOT_IMAGES[key]} imageWidth={w} imageHeight={h} />
      </FlexWidget>
    </OverlapWidget>
  );
}

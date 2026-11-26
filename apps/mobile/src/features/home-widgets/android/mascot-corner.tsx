'use no memo';
// Not React components: the widget library calls these to build a tree.
import { FlexWidget, ImageWidget, OverlapWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { MASCOT_IMAGES, MASCOT_RATIO, type MascotImageKey } from '../mascot-images';

/**
 * Lays the band's mascot over a widget's corner (see MascotStyle): its head
 * peeking up from the bottom edge, leaning in from the right edge, or standing
 * in the corner. The pictures are already cut where the edge is, so they only
 * need placing flush against it.
 */
export function withMascot(model: HomeWidgetModel, view: React.JSX.Element, dark: boolean, big: boolean) {
  const mm = model.mascot;
  if (!mm || mm.style === 'off') return view;
  const pose = mm.style === 'stand' ? 'hero' : mm.style;
  const key = `${mm.name}-${pose}-${dark ? 'light' : 'ink'}` as MascotImageKey;
  const ratio = MASCOT_RATIO[`${mm.name}-${pose}`] ?? 1;
  let h = big ? 92 : 64;
  let right = 6;
  let bottom = 0;
  if (mm.style === 'peek') {
    h = (big ? 64 : 46) / (mm.name === 'bunz' ? 1.5 : 1);
    right = 6;
  } else if (mm.style === 'side') {
    h = big ? 84 : 62;
    right = 0;
    bottom = big ? 36 : 14;
  } else {
    bottom = 2;
  }
  const w = Math.round(h * ratio);
  return (
    <OverlapWidget style={{ width: 'match_parent', height: 'match_parent' }}>
      {view}
      <FlexWidget
        style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'flex-end', paddingRight: right, paddingBottom: bottom }}
      >
        <ImageWidget image={MASCOT_IMAGES[key]} imageWidth={w} imageHeight={Math.round(h)} />
      </FlexWidget>
    </OverlapWidget>
  );
}

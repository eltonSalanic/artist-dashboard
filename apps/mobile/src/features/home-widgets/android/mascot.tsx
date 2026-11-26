'use no memo';
// Widgets are not React components: the library calls them to build a tree,
// so the React Compiler's memo hooks must stay out.
import { FlexWidget, ImageWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { MASCOT_IMAGES, MASCOT_RATIO, type MascotImageKey } from '../mascot-images';
import { c, F, RADIUS, type Scheme } from './theme';

/** The band's mascot cheering or sulking at what's coming up. See ios/mascot.tsx. */
export function MascotAndroid({ model, scheme, width }: { model: HomeWidgetModel; scheme: Scheme; width: number; height: number }) {
  const p = model.theme[scheme];
  const b = p.c1;
  const mm = model.mascot;
  const mood = model.state === 'ready' ? mm.mood : { pose: 'sad' as const, line: 'Hey!', sub: model.stateMessage ?? 'Open Band Wall.' };
  const key = `${mm.name}-${mood.pose}-${b.dark ? 'light' : 'ink'}` as MascotImageKey;
  const ratio = MASCOT_RATIO[`${mm.name}-${mood.pose}`] ?? 0.6;
  const wide = width >= 250;
  // Bunz's pigtails make her read bigger than Dez at the same height.
  const h = Math.round((wide ? 132 : 100) * (mm.name === 'bunz' ? 0.82 : 1));
  const name = mm.name === 'bunz' ? 'BUNZ' : 'DEZ';
  const picture = <ImageWidget image={MASCOT_IMAGES[key]} imageWidth={Math.round(h * ratio)} imageHeight={h} />;
  const words = (
    <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between', marginLeft: wide ? 12 : 0 }}>
      <TextWidget text={`${name} SAYS`} style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft), letterSpacing: 0.08 }} />
      <FlexWidget style={{ flexDirection: 'column' }}>
        <TextWidget text={mood.line} maxLines={3} truncate="END" style={{ fontSize: wide ? 28 : 18, fontFamily: F.black, color: c(b.ink) }} />
        <TextWidget text={mood.sub} maxLines={2} truncate="END" style={{ fontSize: wide ? 14 : 11, fontFamily: F.semi, color: c(b.soft) }} />
      </FlexWidget>
    </FlexWidget>
  );
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: model.urls.app }}
      style={{ width: 'match_parent', height: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'row', alignItems: 'flex-end' }}
    >
      {wide ? [<FlexWidget key="p">{picture}</FlexWidget>, <FlexWidget key="w" style={{ flex: 1, height: 'match_parent' }}>{words}</FlexWidget>] : [<FlexWidget key="w" style={{ flex: 1, height: 'match_parent' }}>{words}</FlexWidget>, <FlexWidget key="p">{picture}</FlexWidget>]}
    </FlexWidget>
  );
}

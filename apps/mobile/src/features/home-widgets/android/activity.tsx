'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

const AVATAR_SLOTS = ['c1', 'c2', 'c3', 'c4'] as const;

/**
 * Activity on Android. One provider, resizable: narrow shows just the latest
 * thing a bandmate did, the default 4×2 adds the two before it on a line each
 * (iOS's medium), and taller lists up to six with round initials "avatars"
 * under a header block (iOS's large).
 */
export function ActivityAndroid({
  model,
  scheme,
  width,
  height,
  fewerRows = false,
}: {
  model: HomeWidgetModel;
  scheme: Scheme;
  width: number;
  height: number;
  /** Show fewer list rows on the large size, to free the corner for the mascot. */
  fewerRows?: boolean;
}) {
  const p = model.theme[scheme];
  const b = p[model.slots.activity];
  const items = model.activity;
  const wide = width >= 250;
  const tall = height >= 280;
  const open = { clickAction: 'OPEN_URI', clickActionData: { uri: model.urls.band } } as const;

  const label = (text: string, color: string) => (
    <TextWidget text={text} maxLines={1} style={{ fontSize: 11, fontFamily: F.heavy, color: c(color), letterSpacing: 0.08 }} />
  );

  if (model.state !== 'ready' || items.length === 0) {
    return (
      <FlexWidget
        {...open}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {label('ACTIVITY', b.soft)}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={model.stateMessage ?? 'All quiet so far'} maxLines={3} truncate="END" style={{ fontSize: 18, fontFamily: F.black, color: c(b.ink) }} />
          <TextWidget
            text={model.state === 'ready' ? `What ${model.bandName} does shows up here.` : model.bandName}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  const latest = items[0];

  if (!tall) {
    const rest = wide ? items.slice(1, 3) : [];
    return (
      <FlexWidget
        {...open}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
          {label('ACTIVITY', b.soft)}
          <TextWidget text={latest.ago} maxLines={1} style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft) }} />
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
          <TextWidget text={latest.actor} maxLines={1} truncate="END" style={{ fontSize: 13, fontFamily: F.heavy, color: c(b.accent) }} />
          <TextWidget text={latest.text} maxLines={2} truncate="END" style={{ fontSize: wide ? 18 : 16, fontFamily: F.black, color: c(b.ink) }} />
        </FlexWidget>
        {rest.length > 0 ? (
          <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
            {rest.map((a) => (
              <FlexWidget key={a.id} style={{ flexDirection: 'row', width: 'match_parent', alignItems: 'center', marginTop: 2 }}>
                <TextWidget text={a.actor} maxLines={1} style={{ fontSize: 12, fontFamily: F.heavy, color: c(b.ink), marginRight: 6 }} />
                <FlexWidget style={{ flex: 1 }}>
                  <TextWidget text={a.text} maxLines={1} truncate="END" style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }} />
                </FlexWidget>
                <TextWidget text={a.ago} maxLines={1} style={{ fontSize: 11, fontFamily: F.semi, color: c(b.soft), marginLeft: 6 }} />
              </FlexWidget>
            ))}
          </FlexWidget>
        ) : null}
      </FlexWidget>
    );
  }

  const avatarFor = (initials: string) => {
    let sum = 0;
    for (let i = 0; i < initials.length; i++) sum += initials.charCodeAt(i);
    return p[AVATAR_SLOTS[sum % AVATAR_SLOTS.length]];
  };

  return (
    <FlexWidget {...open} style={{ height: 'match_parent', width: 'match_parent', flexDirection: 'column' }}>
      <FlexWidget style={{ width: 'match_parent', backgroundColor: c(b.bg), borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS, padding: 16, flexDirection: 'column' }}>
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
          {label('ACTIVITY', b.soft)}
          <TextWidget text={model.bandName.toUpperCase()} maxLines={1} truncate="END" style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft) }} />
        </FlexWidget>
        <TextWidget
          text={`${latest.actor} · ${latest.ago}`}
          maxLines={1}
          truncate="END"
          style={{ fontSize: 13, fontFamily: F.heavy, color: c(b.accent), marginTop: 8 }}
        />
        <TextWidget text={latest.text} maxLines={2} truncate="END" style={{ fontSize: 20, fontFamily: F.black, color: c(b.ink) }} />
      </FlexWidget>
      <FlexWidget style={{ flex: 1, backgroundColor: c(p.canvas), borderBottomLeftRadius: RADIUS, borderBottomRightRadius: RADIUS, flexDirection: 'column', paddingHorizontal: 16, paddingTop: 8, width: 'match_parent' }}>
        {items.slice(1, fewerRows ? 5 : 7).map((a, i) => {
          const av = avatarFor(a.initials);
          return (
            <FlexWidget key={a.id} style={{ flexDirection: 'column', width: 'match_parent' }}>
              {i > 0 ? <FlexWidget style={{ height: 1, width: 'match_parent', backgroundColor: c(p.rule) }} /> : null}
              <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', paddingVertical: 6 }}>
                <FlexWidget style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c(av.bg), justifyContent: 'center', alignItems: 'center' }}>
                  <TextWidget text={a.initials} maxLines={1} style={{ fontSize: 11, fontFamily: F.black, color: c(av.ink) }} />
                </FlexWidget>
                <FlexWidget style={{ flex: 1, flexDirection: 'column', marginLeft: 10 }}>
                  <TextWidget text={a.actor} maxLines={1} truncate="END" style={{ fontSize: 13, fontFamily: F.heavy, color: c(p.ink) }} />
                  <TextWidget text={a.text} maxLines={1} truncate="END" style={{ fontSize: 12, fontFamily: F.semi, color: c(p.soft) }} />
                </FlexWidget>
                <TextWidget text={a.ago} maxLines={1} style={{ fontSize: 11, fontFamily: F.semi, color: c(p.soft), marginLeft: 8 }} />
              </FlexWidget>
            </FlexWidget>
          );
        })}
        {items.length === 1 ? (
          <TextWidget
            text="That's the latest. More shows up here as the band works."
            maxLines={2}
            style={{ fontSize: 13, fontFamily: F.semi, color: c(p.soft) }}
          />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}

'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

/**
 * Next show on Android. One provider, resizable: a 2×2 drop shows the
 * countdown poster, wider shows the venue beside it, taller lists the shows
 * after it (the same three layouts as iOS's small, medium and large).
 */
export function NextShowAndroid({
  model,
  scheme,
  width,
  height,
  reserveRight = 0,
  fewerRows = false,
}: {
  model: HomeWidgetModel;
  scheme: Scheme;
  width: number;
  height: number;
  /** Room kept free on the right for the mascot (see mascot-corner.tsx). */
  reserveRight?: number;
  /** Show one list row fewer on the large size, to free the corner for the mascot. */
  fewerRows?: boolean;
}) {
  const p = model.theme[scheme];
  const b = p[model.slots.shows];
  const show = model.nextShow;
  const wide = width >= 250;
  const tall = height >= 280;

  if (!show || model.state !== 'ready') {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.urls.app }}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        <TextWidget text="NEXT SHOW" style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft), letterSpacing: 0.08 }} />
        <TextWidget text={model.stateMessage ?? 'Nothing booked yet'} maxLines={3} style={{ fontSize: 18, fontFamily: F.black, color: c(b.ink) }} />
      </FlexWidget>
    );
  }

  const big = show.countdownUnit === '' ? 34 : wide ? 64 : 56;
  const countdown = (
    <FlexWidget style={{ flexDirection: 'column' }}>
      <TextWidget text={show.countdown} style={{ fontSize: big, fontFamily: F.black, color: c(b.accent), letterSpacing: -0.04 }} />
      {show.countdownUnit !== '' ? (
        <TextWidget text={show.countdownUnit} style={{ fontSize: Math.round(big * 0.24), fontFamily: F.black, color: c(b.ink), letterSpacing: 0.04 }} />
      ) : null}
    </FlexWidget>
  );

  const poster = (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: show.url }}
      style={{
        width: 'match_parent',
        height: tall ? 176 : 'match_parent',
        backgroundColor: c(b.bg),
        ...(tall ? { borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS } : { borderRadius: RADIUS }),
        padding: 16,
        paddingRight: tall ? 16 : 16 + reserveRight,
        flexDirection: wide ? 'row' : 'column',
        justifyContent: 'space-between',
      }}
    >
      {wide ? (
        [
          <FlexWidget key="l" style={{ flexDirection: 'column', justifyContent: 'space-between', height: 'match_parent', width: 112 }}>
            <TextWidget text="NEXT SHOW" style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft), letterSpacing: 0.08 }} />
            {countdown}
          </FlexWidget>,
          <FlexWidget key="r" style={{ flex: 1, flexDirection: 'column', justifyContent: 'space-between', height: 'match_parent', marginLeft: 12 }}>
            <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent', alignItems: 'center' }}>
              <TextWidget text={`${show.weekday} ${show.day} ${show.month}`} style={{ fontSize: 12, fontFamily: F.heavy, color: c(b.ink) }} />
              {show.status ? (
                <TextWidget
                  text={show.status.label}
                  style={{ fontSize: 11, fontFamily: F.bold, color: c(b.bg), backgroundColor: c(b.ink), borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 }}
                />
              ) : null}
            </FlexWidget>
            <FlexWidget style={{ flexDirection: 'column' }}>
              <TextWidget text={show.venue ?? show.title} maxLines={2} truncate="END" style={{ fontSize: 20, fontFamily: F.black, color: c(b.ink) }} />
              <TextWidget
                text={show.place ? `${show.time} · ${show.place}` : show.time}
                maxLines={1}
                truncate="END"
                style={{ fontSize: 13, fontFamily: F.semi, color: c(b.soft) }}
              />
            </FlexWidget>
          </FlexWidget>,
        ]
      ) : (
        [
          <TextWidget key="t" text="NEXT SHOW" style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft), letterSpacing: 0.08 }} />,
          <FlexWidget key="c">{countdown}</FlexWidget>,
          <FlexWidget key="v" style={{ flexDirection: 'column' }}>
            <TextWidget text={show.venue ?? show.title} maxLines={1} truncate="END" style={{ fontSize: 14, fontFamily: F.heavy, color: c(b.ink) }} />
            <TextWidget text={`${show.weekday} ${show.day} ${show.month} · ${show.time}`} maxLines={1} style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }} />
          </FlexWidget>,
        ]
      )}
    </FlexWidget>
  );

  if (!tall) return poster;

  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', flexDirection: 'column' }}>
      {poster}
      <FlexWidget style={{ flex: 1, backgroundColor: c(p.canvas), borderBottomLeftRadius: RADIUS, borderBottomRightRadius: RADIUS, flexDirection: 'column', padding: 16, paddingTop: 12, paddingRight: 16 + reserveRight, width: 'match_parent' }}>
        <TextWidget
          text={model.laterShows.length > 0 ? 'AFTER THAT' : 'NOTHING ELSE BOOKED YET'}
          style={{ fontSize: 11, fontFamily: F.heavy, color: c(p.soft), letterSpacing: 0.08, marginBottom: 6 }}
        />
        {model.laterShows.slice(0, fewerRows ? 2 : 3).map((later) => (
          <FlexWidget
            key={later.id}
            clickAction="OPEN_URI"
            clickActionData={{ uri: later.url }}
            style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', paddingVertical: 5 }}
          >
            <FlexWidget style={{ flexDirection: 'column', alignItems: 'center', width: 36 }}>
              <TextWidget text={later.weekday} style={{ fontSize: 10, fontFamily: F.heavy, color: c(p.soft) }} />
              <TextWidget text={later.day} style={{ fontSize: 20, fontFamily: F.black, color: c(p.ink) }} />
            </FlexWidget>
            <FlexWidget style={{ flex: 1, flexDirection: 'column', marginLeft: 12 }}>
              <TextWidget text={later.venue ?? later.title} maxLines={1} truncate="END" style={{ fontSize: 15, fontFamily: F.bold, color: c(p.ink) }} />
              <TextWidget
                text={later.place ? `${later.month} ${later.day} · ${later.place}` : `${later.month} ${later.day} · ${later.time}`}
                maxLines={1}
                truncate="END"
                style={{ fontSize: 12, fontFamily: F.semi, color: c(p.soft) }}
              />
            </FlexWidget>
            {later.status ? (
              <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c(later.status.color) }} />
            ) : null}
          </FlexWidget>
        ))}
      </FlexWidget>
    </FlexWidget>
  );
}

'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

/**
 * Band focus on Android: the pinned focus as a typographic poster on the
 * band's Focus colour. Dropped 4×1 it is one strip (quote mark, focus on a
 * line or two); taller, the focus gets the room to set big.
 */
export function BandFocusAndroid({
  model,
  scheme,
  width,
  height,
}: {
  model: HomeWidgetModel;
  scheme: Scheme;
  width: number;
  height: number;
}) {
  const p = model.theme[scheme];
  const b = p[model.slots.focus];
  const focus = model.focus;
  const strip = height < 130;
  const narrow = width < 250;
  const ready = model.state === 'ready';

  const root = {
    height: 'match_parent' as const,
    width: 'match_parent' as const,
    backgroundColor: c(b.bg),
    borderRadius: RADIUS,
    paddingHorizontal: 16,
    paddingVertical: strip ? 10 : 16,
  };
  const label = focus ? `FOCUS · ${focus.periodLabel.toUpperCase()}` : 'FOCUS';
  const caps = (text: string) => (
    <TextWidget text={text} maxLines={1} truncate="END" style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft), letterSpacing: 0.08 }} />
  );

  if (!ready || !focus) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.urls.band }}
        style={{ ...root, flexDirection: 'column', justifyContent: strip ? 'center' : 'space-between' }}
      >
        {caps('FOCUS')}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget
            text={ready ? 'No focus set' : model.stateMessage ?? 'Open Band Wall'}
            maxLines={strip ? 1 : 3}
            truncate="END"
            style={{ fontSize: strip ? 17 : 20, fontFamily: F.black, color: c(b.ink) }}
          />
          <TextWidget
            text={ready ? 'Pin one for the week, month or year in Band Wall.' : model.bandName}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  const quoteSize = strip ? 44 : narrow ? 48 : 72;
  const textSize = strip ? 17 : narrow ? 19 : 24;

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: model.urls.band }}
      style={{ ...root, flexDirection: 'row', alignItems: strip ? 'center' : 'flex-start' }}
    >
      <TextWidget
        text={'“'}
        style={{ fontSize: quoteSize, fontFamily: F.black, color: c(b.accent), marginRight: 8, marginTop: strip ? 8 : -4 }}
      />
      <FlexWidget
        style={{
          flex: 1,
          height: 'match_parent',
          flexDirection: 'column',
          justifyContent: strip ? 'center' : 'space-between',
        }}
      >
        {caps(label)}
        <TextWidget
          text={focus.text}
          maxLines={strip ? 2 : narrow ? 4 : 3}
          truncate="END"
          style={{ fontSize: textSize, fontFamily: F.black, color: c(b.ink), letterSpacing: -0.01 }}
        />
        {strip ? null : (
          <TextWidget
            text={`${model.bandName} · ${focus.periodLabel}`}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
          />
        )}
      </FlexWidget>
    </FlexWidget>
  );
}

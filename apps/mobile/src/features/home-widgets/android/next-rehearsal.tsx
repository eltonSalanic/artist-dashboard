'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

/**
 * Next rehearsal on Android. One provider, resizable: the 2×2 drop is the
 * countdown poster (iOS small; on the day the start time is the big number),
 * and wider puts the room and date beside it.
 */
export function NextRehearsalAndroid({
  model,
  scheme,
  width,
}: {
  model: HomeWidgetModel;
  scheme: Scheme;
  width: number;
  height: number;
}) {
  const p = model.theme[scheme];
  const b = p[model.slots.rehearsal];
  const r = model.nextRehearsal;
  const wide = width >= 250;
  const ready = model.state === 'ready';
  const label = <TextWidget text="REHEARSAL" maxLines={1} style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft), letterSpacing: 0.08 }} />;
  const shell = {
    height: 'match_parent' as const,
    width: 'match_parent' as const,
    backgroundColor: c(b.bg),
    borderRadius: RADIUS,
    padding: 16,
  };

  if (!r || !ready) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: ready ? model.urls.calendar : model.urls.app }}
        style={{ ...shell, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {label}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget
            text={ready ? 'None planned yet' : model.stateMessage ?? 'Open Band Wall'}
            maxLines={3}
            truncate="END"
            style={{ fontSize: 18, fontFamily: F.black, color: c(b.ink) }}
          />
          <TextWidget text={model.bandName} maxLines={1} truncate="END" style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }} />
        </FlexWidget>
      </FlexWidget>
    );
  }

  const today = r.days === 0;
  const size = today ? 32 : r.countdownUnit === '' ? 34 : wide ? 64 : 56;
  const hero = (
    <FlexWidget style={{ flexDirection: 'column' }}>
      {today ? <TextWidget text="TODAY" style={{ fontSize: 13, fontFamily: F.black, color: c(b.ink), letterSpacing: 0.04 }} /> : null}
      <TextWidget text={today ? r.time : r.countdown} maxLines={1} style={{ fontSize: size, fontFamily: F.black, color: c(b.accent), letterSpacing: -0.04 }} />
      {!today && r.countdownUnit !== '' ? (
        <TextWidget text={r.countdownUnit} style={{ fontSize: Math.round(size * 0.24), fontFamily: F.black, color: c(b.ink), letterSpacing: 0.04 }} />
      ) : null}
    </FlexWidget>
  );
  const where = (
    <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
      <TextWidget text={r.venue ?? r.title} maxLines={wide ? 2 : 1} truncate="END" style={{ fontSize: wide ? 20 : 14, fontFamily: wide ? F.black : F.heavy, color: c(b.ink) }} />
      <TextWidget
        text={today ? r.place ?? r.title : `${r.weekday} ${r.day} ${r.month} · ${r.time}`}
        maxLines={1}
        truncate="END"
        style={{ fontSize: wide ? 13 : 12, fontFamily: F.semi, color: c(b.soft) }}
      />
    </FlexWidget>
  );

  if (!wide) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: r.url }}
        style={{ ...shell, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {label}
        {hero}
        {where}
      </FlexWidget>
    );
  }

  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: r.url }} style={{ ...shell, flexDirection: 'row' }}>
      <FlexWidget style={{ width: 120, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between' }}>
        {label}
        {hero}
      </FlexWidget>
      <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between', marginLeft: 12 }}>
        <TextWidget text={r.dateLabel.toUpperCase()} maxLines={1} style={{ fontSize: 12, fontFamily: F.heavy, color: c(b.ink), letterSpacing: 0.04 }} />
        {where}
      </FlexWidget>
    </FlexWidget>
  );
}

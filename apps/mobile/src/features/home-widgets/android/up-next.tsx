'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { AgendaItem, HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

type Row = AgendaItem & { dayLabel: string; dayShort: string };

/** "TODAY · FRI 28", "FRI 28", or "THU · DEC 4" for a date further out. */
function dayHeading(label: string, short: string): string {
  if (label === 'Today' || label === 'Tomorrow') return `${label.toUpperCase()} · ${short}`;
  if (/\d/.test(label)) return `${short.split(' ')[0]} · ${label.toUpperCase()}`;
  return short;
}

/**
 * Up next on Android. One provider, resizable: narrow shows just the next
 * plan, the 4×2 drop puts the next plan beside the two or three after it
 * (iOS medium), and taller lists the rest by day under a header block (iOS
 * large).
 */
export function UpNextAndroid({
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
  const b = p[model.slots.agenda];
  const wide = width >= 250;
  const tall = height >= 280;
  const flat: Row[] = model.agenda.flatMap((day) =>
    day.items.map((item) => ({ ...item, dayLabel: day.label, dayShort: day.short })),
  );
  const next = flat[0];
  const label = (text: string, color: string) => (
    <TextWidget text={text} maxLines={1} style={{ fontSize: 11, fontFamily: F.heavy, color: c(color), letterSpacing: 0.08 }} />
  );

  if (!next || model.state !== 'ready') {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.state === 'ready' ? model.urls.calendar : model.urls.app }}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {label('UP NEXT', b.soft)}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={model.stateMessage ?? 'Nothing on the calendar'} maxLines={3} truncate="END" style={{ fontSize: 18, fontFamily: F.black, color: c(b.ink) }} />
          <TextWidget text={model.bandName} maxLines={1} truncate="END" style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }} />
        </FlexWidget>
      </FlexWidget>
    );
  }

  const whereLine = next.where ? `${next.time} · ${next.where}` : next.time;
  const poster = (titleSize: number) => (
    <FlexWidget style={{ flexDirection: 'column' }}>
      <TextWidget
        text={`${next.kindLabel.toUpperCase()} · ${next.dayLabel.toUpperCase()}`}
        maxLines={1}
        style={{ fontSize: 12, fontFamily: F.heavy, color: c(b.accent), letterSpacing: 0.06 }}
      />
      <TextWidget text={next.title} maxLines={2} truncate="END" style={{ fontSize: titleSize, fontFamily: F.black, color: c(b.ink) }} />
      <TextWidget text={whereLine} maxLines={1} truncate="END" style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }} />
    </FlexWidget>
  );

  if (!wide) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: next.url }}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {label('UP NEXT', b.soft)}
        {poster(18)}
      </FlexWidget>
    );
  }

  if (!tall) {
    const then = flat.slice(1, 4);
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: next.url }}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'row' }}
      >
        <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between' }}>
          {label('UP NEXT', b.soft)}
          {poster(19)}
        </FlexWidget>
        <FlexWidget style={{ width: 1, height: 'match_parent', backgroundColor: c(b.soft), marginHorizontal: 12 }} />
        <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column' }}>
          {label(then.length > 0 ? 'THEN' : 'AFTER THAT', b.soft)}
          {then.length === 0 ? (
            <TextWidget text="Nothing else planned yet" maxLines={2} style={{ fontSize: 14, fontFamily: F.bold, color: c(b.ink), marginTop: 6 }} />
          ) : null}
          {then.map((item) => (
            <FlexWidget
              key={item.id}
              clickAction="OPEN_URI"
              clickActionData={{ uri: item.url }}
              style={{ flexDirection: 'column', width: 'match_parent', marginTop: 6 }}
            >
              <TextWidget text={`${item.dayShort} · ${item.time}`} maxLines={1} style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft), letterSpacing: 0.04 }} />
              <TextWidget text={item.title} maxLines={1} truncate="END" style={{ fontSize: 14, fontFamily: F.bold, color: c(b.ink) }} />
            </FlexWidget>
          ))}
        </FlexWidget>
      </FlexWidget>
    );
  }

  // Tall: header block, then the rest by day on the canvas.
  let budget = Math.max(4, Math.floor((height - 150) / 42)) - (fewerRows ? 2 : 0);
  const rest: { label: string; short: string; items: Row[] }[] = [];
  for (const day of model.agenda) {
    const items = flat.filter((item, index) => index > 0 && item.dayShort === day.short);
    if (items.length === 0 || budget < 2) continue;
    const shown = items.slice(0, budget - 1);
    rest.push({ label: day.label, short: day.short, items: shown });
    budget -= shown.length + 1;
  }

  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', flexDirection: 'column' }}>
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: next.url }}
        style={{ width: 'match_parent', backgroundColor: c(b.bg), borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS, padding: 16, flexDirection: 'column' }}
      >
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
          {label('UP NEXT', b.soft)}
          {label(next.kindLabel.toUpperCase(), b.soft)}
        </FlexWidget>
        <TextWidget
          text={`${next.dayLabel} · ${next.time}`}
          maxLines={1}
          style={{ fontSize: 28, fontFamily: F.black, color: c(b.accent), letterSpacing: -0.02, marginTop: 4 }}
        />
        <TextWidget text={next.title} maxLines={1} truncate="END" style={{ fontSize: 20, fontFamily: F.black, color: c(b.ink) }} />
        {next.where ? (
          <TextWidget text={next.where} maxLines={1} truncate="END" style={{ fontSize: 13, fontFamily: F.semi, color: c(b.soft) }} />
        ) : null}
      </FlexWidget>
      <FlexWidget style={{ flex: 1, backgroundColor: c(p.canvas), borderBottomLeftRadius: RADIUS, borderBottomRightRadius: RADIUS, flexDirection: 'column', padding: 16, paddingTop: 12, width: 'match_parent' }}>
        {rest.length === 0 ? (
          <TextWidget text="NOTHING ELSE PLANNED YET" style={{ fontSize: 11, fontFamily: F.heavy, color: c(p.soft), letterSpacing: 0.08 }} />
        ) : null}
        {rest.map((day) => (
          <FlexWidget key={day.short} style={{ flexDirection: 'column', width: 'match_parent', marginBottom: 6 }}>
            <TextWidget
              text={dayHeading(day.label, day.short)}
              style={{ fontSize: 11, fontFamily: F.heavy, color: c(p.soft), letterSpacing: 0.08, marginBottom: 2 }}
            />
            {day.items.map((item) => (
              <FlexWidget
                key={item.id}
                clickAction="OPEN_URI"
                clickActionData={{ uri: item.url }}
                style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', paddingVertical: 4 }}
              >
                <TextWidget text={item.time} maxLines={1} style={{ width: 64, fontSize: 13, fontFamily: F.heavy, color: c(p.ink) }} />
                <FlexWidget style={{ flex: 1, flexDirection: 'column', marginLeft: 8 }}>
                  <TextWidget text={item.title} maxLines={1} truncate="END" style={{ fontSize: 15, fontFamily: F.bold, color: c(p.ink) }} />
                  <TextWidget
                    text={item.where ? `${item.kindLabel} · ${item.where}` : item.kindLabel}
                    maxLines={1}
                    truncate="END"
                    style={{ fontSize: 12, fontFamily: F.semi, color: c(p.soft) }}
                  />
                </FlexWidget>
              </FlexWidget>
            ))}
            <FlexWidget style={{ height: 1, width: 'match_parent', backgroundColor: c(p.rule), marginTop: 4 }} />
          </FlexWidget>
        ))}
      </FlexWidget>
    </FlexWidget>
  );
}

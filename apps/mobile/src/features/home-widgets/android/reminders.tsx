'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

/**
 * Reminders on Android. One provider, resizable: the 2×2 drop shows the next
 * reminder with its time as the big number (iOS small); wider puts the three
 * after it alongside (iOS medium), and taller simply lets that list run on.
 */
export function RemindersAndroid({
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
  const b = p[model.slots.reminders];
  const wide = width >= 250;
  const list = model.reminders;
  const first = list[0];

  const label = (text: string, color: string) => (
    <TextWidget text={text} maxLines={1} style={{ fontSize: 11, fontFamily: F.heavy, color: c(color), letterSpacing: 0.08 }} />
  );
  const dot = (color: string) => <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c(color) }} />;
  const shell = {
    height: 'match_parent' as const,
    width: 'match_parent' as const,
    backgroundColor: c(b.bg),
    borderRadius: RADIUS,
    padding: 16,
  };

  if (!first || model.state !== 'ready') {
    const ready = model.state === 'ready';
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.urls.app }}
        style={{ ...shell, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {label('REMINDERS', b.soft)}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget
            text={ready ? 'All clear' : model.stateMessage ?? 'Open Band Wall'}
            maxLines={3}
            truncate="END"
            style={{ fontSize: ready ? 26 : 18, fontFamily: F.black, color: c(b.ink) }}
          />
          <TextWidget
            text={ready ? 'Nothing to be reminded about' : model.bandName}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  const hero = first.overdue ? 'LATE' : first.whenShort ?? 'NOTE';
  const heroBlock = (
    <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
        {first.overdue ? dot(p.danger) : null}
        <TextWidget
          text={hero}
          maxLines={1}
          style={{ fontSize: 30, fontFamily: F.black, color: c(b.accent), letterSpacing: -0.03, marginLeft: first.overdue ? 6 : 0 }}
        />
      </FlexWidget>
      <TextWidget text={first.title} maxLines={2} truncate="END" style={{ fontSize: 16, fontFamily: F.black, color: c(b.ink) }} />
      <TextWidget
        text={first.overdue && first.when ? `Was ${first.when}` : first.mine ? 'Just for you' : 'For the band'}
        maxLines={1}
        truncate="END"
        style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
      />
    </FlexWidget>
  );

  if (!wide) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: first.url }}
        style={{ ...shell, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
          {label('REMINDERS', b.soft)}
          {list.length > 1 ? label(`+${list.length - 1}`, b.soft) : null}
        </FlexWidget>
        {heroBlock}
      </FlexWidget>
    );
  }

  // Wide: the next one on the left, the rest on the right. Taller fits more.
  const then = list.slice(1, height >= 280 ? 6 : 4);
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: first.url }}
      style={{ ...shell, flexDirection: 'row' }}
    >
      <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between' }}>
        {label('REMINDERS', b.soft)}
        {heroBlock}
      </FlexWidget>
      <FlexWidget style={{ width: 1, height: 'match_parent', backgroundColor: c(b.soft), marginHorizontal: 12 }} />
      <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column' }}>
        {label(then.length > 0 ? 'THEN' : 'AFTER THAT', b.soft)}
        {then.length === 0 ? (
          <TextWidget text="Nothing else to remember" maxLines={2} style={{ fontSize: 14, fontFamily: F.bold, color: c(b.ink), marginTop: 6 }} />
        ) : null}
        {then.map((row) => (
          <FlexWidget
            key={row.id}
            clickAction="OPEN_URI"
            clickActionData={{ uri: row.url }}
            style={{ flexDirection: 'column', width: 'match_parent', marginTop: 6 }}
          >
            <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
              {row.overdue ? dot(p.danger) : null}
              <TextWidget
                text={`${row.overdue ? 'LATE' : (row.when ?? 'ANY TIME').toUpperCase()} · ${row.mine ? 'YOU' : 'BAND'}`}
                maxLines={1}
                style={{ fontSize: 11, fontFamily: F.heavy, color: c(row.overdue ? b.ink : b.soft), letterSpacing: 0.04, marginLeft: row.overdue ? 5 : 0 }}
              />
            </FlexWidget>
            <TextWidget text={row.title} maxLines={1} truncate="END" style={{ fontSize: 14, fontFamily: F.bold, color: c(b.ink) }} />
          </FlexWidget>
        ))}
      </FlexWidget>
    </FlexWidget>
  );
}

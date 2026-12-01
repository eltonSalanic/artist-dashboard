'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

/**
 * Band notes on Android. One provider, resizable: the default 4×2 is the
 * latest note on the band's Notes colour, title big and the start of the body
 * (iOS's medium); taller puts that note in a header block and lists up to three
 * more titles under it, each opening its own note (iOS's large).
 */
export function NotesAndroid({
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
  const b = p[model.slots.notes];
  const notes = model.notes;
  const wide = width >= 250;
  const tall = height >= 280;

  const label = (text: string, color: string) => (
    <TextWidget text={text} maxLines={1} style={{ fontSize: 11, fontFamily: F.heavy, color: c(color), letterSpacing: 0.08 }} />
  );

  if (model.state !== 'ready' || notes.length === 0) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.urls.band }}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {label('BAND NOTES', b.soft)}
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={model.stateMessage ?? 'No notes yet'} maxLines={3} truncate="END" style={{ fontSize: 18, fontFamily: F.black, color: c(b.ink) }} />
          <TextWidget
            text={model.state === 'ready' ? 'Setlists, lyrics, plans: write one in the app.' : model.bandName}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 12, fontFamily: F.semi, color: c(b.soft) }}
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  const latest = notes[0];
  const headerRow = (
    <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
      {label('LATEST NOTE', b.soft)}
      {wide ? <TextWidget text={latest.edited} maxLines={1} style={{ fontSize: 11, fontFamily: F.semi, color: c(b.soft) }} /> : null}
    </FlexWidget>
  );

  if (!tall) {
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: latest.url }}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        {headerRow}
        <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
          <TextWidget
            text={latest.title}
            maxLines={latest.excerpt ? 1 : 2}
            truncate="END"
            style={{ fontSize: wide ? 22 : 18, fontFamily: F.black, color: c(b.ink) }}
          />
          {latest.excerpt !== '' ? (
            <TextWidget text={latest.excerpt} maxLines={wide ? 2 : 3} truncate="END" style={{ fontSize: 13, fontFamily: F.semi, color: c(b.soft), marginTop: 2 }} />
          ) : null}
        </FlexWidget>
        {notes.length > 1 && wide ? (
          <TextWidget
            text={`ALSO · ${notes[1].title.toUpperCase()}`}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.accent), letterSpacing: 0.04 }}
          />
        ) : null}
      </FlexWidget>
    );
  }

  const more = notes.slice(1, fewerRows ? 3 : 4);
  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', flexDirection: 'column' }}>
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: latest.url }}
        style={{ width: 'match_parent', backgroundColor: c(b.bg), borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS, padding: 16, flexDirection: 'column' }}
      >
        {headerRow}
        <TextWidget text={latest.title} maxLines={2} truncate="END" style={{ fontSize: 24, fontFamily: F.black, color: c(b.ink), marginTop: 8 }} />
        {latest.excerpt !== '' ? (
          <TextWidget
            text={latest.excerpt}
            maxLines={more.length > 0 ? 4 : 8}
            truncate="END"
            style={{ fontSize: 14, fontFamily: F.semi, color: c(b.soft), marginTop: 2 }}
          />
        ) : null}
      </FlexWidget>
      <FlexWidget style={{ flex: 1, backgroundColor: c(p.canvas), borderBottomLeftRadius: RADIUS, borderBottomRightRadius: RADIUS, flexDirection: 'column', padding: 16, paddingTop: 12, width: 'match_parent' }}>
        {label(more.length > 0 ? 'MORE NOTES' : 'NO OTHER NOTES YET', p.soft)}
        {more.map((n, i) => (
          <FlexWidget
            key={n.id}
            clickAction="OPEN_URI"
            clickActionData={{ uri: n.url }}
            style={{ flexDirection: 'column', width: 'match_parent' }}
          >
            {i > 0 ? <FlexWidget style={{ height: 1, width: 'match_parent', backgroundColor: c(p.rule) }} /> : null}
            <FlexWidget style={{ flexDirection: 'column', width: 'match_parent', paddingVertical: 7 }}>
              <TextWidget text={n.title} maxLines={1} truncate="END" style={{ fontSize: 16, fontFamily: F.heavy, color: c(p.ink) }} />
              <TextWidget
                text={n.excerpt ? `${n.edited} · ${n.excerpt}` : n.edited}
                maxLines={1}
                truncate="END"
                style={{ fontSize: 12, fontFamily: F.semi, color: c(p.soft) }}
              />
            </FlexWidget>
          </FlexWidget>
        ))}
      </FlexWidget>
    </FlexWidget>
  );
}

'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { BlockSlot, HomeWidgetModel, WidgetBlock } from '../model';
import { c, F, RADIUS, type Scheme } from './theme';

const ORDER: BlockSlot[] = ['c1', 'c2', 'c3', 'c4', 'base'];

interface Tile {
  key: string;
  block: WidgetBlock;
  label: string;
  big: string;
  unit: string;
  sub: string;
  accent: boolean;
  url: string;
}

/**
 * Band at a glance on Android: colour tiles for the next show, my to-dos, the
 * band fund (when the viewer can see money) and the inbox, each opening its
 * own screen. One provider, resizable: narrow is a 2×2 grid of bare numbers,
 * the default 4×3 is the band's name over one row of tiles (iOS's medium), and
 * taller is a 2×2 grid with a line of detail each, the focus and the next two
 * things on the calendar (iOS's large).
 */
export function BandGlanceAndroid({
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
  const wide = width >= 250;
  const tall = height >= 280;

  if (model.state !== 'ready') {
    const b = p[model.slots.shows];
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: model.urls.app }}
        style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c(b.bg), borderRadius: RADIUS, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}
      >
        <TextWidget text={model.bandName.toUpperCase()} maxLines={1} truncate="END" style={{ fontSize: 11, fontFamily: F.heavy, color: c(b.soft), letterSpacing: 0.08 }} />
        <TextWidget text={model.stateMessage ?? 'Open Band Wall to get started'} maxLines={3} truncate="END" style={{ fontSize: 18, fontFamily: F.black, color: c(b.ink) }} />
      </FlexWidget>
    );
  }

  // Each tile wants its widget's own hub colour; when two land on the same
  // block, the later one takes the first block nobody is using yet.
  const used: BlockSlot[] = [];
  const pick = (slot: BlockSlot): WidgetBlock => {
    const chosen = used.includes(slot) ? ORDER.find((s) => !used.includes(s)) ?? slot : slot;
    used.push(chosen);
    return p[chosen];
  };

  const show = model.nextShow;
  const { todos, money, inbox } = model;
  const tiles: Tile[] = [
    {
      key: 'show',
      block: pick(model.slots.shows),
      label: 'NEXT SHOW',
      big: show ? show.countdown : 'NONE',
      unit: show ? show.countdownUnit : '',
      sub: show ? show.venue ?? show.title : 'Nothing booked',
      accent: true,
      url: show ? show.url : model.urls.calendar,
    },
    {
      key: 'todos',
      block: pick(model.slots.todos),
      label: 'MY TASKS',
      big: String(todos.open),
      unit: '',
      sub:
        todos.overdue > 0
          ? `${todos.overdue} overdue`
          : todos.dueToday > 0
            ? `${todos.dueToday} due today`
            : todos.open === 0
              ? 'All clear'
              : 'Nothing overdue',
      accent: false,
      url: model.urls.band,
    },
  ];
  if (money) {
    tiles.push({
      key: 'money',
      block: pick(model.slots.money),
      label: 'BAND FUND',
      big: money.bandFundShort,
      unit: '',
      sub: money.owedToMe ? `Owed to you ${money.owedToMe}` : `${money.monthLabel} ${money.monthNet}`,
      accent: false,
      url: money.url,
    });
  }
  tiles.push({
    key: 'inbox',
    block: pick(model.slots.inbox),
    label: 'INBOX',
    big: String(inbox.count),
    unit: '',
    sub: inbox.items[0] ? `${inbox.items[0].actor}: ${inbox.items[0].title}` : 'All caught up',
    accent: false,
    url: model.urls.inbox,
  });

  // A money string is much longer than a count, so it gets a smaller face.
  const numberSize = (t: Tile, base: number) => (t.big.length > 4 ? Math.round(base * 0.62) : base);

  const tileView = (t: Tile, base: number, withSub: boolean, gapLeft: boolean) => (
    <FlexWidget
      key={t.key}
      clickAction="OPEN_URI"
      clickActionData={{ uri: t.url }}
      style={{
        flex: 1,
        height: 'match_parent',
        marginLeft: gapLeft ? 6 : 0,
        backgroundColor: c(t.block.bg),
        borderRadius: 14,
        padding: withSub ? 12 : 9,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <TextWidget text={t.label} maxLines={1} truncate="END" style={{ fontSize: withSub ? 11 : 9, fontFamily: F.heavy, color: c(t.block.soft), letterSpacing: 0.07 }} />
      <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
        <TextWidget
          text={t.big}
          maxLines={1}
          truncate="END"
          style={{ fontSize: numberSize(t, base), fontFamily: F.black, color: c(t.accent ? t.block.accent : t.block.ink), letterSpacing: -0.03 }}
        />
        {withSub ? (
          <TextWidget
            text={t.unit !== '' ? `${t.unit} · ${t.sub}` : t.sub}
            maxLines={1}
            truncate="END"
            style={{ fontSize: 12, fontFamily: F.semi, color: c(t.block.soft) }}
          />
        ) : t.unit !== '' ? (
          <TextWidget text={t.unit} maxLines={1} style={{ fontSize: 9, fontFamily: F.heavy, color: c(t.block.ink), letterSpacing: 0.07 }} />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );

  const row = (items: Tile[], base: number, withSub: boolean, gapTop: boolean, key: string) => (
    <FlexWidget key={key} style={{ flex: 1, width: 'match_parent', flexDirection: 'row', marginTop: gapTop ? 6 : 0 }}>
      {items.map((t, i) => tileView(t, base, withSub, i > 0))}
    </FlexWidget>
  );

  const header = (
    <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: 'match_parent', marginBottom: 8 }}>
      <FlexWidget style={{ flex: 1 }}>
        <TextWidget text={model.bandName} maxLines={1} truncate="END" style={{ fontSize: tall ? 22 : 14, fontFamily: F.black, color: c(p.ink) }} />
      </FlexWidget>
      {wide ? <TextWidget text={model.updated} maxLines={1} style={{ fontSize: 11, fontFamily: F.semi, color: c(p.soft), marginLeft: 8 }} /> : null}
    </FlexWidget>
  );

  const shell = {
    height: 'match_parent',
    width: 'match_parent',
    backgroundColor: c(p.canvas),
    borderRadius: RADIUS,
    padding: 12,
    flexDirection: 'column',
  } as const;

  if (!tall) {
    // Narrow: a 2×2 grid; wide: one row of tall tiles.
    return (
      <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: model.urls.band }} style={shell}>
        {header}
        {wide ? (
          row(tiles, 30, false, false, 'r0')
        ) : (
          [
            row(tiles.slice(0, 2), 28, false, false, 'r0'),
            row(tiles.slice(2, 4), 28, false, true, 'r1'),
          ]
        )}
      </FlexWidget>
    );
  }

  const fb = p[model.slots.focus];
  const upcoming = model.agenda
    .flatMap((d) => d.items.map((item) => ({ ...item, day: d.short })))
    .slice(0, 2);

  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: model.urls.band }} style={shell}>
      {header}
      {row(tiles.slice(0, 2), 34, wide, false, 'r0')}
      {row(tiles.slice(2, 4), 34, wide, true, 'r1')}
      {model.focus ? (
        <FlexWidget
          style={{
            width: 'match_parent',
            marginTop: 6,
            backgroundColor: c(fb.bg),
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 9,
            flexDirection: 'column',
          }}
        >
          <TextWidget
            text={`FOCUS · ${model.focus.periodLabel.toUpperCase()}`}
            maxLines={1}
            style={{ fontSize: 10, fontFamily: F.heavy, color: c(fb.soft), letterSpacing: 0.07 }}
          />
          <TextWidget text={model.focus.text} maxLines={2} truncate="END" style={{ fontSize: 15, fontFamily: F.heavy, color: c(fb.ink) }} />
        </FlexWidget>
      ) : null}
      <FlexWidget style={{ flexDirection: 'column', width: 'match_parent', marginTop: 8 }}>
        <TextWidget
          text={upcoming.length > 0 ? 'UP NEXT' : 'NOTHING ON THE CALENDAR'}
          maxLines={1}
          style={{ fontSize: 10, fontFamily: F.heavy, color: c(p.soft), letterSpacing: 0.07 }}
        />
        {upcoming.map((u, i) => (
          <FlexWidget key={u.id} clickAction="OPEN_URI" clickActionData={{ uri: u.url }} style={{ flexDirection: 'column', width: 'match_parent' }}>
            {i > 0 ? <FlexWidget style={{ height: 1, width: 'match_parent', backgroundColor: c(p.rule) }} /> : null}
            <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', paddingVertical: 5 }}>
              <TextWidget text={u.day} maxLines={1} style={{ fontSize: 11, fontFamily: F.heavy, color: c(p.soft), width: 50 }} />
              <FlexWidget style={{ flex: 1 }}>
                <TextWidget text={u.title} maxLines={1} truncate="END" style={{ fontSize: 14, fontFamily: F.bold, color: c(p.ink) }} />
              </FlexWidget>
              <TextWidget text={u.time} maxLines={1} style={{ fontSize: 12, fontFamily: F.semi, color: c(p.soft), marginLeft: 8 }} />
            </FlexWidget>
          </FlexWidget>
        ))}
      </FlexWidget>
    </FlexWidget>
  );
}

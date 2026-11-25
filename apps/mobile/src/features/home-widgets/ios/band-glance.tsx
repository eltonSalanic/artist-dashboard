'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { HStack, Link, Rectangle, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  clipShape,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  kerning,
  lineLimit,
  minimumScaleFactor,
  padding,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { HomeWidgetModel } from '../model';

/**
 * Band at a glance: a mini dashboard of colour tiles.
 *
 * Medium — the band's name, then one row of tall tiles: days to the next show,
 * my open to-dos, the band fund (when the viewer can see money) and the inbox.
 * Large — the same tiles as a 2×2 grid with a line of detail each, the band's
 * focus on its own block, and the next two things on the calendar.
 *
 * Each tile is a Link to its own screen; anywhere else opens the band.
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const BandGlanceWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
  'widget';
  const p = model.theme[env.colorScheme === 'dark' ? 'dark' : 'light'];
  const family = env.widgetFamily;
  const large = family === 'systemLarge';
  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });

  const label = (text: string, color: string, size: number) => (
    <Text modifiers={[font({ size, weight: 'heavy' }), kerning(size * 0.07), foregroundStyle(color), lineLimit(1), minimumScaleFactor(0.7)]}>
      {text}
    </Text>
  );

  if (model.state !== 'ready') {
    const b = p[model.slots.shows];
    return (
      <VStack alignment="leading" spacing={4} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(model.urls.app), fill]}>
        {label(model.bandName.toUpperCase(), b.soft, 11)}
        <Spacer />
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), minimumScaleFactor(0.6), lineLimit(3)]}>
          {model.stateMessage ?? 'Open Band Wall to get started'}
        </Text>
      </VStack>
    );
  }

  // Each tile wants its widget's own hub colour; when two land on the same
  // block, the later one takes the first block nobody is using yet.
  const order = ['c1', 'c2', 'c3', 'c4', 'base'] as const;
  const used: string[] = [];
  const pick = (slot: (typeof order)[number]) => {
    let chosen: (typeof order)[number] = slot;
    if (used.indexOf(slot) !== -1) {
      for (let i = 0; i < order.length; i++) {
        if (used.indexOf(order[i]) === -1) {
          chosen = order[i];
          break;
        }
      }
    }
    used.push(chosen);
    return p[chosen];
  };

  const show = model.nextShow;
  const todos = model.todos;
  const money = model.money;
  const inbox = model.inbox;

  const tiles = [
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
    ...(money
      ? [
          {
            key: 'money',
            block: pick(model.slots.money),
            label: 'BAND FUND',
            big: money.bandFundShort,
            unit: '',
            sub: money.owedToMe ? `Owed to you ${money.owedToMe}` : `${money.monthLabel} ${money.monthNet}`,
            accent: false,
            url: money.url,
          },
        ]
      : []),
    {
      key: 'inbox',
      block: pick(model.slots.inbox),
      label: 'INBOX',
      big: String(inbox.count),
      unit: '',
      sub: inbox.items[0] ? `${inbox.items[0].actor}: ${inbox.items[0].title}` : 'All caught up',
      accent: false,
      url: model.urls.inbox,
    },
  ];

  const header = (
    <HStack spacing={6}>
      <Text modifiers={[font({ size: large ? 22 : 14, weight: 'black' }), foregroundStyle(p.ink), lineLimit(1), minimumScaleFactor(0.7)]}>
        {model.bandName}
      </Text>
      <Spacer />
      <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(p.soft), lineLimit(1)]}>{model.updated}</Text>
    </HStack>
  );

  const tile = (t: (typeof tiles)[number], numberSize: number, withSub: boolean) => (
    <Link key={t.key} destination={t.url}>
      <VStack
        alignment="leading"
        spacing={0}
        modifiers={[
          padding({ all: large ? 12 : 9 }),
          fill,
          background(t.block.bg),
          clipShape('roundedRectangle', 14),
        ]}>
        {label(t.label, t.block.soft, large ? 11 : 9)}
        <Spacer />
        <Text
          modifiers={[
            font({ size: numberSize, weight: 'black' }),
            kerning(-numberSize * 0.03),
            foregroundStyle(t.accent ? t.block.accent : t.block.ink),
            lineLimit(1),
            minimumScaleFactor(0.4),
          ]}>
          {t.big}
        </Text>
        {withSub ? (
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(t.block.soft), lineLimit(1)]}>
            {t.unit !== '' ? `${t.unit} · ${t.sub}` : t.sub}
          </Text>
        ) : (
          t.unit !== '' && label(t.unit, t.block.ink, 9)
        )}
      </VStack>
    </Link>
  );

  if (!large) {
    // systemMedium
    return (
      <VStack alignment="leading" spacing={8} modifiers={[containerBackground(p.canvas, 'widget'), widgetURL(model.urls.band), fill]}>
        {header}
        <HStack spacing={6} modifiers={[fill]}>
          {tiles.map((t) => tile(t, 30, false))}
        </HStack>
      </VStack>
    );
  }

  // systemLarge
  const fb = p[model.slots.focus];
  const upcoming: { id: string; day: string; title: string; time: string; url: string }[] = [];
  for (const d of model.agenda) {
    for (const item of d.items) {
      if (upcoming.length < 2) upcoming.push({ id: item.id, day: d.short, title: item.title, time: item.time, url: item.url });
    }
  }
  const rows = [tiles.slice(0, 2), tiles.slice(2, 4)];

  return (
    <VStack alignment="leading" spacing={8} modifiers={[containerBackground(p.canvas, 'widget'), widgetURL(model.urls.band), fill]}>
      {header}
      {rows.map((row, i) => (
        <HStack key={`row${i}`} spacing={8} modifiers={[fill]}>
          {row.map((t) => tile(t, 34, true))}
        </HStack>
      ))}
      {model.focus && (
        <VStack
          alignment="leading"
          spacing={2}
          modifiers={[
            padding({ horizontal: 12, vertical: 9 }),
            frame({ maxWidth: 10000, alignment: 'leading' }),
            background(fb.bg),
            clipShape('roundedRectangle', 14),
          ]}>
          {label(`FOCUS · ${model.focus.periodLabel.toUpperCase()}`, fb.soft, 10)}
          <Text modifiers={[font({ size: 15, weight: 'heavy' }), foregroundStyle(fb.ink), lineLimit(2), minimumScaleFactor(0.8)]}>
            {model.focus.text}
          </Text>
        </VStack>
      )}
      <VStack alignment="leading" spacing={0}>
        {label(upcoming.length > 0 ? 'UP NEXT' : 'NOTHING ON THE CALENDAR', p.soft, 10)}
        {upcoming.map((u, i) => (
          <Link key={u.id} destination={u.url}>
            <VStack alignment="leading" spacing={0}>
              {i > 0 && <Rectangle modifiers={[frame({ height: 1 }), foregroundStyle(p.rule)]} />}
              <HStack spacing={10} modifiers={[padding({ vertical: 5 })]}>
                <Text modifiers={[font({ size: 11, weight: 'heavy' }), foregroundStyle(p.soft), lineLimit(1), frame({ width: 50, alignment: 'leading' })]}>
                  {u.day}
                </Text>
                <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(p.ink), lineLimit(1)]}>{u.title}</Text>
                <Spacer />
                <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(p.soft), lineLimit(1)]}>{u.time}</Text>
              </HStack>
            </VStack>
          </Link>
        ))}
      </VStack>
    </VStack>
  );
};

export default createWidget('BandGlance', BandGlanceWidget);

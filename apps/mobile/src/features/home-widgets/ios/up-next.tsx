'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { HStack, Image, Link, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  kerning,
  lineLimit,
  minimumScaleFactor,
  offset,
  padding,
  resizable,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { HomeWidgetModel } from '../model';

/**
 * Up next: the band's calendar, day by day.
 *
 * Medium — the very next plan as a poster on the left, the two or three after
 * it on the right, each its own link.
 * Large — the next plan as a header block, then the rest grouped under day
 * headings on the page canvas.
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const UpNextWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
  'widget';
  // Before the app has published anything (and in the widget gallery's
  // preview) there is no model yet: show the app's name on its canvas.
  if (!model || !model.theme) {
    return (
      <Text modifiers={[containerBackground('#1d1b19', 'widget'), foregroundStyle('#f6f3ee'), font({ size: 15, weight: 'heavy' })]}>
        Open Band Wall
      </Text>
    );
  }
  const p = model.theme[env.colorScheme === 'dark' ? 'dark' : 'light'];
  const b = p[model.slots.agenda];

  // The band's mascot standing in the large size's bottom corner, in room the
  // list leaves free by showing fewer rows, so it never covers text.
  const mm = model.mascot;
  const mg = env.widgetContentMargins ? env.widgetContentMargins : { top: 16, bottom: 16, leading: 16, trailing: 16 };
  const corner = !!(mm && mm.dir && mm.style !== 'off');
  const withMascot = (view: React.JSX.Element, dark: boolean) => {
    if (!corner) return view;
    const ratios: Record<string, number> = { dez: 158 / 300, bunz: 213 / 287 };
    // Bunz's pigtails make her read bigger than Dez at the same height.
    const h = 62 * (mm.name === 'bunz' ? 0.85 : 1);
    return (
      <ZStack alignment="bottomTrailing">
        {view}
        <Image
          uiImage={`${mm.dir}/${mm.name}-hero-${dark ? 'light' : 'ink'}.png`}
          modifiers={[resizable(), frame({ width: h * (ratios[mm.name] || 0.6), height: h }), offset({ x: mg.trailing - 12, y: mg.bottom - 6 })]}
        />
      </ZStack>
    );
  };

  const family = env.widgetFamily;

  const flat = model.agenda.flatMap((day) =>
    day.items.map((item) => ({ ...item, dayLabel: day.label, dayShort: day.short })),
  );
  const next = flat[0];
  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });

  const label = (text: string, color: string) => (
    <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(color), lineLimit(1)]}>{text}</Text>
  );

  if (!next || model.state !== 'ready') {
    return (
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[containerBackground(b.bg, 'widget'), widgetURL(model.state === 'ready' ? model.urls.calendar : model.urls.app), fill]}>
        {label('UP NEXT', b.soft)}
        <Spacer />
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), minimumScaleFactor(0.6), lineLimit(3)]}>
          {model.stateMessage ?? 'Nothing on the calendar'}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
          {model.state === 'ready' ? `${model.bandName} · Add a show or rehearsal in the app` : model.bandName}
        </Text>
      </VStack>
    );
  }

  // "TODAY · FRI 28", "FRI 28", or "THU · DEC 4" for a date further out.
  const dayHeading = (dayLabel: string, short: string) =>
    dayLabel === 'Today' || dayLabel === 'Tomorrow'
      ? `${dayLabel.toUpperCase()} · ${short}`
      : /\d/.test(dayLabel)
        ? `${short.split(' ')[0]} · ${dayLabel.toUpperCase()}`
        : short;

  const whereLine = (item: typeof next) => (item.where ? `${item.time} · ${item.where}` : item.time);

  if (family === 'systemMedium') {
    const then = flat.slice(1, 4);
    return (
      <HStack spacing={14} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(next.url)]}>
        <VStack alignment="leading" spacing={2} modifiers={[frame({ width: 140, maxHeight: 10000, alignment: 'topLeading' })]}>
          {label('UP NEXT', b.soft)}
          <Spacer />
          <Text modifiers={[font({ size: 12, weight: 'heavy' }), kerning(0.6), foregroundStyle(b.accent), lineLimit(1)]}>
            {`${next.kindLabel.toUpperCase()} · ${next.dayLabel.toUpperCase()}`}
          </Text>
          <Text modifiers={[font({ size: 20, weight: 'black' }), foregroundStyle(b.ink), lineLimit(2), minimumScaleFactor(0.7)]}>
            {next.title}
          </Text>
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{whereLine(next)}</Text>
        </VStack>
        <Rectangle modifiers={[frame({ width: 1 }), foregroundStyle(b.soft)]} />
        <VStack alignment="leading" spacing={0} modifiers={[fill]}>
          {label(then.length > 0 ? 'THEN' : 'AFTER THAT', b.soft)}
          {then.length === 0 && (
            <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(b.ink), padding({ top: 6 }), lineLimit(2)]}>
              Nothing else planned yet
            </Text>
          )}
          {then.map((item) => (
            <Link key={item.id} destination={item.url}>
              <VStack alignment="leading" spacing={0} modifiers={[padding({ top: 7 }), frame({ maxWidth: 10000, alignment: 'leading' })]}>
                <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.4), foregroundStyle(b.soft), lineLimit(1)]}>
                  {`${item.dayShort} · ${item.time}`}
                </Text>
                <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(b.ink), lineLimit(1)]}>{item.title}</Text>
              </VStack>
            </Link>
          ))}
          <Spacer />
        </VStack>
      </HStack>
    );
  }

  // systemLarge: the next plan on top, the rest by day below. Room for about
  // six rows plus their day headings.
  let budget = corner ? 5 : 7;
  const rest: { label: string; short: string; items: typeof flat }[] = [];
  for (const day of model.agenda) {
    const items = flat.filter((item, index) => index > 0 && item.dayShort === day.short);
    if (items.length === 0 || budget < 2) continue;
    const shown = items.slice(0, budget - 1);
    rest.push({ label: day.label, short: day.short, items: shown });
    budget -= shown.length + 1;
  }

  return withMascot(
    <VStack alignment="leading" spacing={0} modifiers={[containerBackground(p.canvas, 'widget'), widgetURL(next.url), padding({ top: -((env.widgetContentMargins ? env.widgetContentMargins.top : 16) + 1), bottom: -((env.widgetContentMargins ? env.widgetContentMargins.bottom : 16) + 1), leading: -((env.widgetContentMargins ? env.widgetContentMargins.leading : 16) + 1), trailing: -((env.widgetContentMargins ? env.widgetContentMargins.trailing : 16) + 1) })]}>
      <VStack alignment="leading" spacing={4} modifiers={[padding({ all: 16 }), frame({ maxWidth: 10000, alignment: 'leading' }), background(b.bg)]}>
        <HStack>
          {label('UP NEXT', b.soft)}
          <Spacer />
          <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft), lineLimit(1)]}>
            {next.kindLabel.toUpperCase()}
          </Text>
        </HStack>
        <Text modifiers={[font({ size: 30, weight: 'black' }), kerning(-0.6), foregroundStyle(b.accent), lineLimit(1), minimumScaleFactor(0.6), padding({ top: 4 })]}>
          {`${next.dayLabel} · ${next.time}`}
        </Text>
        <Text modifiers={[font({ size: 20, weight: 'black' }), foregroundStyle(b.ink), lineLimit(1), minimumScaleFactor(0.7)]}>
          {next.title}
        </Text>
        {next.where != null && (
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{next.where}</Text>
        )}
      </VStack>
      <VStack alignment="leading" spacing={0} modifiers={[padding({ horizontal: 16, top: 12, bottom: 12 }), fill]}>
        {rest.length === 0 && (
          <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(p.soft)]}>NOTHING ELSE PLANNED YET</Text>
        )}
        {rest.map((day) => (
          <VStack key={day.short} alignment="leading" spacing={0} modifiers={[padding({ bottom: 6 })]}>
            <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(p.soft), padding({ bottom: 2 })]}>
              {dayHeading(day.label, day.short)}
            </Text>
            {day.items.map((item) => (
              <Link key={item.id} destination={item.url}>
                <HStack spacing={12} modifiers={[padding({ vertical: 4 }), frame({ maxWidth: 10000, alignment: 'leading' })]}>
                  <Text modifiers={[font({ size: 13, weight: 'heavy' }), foregroundStyle(p.ink), lineLimit(1), minimumScaleFactor(0.7), frame({ width: 62, alignment: 'leading' })]}>
                    {item.time}
                  </Text>
                  <VStack alignment="leading" spacing={0}>
                    <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(p.ink), lineLimit(1)]}>{item.title}</Text>
                    <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(p.soft), lineLimit(1)]}>
                      {item.where ? `${item.kindLabel} · ${item.where}` : item.kindLabel}
                    </Text>
                  </VStack>
                  <Spacer />
                </HStack>
              </Link>
            ))}
            <Rectangle modifiers={[frame({ height: 0.5 }), foregroundStyle(p.rule), padding({ top: 4 })]} />
          </VStack>
        ))}
        <Spacer />
      </VStack>
    </VStack>
  , env.colorScheme === 'dark');
};

export default createWidget('UpNext', UpNextWidget);

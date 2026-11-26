'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { HStack, Image, Link, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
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
  offset,
  padding,
  resizable,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { HomeWidgetModel } from '../model';

/**
 * My to-dos: the viewer's open tasks, most urgent first.
 *
 * Small — how many are open, huge, with what's overdue or due today and the
 * top task.
 * Medium — the count on the left, the top three tasks on the right, a "+"
 * that opens a new task.
 * Large — the count and the "+" in a header block, then up to six tasks on
 * the page canvas with their due days.
 * Lock screen — the count and the top task.
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const MyTodosWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
  'widget';
  const p = model.theme[env.colorScheme === 'dark' ? 'dark' : 'light'];
  const b = p[model.slots.todos];

  // The band's mascot, peeking into the corner (see MascotStyle). Pictures
  // come from the shared folder the app copied them into; none until then.
  const mm = model.mascot;
  const mg = env.widgetContentMargins ? env.widgetContentMargins : { top: 16, bottom: 16, leading: 16, trailing: 16 };
  const withMascot = (view: React.JSX.Element, dark: boolean, big: boolean) => {
    if (!mm || !mm.dir || mm.style === 'off') return view;
    const pose = mm.style === 'stand' ? 'hero' : mm.style;
    const ratios: Record<string, number> = {
      'dez-peek': 240 / 175, 'dez-side': 152 / 240, 'dez-hero': 158 / 300,
      'bunz-peek': 240 / 102, 'bunz-side': 201 / 240, 'bunz-hero': 213 / 287,
    };
    const ratio = ratios[mm.name + '-' + pose] || 1;
    let h = big ? 92 : 64;
    let x = mg.trailing - 10;
    let y = mg.bottom - 2;
    if (mm.style === 'peek') {
      h = (big ? 64 : 46) / (mm.name === 'bunz' ? 1.5 : 1);
      y = mg.bottom + 1;
    } else if (mm.style === 'side') {
      h = big ? 84 : 62;
      x = mg.trailing + 1;
      y = big ? -36 : -14;
    }
    const tone = dark ? 'light' : 'ink';
    return (
      <ZStack alignment="bottomTrailing">
        {view}
        <Image
          uiImage={`${mm.dir}/${mm.name}-${pose}-${tone}.png`}
          modifiers={[resizable(), frame({ width: h * ratio, height: h }), offset({ x, y })]}
        />
      </ZStack>
    );
  };

  const family = env.widgetFamily;
  const todos = model.todos;
  const top = todos.items[0];
  const ready = model.state === 'ready';

  // "2 overdue · 1 today", or "" when nothing is pressing.
  const pressing = [
    todos.overdue > 0 ? `${todos.overdue} overdue` : '',
    todos.dueToday > 0 ? `${todos.dueToday} today` : '',
  ]
    .filter((part) => part !== '')
    .join(' · ');

  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(top?.url ?? model.urls.app)]}>
        <Text modifiers={[font({ size: 13, weight: 'heavy' }), lineLimit(1)]}>
          {ready ? `TASKS · ${todos.open} OPEN` : 'TASKS'}
        </Text>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1)]}>
          {!ready ? model.stateMessage ?? 'Open Band Wall' : top ? top.title : 'All clear'}
        </Text>
        <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>
          {!ready ? model.bandName : pressing !== '' ? pressing : top?.due ? `Due ${top.due}` : model.bandName}
        </Text>
      </VStack>
    );
  }

  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });
  const label = (text: string, color: string) => (
    <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(color), lineLimit(1)]}>{text}</Text>
  );
  const dot = (color: string) => (
    <ZStack modifiers={[frame({ width: 8, height: 8 })]}>
      <Rectangle modifiers={[foregroundStyle(color), clipShape('circle')]} />
    </ZStack>
  );
  const plus = (
    <Link destination={model.urls.newTask}>
      <ZStack modifiers={[frame({ width: 26, height: 26 }), background(b.ink), clipShape('circle')]}>
        <Image systemName="plus" size={13} color={b.bg} modifiers={[font({ size: 13, weight: 'heavy' })]} />
      </ZStack>
    </Link>
  );
  const count = (size: number) => (
    <VStack alignment="leading" spacing={-size * 0.12}>
      <Text modifiers={[font({ size, weight: 'black' }), kerning(-size * 0.04), foregroundStyle(b.accent), lineLimit(1), minimumScaleFactor(0.4)]}>
        {String(todos.open)}
      </Text>
      <Text modifiers={[font({ size: size * 0.24, weight: 'black' }), kerning(0.5), foregroundStyle(b.ink)]}>OPEN</Text>
    </VStack>
  );
  const pressingLine =
    pressing !== '' ? (
      <HStack spacing={5}>
        {todos.overdue > 0 && dot(p.danger)}
        <Text modifiers={[font({ size: 12, weight: 'heavy' }), foregroundStyle(b.ink), lineLimit(1), minimumScaleFactor(0.8)]}>{pressing}</Text>
      </HStack>
    ) : null;

  if (!ready || todos.open === 0) {
    return (
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[containerBackground(b.bg, 'widget'), widgetURL(ready ? model.urls.newTask : model.urls.app), fill]}>
        <HStack>
          {label('MY TASKS', b.soft)}
          <Spacer />
          {ready && family !== 'systemSmall' && plus}
        </HStack>
        <Spacer />
        <Text modifiers={[font({ size: ready ? 30 : 22, weight: 'black' }), foregroundStyle(b.ink), minimumScaleFactor(0.6), lineLimit(3)]}>
          {ready ? 'All clear' : model.stateMessage ?? 'Open Band Wall'}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
          {ready ? 'Nothing on your plate' : model.bandName}
        </Text>
      </VStack>
    );
  }

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(top?.url ?? model.urls.app), fill]}>
        {label('MY TASKS', b.soft)}
        <Spacer />
        {count(56)}
        <Spacer />
        {pressingLine}
        {top && (
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(pressingLine ? b.soft : b.ink), lineLimit(1)]}>
            {top.title}
          </Text>
        )}
      </VStack>
    );
  }

  if (family === 'systemMedium') {
    return withMascot(
      <HStack spacing={14} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(top?.url ?? model.urls.app)]}>
        <VStack alignment="leading" spacing={0} modifiers={[frame({ width: 104, maxHeight: 10000, alignment: 'topLeading' })]}>
          {label('MY TASKS', b.soft)}
          <Spacer />
          {count(56)}
          <Spacer />
          {pressingLine}
        </VStack>
        <VStack alignment="leading" spacing={0} modifiers={[fill]}>
          <HStack>
            {label(todos.open > 3 ? `TOP 3 OF ${todos.open}` : 'UP FIRST', b.soft)}
            <Spacer />
            {plus}
          </HStack>
          {todos.items.slice(0, 3).map((row) => (
            <Link key={row.id} destination={row.url}>
              <HStack spacing={7} modifiers={[padding({ top: 7 }), frame({ maxWidth: 10000, alignment: 'leading' })]}>
                {dot(row.overdue ? p.danger : row.urgent ? b.ink : b.soft)}
                <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(b.ink), lineLimit(1)]}>{row.title}</Text>
                <Spacer />
                {row.due != null && (
                  <Text modifiers={[font({ size: 12, weight: row.overdue ? 'black' : 'semibold' }), foregroundStyle(row.overdue ? b.ink : b.soft), lineLimit(1)]}>
                    {row.due}
                  </Text>
                )}
              </HStack>
            </Link>
          ))}
          <Spacer />
        </VStack>
      </HStack>
    , b.dark, false);
  }

  // systemLarge
  return withMascot(
    <VStack alignment="leading" spacing={0} modifiers={[containerBackground(p.canvas, 'widget'), widgetURL(top?.url ?? model.urls.app), padding({ top: -((env.widgetContentMargins ? env.widgetContentMargins.top : 16) + 1), bottom: -((env.widgetContentMargins ? env.widgetContentMargins.bottom : 16) + 1), leading: -((env.widgetContentMargins ? env.widgetContentMargins.leading : 16) + 1), trailing: -((env.widgetContentMargins ? env.widgetContentMargins.trailing : 16) + 1) })]}>
      <VStack alignment="leading" spacing={4} modifiers={[padding({ all: 16 }), frame({ maxWidth: 10000, alignment: 'leading' }), background(b.bg)]}>
        <HStack>
          {label('MY TASKS', b.soft)}
          <Spacer />
          {plus}
        </HStack>
        <HStack alignment="bottom" spacing={12}>
          {count(64)}
          <Spacer />
          <VStack alignment="trailing" spacing={2}>
            {pressingLine}
            <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{model.bandName}</Text>
          </VStack>
        </HStack>
      </VStack>
      <VStack alignment="leading" spacing={0} modifiers={[padding({ horizontal: 16, top: 8, bottom: 12 }), fill]}>
        {todos.items.slice(0, 5).map((row) => (
          <Link key={row.id} destination={row.url}>
            <VStack alignment="leading" spacing={0}>
              <HStack spacing={10} modifiers={[padding({ vertical: 8 }), frame({ maxWidth: 10000, alignment: 'leading' })]}>
                {dot(row.overdue ? p.danger : row.urgent ? p.ink : p.rule)}
                <Text modifiers={[font({ size: 15, weight: row.urgent ? 'heavy' : 'bold' }), foregroundStyle(p.ink), lineLimit(1)]}>{row.title}</Text>
                <Spacer />
                {row.due != null && (
                  <Text modifiers={[font({ size: 12, weight: row.overdue ? 'heavy' : 'semibold' }), foregroundStyle(row.overdue ? p.danger : p.soft), lineLimit(1)]}>
                    {row.due}
                  </Text>
                )}
              </HStack>
              <Rectangle modifiers={[frame({ height: 0.5 }), foregroundStyle(p.rule)]} />
            </VStack>
          </Link>
        ))}
        {todos.open > 5 && (
          <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(p.soft), padding({ top: 8 })]}>
            {`+${todos.open - 5} MORE IN THE APP`}
          </Text>
        )}
        <Spacer />
      </VStack>
    </VStack>
  , env.colorScheme === 'dark', true);
};

export default createWidget('MyTodos', MyTodosWidget);

'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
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
 * Activity: what the bandmates did last.
 *
 * Medium — the latest thing, big, on the band's Activity colour, then the two
 * before it on one line each.
 * Large — a header block with the band's name and the latest thing, then up to
 * six lines on the page, each with a round initials "avatar".
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const ActivityWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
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
  const b = p[model.slots.activity];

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

  const items = model.activity;
  const family = env.widgetFamily;
  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });

  const label = (text: string, color: string) => (
    <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(color), lineLimit(1)]}>{text}</Text>
  );

  if (model.state !== 'ready' || items.length === 0) {
    return (
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[containerBackground(b.bg, 'widget'), widgetURL(model.urls.band), fill]}>
        {label('ACTIVITY', b.soft)}
        <Spacer />
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), minimumScaleFactor(0.6), lineLimit(3)]}>
          {model.stateMessage ?? 'All quiet so far'}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
          {model.state === 'ready' ? `What ${model.bandName} does shows up here.` : model.bandName}
        </Text>
      </VStack>
    );
  }

  const latest = items[0];

  if (family !== 'systemLarge') {
    // systemMedium
    return (
      <VStack
        alignment="leading"
        spacing={0}
        modifiers={[containerBackground(b.bg, 'widget'), widgetURL(model.urls.band), fill]}>
        <HStack spacing={6}>
          {label('ACTIVITY', b.soft)}
          <Spacer />
          <Text modifiers={[font({ size: 11, weight: 'heavy' }), foregroundStyle(b.soft), lineLimit(1)]}>{latest.ago}</Text>
        </HStack>
        <Spacer />
        <Text modifiers={[font({ size: 13, weight: 'heavy' }), foregroundStyle(b.accent), lineLimit(1)]}>{latest.actor}</Text>
        <Text
          modifiers={[
            font({ size: 18, weight: 'black' }),
            foregroundStyle(b.ink),
            lineLimit(2),
            minimumScaleFactor(0.75),
          ]}>
          {latest.text}
        </Text>
        <Spacer />
        <VStack alignment="leading" spacing={3}>
          {items.slice(1, 3).map((a) => (
            <HStack key={a.id} spacing={6}>
              <Text modifiers={[font({ size: 12, weight: 'heavy' }), foregroundStyle(b.ink), lineLimit(1)]}>{a.actor}</Text>
              <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{a.text}</Text>
              <Spacer />
              <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{a.ago}</Text>
            </HStack>
          ))}
        </VStack>
      </VStack>
    );
  }

  // systemLarge: avatars cycle through the band's colours by initials, so the
  // same bandmate keeps the same colour from line to line.
  const avatarSlots = ['c1', 'c2', 'c3', 'c4'] as const;
  const avatarFor = (initials: string) => {
    let sum = 0;
    for (let i = 0; i < initials.length; i++) sum += initials.charCodeAt(i);
    return p[avatarSlots[sum % avatarSlots.length]];
  };

  return withMascot(
    <VStack
      alignment="leading"
      spacing={0}
      modifiers={[containerBackground(p.canvas, 'widget'), widgetURL(model.urls.band), padding({ top: -((env.widgetContentMargins ? env.widgetContentMargins.top : 16) + 1), bottom: -((env.widgetContentMargins ? env.widgetContentMargins.bottom : 16) + 1), leading: -((env.widgetContentMargins ? env.widgetContentMargins.leading : 16) + 1), trailing: -((env.widgetContentMargins ? env.widgetContentMargins.trailing : 16) + 1) })]}>
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[padding({ all: 16 }), frame({ maxWidth: 10000, alignment: 'leading' }), background(b.bg)]}>
        <HStack spacing={6}>
          {label('ACTIVITY', b.soft)}
          <Spacer />
          <Text modifiers={[font({ size: 11, weight: 'heavy' }), foregroundStyle(b.soft), lineLimit(1)]}>{model.bandName.toUpperCase()}</Text>
        </HStack>
        <Text modifiers={[font({ size: 13, weight: 'heavy' }), foregroundStyle(b.accent), lineLimit(1), padding({ top: 4 })]}>
          {`${latest.actor} · ${latest.ago}`}
        </Text>
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), lineLimit(2), minimumScaleFactor(0.7)]}>
          {latest.text}
        </Text>
      </VStack>
      <VStack alignment="leading" spacing={0} modifiers={[padding({ horizontal: 16, top: 10, bottom: 12 }), fill]}>
        {items.slice(1, corner ? 5 : 7).map((a, i) => {
          const av = avatarFor(a.initials);
          return (
            <VStack key={a.id} alignment="leading" spacing={0}>
              {i > 0 && <Rectangle modifiers={[frame({ height: 1 }), foregroundStyle(p.rule)]} />}
              <HStack spacing={10} modifiers={[padding({ vertical: 6 })]}>
                <ZStack modifiers={[frame({ width: 28, height: 28 }), background(av.bg), clipShape('circle')]}>
                  <Text modifiers={[font({ size: 11, weight: 'black' }), foregroundStyle(av.ink), minimumScaleFactor(0.6), lineLimit(1)]}>
                    {a.initials}
                  </Text>
                </ZStack>
                <VStack alignment="leading" spacing={1}>
                  <Text modifiers={[font({ size: 13, weight: 'heavy' }), foregroundStyle(p.ink), lineLimit(1)]}>{a.actor}</Text>
                  <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(p.soft), lineLimit(1)]}>{a.text}</Text>
                </VStack>
                <Spacer />
                <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(p.soft), lineLimit(1)]}>{a.ago}</Text>
              </HStack>
            </VStack>
          );
        })}
        {items.length === 1 && (
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(p.soft)]}>That's the latest. More shows up here as the band works.</Text>
        )}
        <Spacer />
      </VStack>
    </VStack>
  , env.colorScheme === 'dark');
};

export default createWidget('Activity', ActivityWidget);

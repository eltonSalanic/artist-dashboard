'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  kerning,
  lineLimit,
  minimumScaleFactor,
  resizable,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { HomeWidgetModel } from '../model';

/**
 * The band's mascot (dez or bunz, whichever is picked on the You tab),
 * cheering when a show is close and sulking when tasks are overdue or nothing
 * is booked. On the band's lead colour.
 */
const MascotWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
  'widget';
  if (!model || !model.theme) {
    return (
      <Text modifiers={[containerBackground('#1d1b19', 'widget'), foregroundStyle('#f6f3ee'), font({ size: 15, weight: 'heavy' })]}>
        Open Band Wall
      </Text>
    );
  }
  const p = model.theme[env.colorScheme === 'dark' ? 'dark' : 'light'];
  const b = p.c1;
  const mm = model.mascot;
  const mood =
    model.state === 'ready'
      ? mm.mood
      : { pose: 'sad' as const, line: 'Hey!', sub: model.stateMessage ?? 'Open Band Wall.' };
  const tone = b.dark ? 'light' : 'ink';
  const ratios: Record<string, number> = {
    'dez-hero': 158 / 300, 'dez-sad': 143 / 300, 'bunz-hero': 213 / 287, 'bunz-sad': 180 / 280,
  };
  const ratio = ratios[mm.name + '-' + mood.pose] || 0.6;
  const small = env.widgetFamily === 'systemSmall';
  // Bunz's pigtails make her read bigger than Dez at the same height.
  const scale = mm.name === 'bunz' ? 0.82 : 1;
  const picture = (size: number) => {
    const h = size * scale;
    return mm.dir ? (
      <Image
        uiImage={`${mm.dir}/${mm.name}-${mood.pose}-${tone}.png`}
        modifiers={[resizable(), frame({ width: h * ratio, height: h })]}
      />
    ) : null;
  };
  const name = mm.name === 'bunz' ? 'BUNZ' : 'DEZ';

  if (small) {
    return (
      <HStack alignment="bottom" spacing={4} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(model.urls.app)]}>
        <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
          <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft)]}>{name} SAYS</Text>
          <Spacer />
          <Text modifiers={[font({ size: 19, weight: 'black' }), foregroundStyle(b.ink), lineLimit(3), minimumScaleFactor(0.6)]}>
            {mood.line}
          </Text>
          <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(2)]}>{mood.sub}</Text>
        </VStack>
        {picture(104)}
      </HStack>
    );
  }

  return (
    <HStack alignment="bottom" spacing={14} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(model.urls.app)]}>
      {picture(132)}
      <VStack alignment="leading" spacing={4} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft)]}>{`${name} SAYS`}</Text>
        <Spacer />
        <Text modifiers={[font({ size: 30, weight: 'black' }), foregroundStyle(b.ink), lineLimit(2), minimumScaleFactor(0.6)]}>
          {mood.line}
        </Text>
        <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(2)]}>{mood.sub}</Text>
        <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft), lineLimit(1)]}>
          {model.bandName.toUpperCase()}
        </Text>
      </VStack>
    </HStack>
  );
};

export default createWidget('Mascot', MascotWidget);

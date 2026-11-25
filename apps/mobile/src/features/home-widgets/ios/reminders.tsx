'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { HStack, Link, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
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
 * Reminders: what the viewer and the band asked to be reminded about.
 *
 * Small — the next reminder: its time, huge, and what it's about.
 * Medium — the next reminder on the left, the three after it on the right,
 * each saying whether it's yours or the band's.
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const RemindersWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
  'widget';
  const p = model.theme[env.colorScheme === 'dark' ? 'dark' : 'light'];
  const b = p[model.slots.reminders];
  const family = env.widgetFamily;
  const list = model.reminders;
  const first = list[0];
  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });

  const label = (text: string, color: string) => (
    <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(color), lineLimit(1)]}>{text}</Text>
  );
  const dot = (color: string) => (
    <ZStack modifiers={[frame({ width: 8, height: 8 })]}>
      <Rectangle modifiers={[foregroundStyle(color), clipShape('circle')]} />
    </ZStack>
  );

  if (!first || model.state !== 'ready') {
    return (
      <VStack alignment="leading" spacing={4} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(model.urls.app), fill]}>
        {label('REMINDERS', b.soft)}
        <Spacer />
        <Text modifiers={[font({ size: model.state === 'ready' ? 30 : 20, weight: 'black' }), foregroundStyle(b.ink), minimumScaleFactor(0.6), lineLimit(3)]}>
          {model.state === 'ready' ? 'All clear' : model.stateMessage ?? 'Open Band Wall'}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
          {model.state === 'ready' ? 'Nothing to be reminded about' : model.bandName}
        </Text>
      </VStack>
    );
  }

  // The time as the hero: "4:00 PM", "Fri", "LATE", or "NOTE" for a standing one.
  const hero = first.overdue ? 'LATE' : first.whenShort ?? 'NOTE';
  const heroBlock = (size: number) => (
    <VStack alignment="leading" spacing={2}>
      <HStack spacing={6}>
        {first.overdue && dot(p.danger)}
        <Text modifiers={[font({ size, weight: 'black' }), kerning(-size * 0.03), foregroundStyle(b.accent), lineLimit(1), minimumScaleFactor(0.5)]}>
          {hero}
        </Text>
      </HStack>
      <Text modifiers={[font({ size: 16, weight: 'black' }), foregroundStyle(b.ink), lineLimit(2), minimumScaleFactor(0.8)]}>
        {first.title}
      </Text>
      <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
        {first.overdue && first.when ? `Was ${first.when}` : first.mine ? 'Just for you' : 'For the band'}
      </Text>
    </VStack>
  );

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(first.url), fill]}>
        <HStack>
          {label('REMINDERS', b.soft)}
          <Spacer />
          {list.length > 1 && label(`+${list.length - 1}`, b.soft)}
        </HStack>
        <Spacer />
        {heroBlock(34)}
      </VStack>
    );
  }

  // systemMedium
  const then = list.slice(1, 4);
  return (
    <HStack spacing={14} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(first.url)]}>
      <VStack alignment="leading" spacing={0} modifiers={[frame({ width: 140, maxHeight: 10000, alignment: 'topLeading' })]}>
        {label('REMINDERS', b.soft)}
        <Spacer />
        {heroBlock(34)}
      </VStack>
      <Rectangle modifiers={[frame({ width: 1 }), foregroundStyle(b.soft)]} />
      <VStack alignment="leading" spacing={0} modifiers={[fill]}>
        {label(then.length > 0 ? 'THEN' : 'AFTER THAT', b.soft)}
        {then.length === 0 && (
          <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(b.ink), padding({ top: 6 }), lineLimit(2)]}>
            Nothing else to remember
          </Text>
        )}
        {then.map((row) => (
          <Link key={row.id} destination={row.url}>
            <VStack alignment="leading" spacing={0} modifiers={[padding({ top: 7 }), frame({ maxWidth: 10000, alignment: 'leading' })]}>
              <HStack spacing={5}>
                {row.overdue && dot(p.danger)}
                <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.4), foregroundStyle(row.overdue ? b.ink : b.soft), lineLimit(1)]}>
                  {`${row.overdue ? 'LATE' : (row.when ?? 'ANY TIME').toUpperCase()} · ${row.mine ? 'YOU' : 'BAND'}`}
                </Text>
              </HStack>
              <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(b.ink), lineLimit(1)]}>{row.title}</Text>
            </VStack>
          </Link>
        ))}
        <Spacer />
      </VStack>
    </HStack>
  );
};

export default createWidget('Reminders', RemindersWidget);

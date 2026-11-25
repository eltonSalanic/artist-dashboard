'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  kerning,
  lineLimit,
  minimumScaleFactor,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { HomeWidgetModel } from '../model';

/**
 * Next rehearsal: when and where the band plays next, off stage.
 *
 * Small — days to go, huge; on the day itself the start time takes over as
 * the big number, since "when do I leave" is the question then.
 * Lock screen — the day, the room and the time on three lines.
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const NextRehearsalWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
  'widget';
  const p = model.theme[env.colorScheme === 'dark' ? 'dark' : 'light'];
  const b = p[model.slots.rehearsal];
  const r = model.nextRehearsal;
  const family = env.widgetFamily;
  const ready = model.state === 'ready';

  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(r?.url ?? model.urls.app)]}>
        <Text modifiers={[font({ size: 13, weight: 'heavy' }), lineLimit(1)]}>
          {r && ready ? `REHEARSAL · ${r.relative.toUpperCase()}` : 'NEXT REHEARSAL'}
        </Text>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1)]}>
          {!ready ? model.stateMessage ?? 'Open Band Wall' : r ? r.venue ?? r.title : 'None planned'}
        </Text>
        <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>
          {r && ready ? `${r.dateLabel} · ${r.time}` : model.bandName}
        </Text>
      </VStack>
    );
  }

  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });
  const label = (
    <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft), lineLimit(1)]}>REHEARSAL</Text>
  );

  if (!r || !ready) {
    return (
      <VStack alignment="leading" spacing={4} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(ready ? model.urls.calendar : model.urls.app), fill]}>
        {label}
        <Spacer />
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), minimumScaleFactor(0.6), lineLimit(3)]}>
          {ready ? 'None planned yet' : model.stateMessage ?? 'Open Band Wall'}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{model.bandName}</Text>
      </VStack>
    );
  }

  // systemSmall
  const today = r.days === 0;
  const size = today ? 36 : r.countdownUnit === '' ? 40 : 58;
  return (
    <VStack alignment="leading" spacing={0} modifiers={[containerBackground(b.bg, 'widget'), widgetURL(r.url), fill]}>
      {label}
      <Spacer />
      <VStack alignment="leading" spacing={today ? 0 : -size * 0.12}>
        {today && (
          <Text modifiers={[font({ size: 13, weight: 'black' }), kerning(0.5), foregroundStyle(b.ink)]}>TODAY</Text>
        )}
        <Text modifiers={[font({ size, weight: 'black' }), kerning(-size * 0.04), foregroundStyle(b.accent), lineLimit(1), minimumScaleFactor(0.4)]}>
          {today ? r.time : r.countdown}
        </Text>
        {!today && r.countdownUnit !== '' && (
          <Text modifiers={[font({ size: size * 0.24, weight: 'black' }), kerning(0.5), foregroundStyle(b.ink)]}>{r.countdownUnit}</Text>
        )}
      </VStack>
      <Spacer />
      <Text modifiers={[font({ size: 14, weight: 'heavy' }), foregroundStyle(b.ink), lineLimit(1)]}>{r.venue ?? r.title}</Text>
      <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
        {today ? r.place ?? r.title : `${r.weekday} ${r.day} ${r.month} · ${r.time}`}
      </Text>
    </VStack>
  );
};

export default createWidget('NextRehearsal', NextRehearsalWidget);

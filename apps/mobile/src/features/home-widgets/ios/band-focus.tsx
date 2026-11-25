'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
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
 * Band focus: the band's pinned focus, set as a typographic poster.
 *
 * Small — a big accent quote mark, then the focus as large as it fits.
 * Medium — the quote mark in its own column, the focus beside it in heavy
 * type, the period and band underneath.
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const BandFocusWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
  'widget';
  const p = model.theme[env.colorScheme === 'dark' ? 'dark' : 'light'];
  const b = p[model.slots.focus];
  const focus = model.focus;
  const family = env.widgetFamily;
  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });
  const shell = [containerBackground(b.bg, 'widget'), widgetURL(model.urls.band)];
  const label = focus ? `FOCUS · ${focus.periodLabel.toUpperCase()}` : 'FOCUS';

  const caps = (text: string) => (
    <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft), lineLimit(1)]}>{text}</Text>
  );

  // Signed out, no band, locked, or no focus pinned: one friendly poster.
  if (model.state !== 'ready' || !focus) {
    const ready = model.state === 'ready';
    return (
      <VStack alignment="leading" spacing={4} modifiers={[...shell, fill]}>
        {caps('FOCUS')}
        <Spacer />
        <Text modifiers={[font({ size: family === 'systemSmall' ? 22 : 26, weight: 'black' }), foregroundStyle(b.ink), lineLimit(3), minimumScaleFactor(0.6)]}>
          {ready ? 'No focus set' : model.stateMessage ?? 'Open Band Wall'}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(2)]}>
          {ready ? 'Pin one for the week, month or year in Band Wall.' : model.bandName}
        </Text>
      </VStack>
    );
  }

  const quoteMark = (size: number) => (
    <Text modifiers={[font({ size, weight: 'black' }), foregroundStyle(b.accent), lineLimit(1), frame({ height: size * 0.62, alignment: 'topLeading' })]}>
      {'“'}
    </Text>
  );

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[...shell, fill]}>
        {caps(label)}
        <Spacer />
        {quoteMark(48)}
        <Text
          modifiers={[
            font({ size: 22, weight: 'black' }),
            kerning(-0.3),
            foregroundStyle(b.ink),
            lineLimit(4),
            minimumScaleFactor(0.55),
          ]}>
          {focus.text}
        </Text>
        <Spacer />
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{model.bandName}</Text>
      </VStack>
    );
  }

  // systemMedium
  return (
    <HStack alignment="top" spacing={10} modifiers={[...shell, fill]}>
      <VStack alignment="leading" spacing={0} modifiers={[frame({ width: 46, maxHeight: 10000, alignment: 'topLeading' }), padding({ top: 14 })]}>
        {quoteMark(88)}
      </VStack>
      <VStack alignment="leading" spacing={0} modifiers={[fill]}>
        {caps(label)}
        <Spacer />
        <Text
          modifiers={[
            font({ size: 26, weight: 'black' }),
            kerning(-0.4),
            foregroundStyle(b.ink),
            lineLimit(3),
            minimumScaleFactor(0.55),
          ]}>
          {focus.text}
        </Text>
        <Spacer />
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
          {`${model.bandName} · ${focus.periodLabel}`}
        </Text>
      </VStack>
    </HStack>
  );
};

export default createWidget('BandFocus', BandFocusWidget);

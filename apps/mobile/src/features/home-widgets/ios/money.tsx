'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { HStack, Rectangle, Spacer, Text, VStack } from '@expo/ui/swift-ui';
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
 * Band money, on the band's Finances colour.
 *
 * Small — the band fund as one huge figure, with what the band owes you
 * (or this month's net) underneath.
 * Medium — the band fund on the left; this month in, out and net on the
 * right; what you're owed as an inverted pill.
 *
 * The block is one flat colour, so a negative figure reads by its minus sign
 * and weight, never by red (red and green only ever sit on the page canvas).
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const MoneyWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
  'widget';
  const p = model.theme[env.colorScheme === 'dark' ? 'dark' : 'light'];
  const b = p[model.slots.money];
  const money = model.money;
  const family = env.widgetFamily;
  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });
  const shell = [containerBackground(b.bg, 'widget'), widgetURL(money?.url ?? model.urls.finances)];

  const caps = (text: string) => (
    <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft), lineLimit(1)]}>{text}</Text>
  );

  const pill = (text: string) => (
    <Text
      modifiers={[
        font({ size: 11, weight: 'heavy' }),
        foregroundStyle(b.bg),
        padding({ horizontal: 8, vertical: 3 }),
        background(b.ink),
        clipShape('capsule'),
        lineLimit(1),
        minimumScaleFactor(0.7),
      ]}>
      {text}
    </Text>
  );

  if (model.state !== 'ready' || !money) {
    const ready = model.state === 'ready';
    return (
      <VStack alignment="leading" spacing={4} modifiers={[...shell, fill]}>
        {caps('BAND MONEY')}
        <Spacer />
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), lineLimit(3), minimumScaleFactor(0.6)]}>
          {ready ? 'Money is admin-only' : model.stateMessage ?? 'Open Band Wall'}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(2)]}>
          {ready ? 'Ask an admin if you need to see the band fund.' : model.bandName}
        </Text>
      </VStack>
    );
  }

  // Negative money gets the heaviest weight; positive sits one step lighter.
  const fund = (size: number) => (
    <Text
      modifiers={[
        font({ size, weight: 'black' }),
        kerning(-size * 0.03),
        foregroundStyle(money.bandFundNegative ? b.ink : b.accent),
        lineLimit(1),
        minimumScaleFactor(0.35),
      ]}>
      {money.bandFundShort}
    </Text>
  );

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[...shell, fill]}>
        {caps('BAND FUND')}
        <Spacer />
        {fund(40)}
        {money.bandFundNegative && (
          <Text modifiers={[font({ size: 11, weight: 'black' }), kerning(0.6), foregroundStyle(b.ink)]}>OVERDRAWN</Text>
        )}
        <Spacer />
        {money.owedToMe ? (
          <VStack alignment="leading" spacing={2}>
            {caps('OWED TO YOU')}
            <Text modifiers={[font({ size: 17, weight: 'black' }), foregroundStyle(b.ink), lineLimit(1), minimumScaleFactor(0.6)]}>
              {money.owedToMe}
            </Text>
          </VStack>
        ) : (
          <VStack alignment="leading" spacing={2}>
            {caps(`${money.monthLabel.toUpperCase()} NET`)}
            <Text
              modifiers={[
                font({ size: 17, weight: money.monthNetNegative ? 'black' : 'bold' }),
                foregroundStyle(b.ink),
                lineLimit(1),
                minimumScaleFactor(0.6),
              ]}>
              {money.monthNet}
            </Text>
          </VStack>
        )}
      </VStack>
    );
  }

  // systemMedium
  const row = (label: string, value: string, strong: boolean) => (
    <HStack spacing={8}>
      {caps(label)}
      <Spacer />
      <Text
        modifiers={[
          font({ size: 16, weight: strong ? 'black' : 'bold' }),
          foregroundStyle(b.ink),
          lineLimit(1),
          minimumScaleFactor(0.6),
        ]}>
        {value}
      </Text>
    </HStack>
  );

  return (
    <HStack spacing={16} modifiers={[...shell, fill]}>
      <VStack alignment="leading" spacing={0} modifiers={[frame({ width: 150, maxHeight: 10000, alignment: 'topLeading' })]}>
        {caps('BAND FUND')}
        <Spacer />
        {fund(38)}
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
          {money.bandFundNegative ? 'Overdrawn' : model.bandName}
        </Text>
        <Spacer />
        {money.owedToMe ? pill(`OWED TO YOU ${money.owedToMe}`) : (
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
            {money.owedByBand ? `Band owes ${money.owedByBand}` : 'Nobody is owed'}
          </Text>
        )}
      </VStack>
      <VStack alignment="leading" spacing={7} modifiers={[fill]}>
        {caps(money.monthLabel.toUpperCase())}
        <Spacer />
        {row('IN', money.monthIn, false)}
        <Rectangle modifiers={[foregroundStyle(b.soft), frame({ maxWidth: 10000, height: 1 })]} />
        {row('OUT', money.monthOut, false)}
        <Rectangle modifiers={[foregroundStyle(b.soft), frame({ maxWidth: 10000, height: 1 })]} />
        {row('NET', money.monthNet, true)}
      </VStack>
    </HStack>
  );
};

export default createWidget('Money', MoneyWidget);

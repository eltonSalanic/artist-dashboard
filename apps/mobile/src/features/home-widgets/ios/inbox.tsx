'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { AccessoryWidgetBackground, HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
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
 * Inbox: mentions and paybacks waiting for you.
 *
 * Small — the count, huge, and who sent the latest.
 * Medium — the count beside the two latest, each who, what kind and the
 * words that matter.
 * Lock screen (circular) — a tray symbol over the count.
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const InboxWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
  'widget';
  const p = model.theme[env.colorScheme === 'dark' ? 'dark' : 'light'];
  const b = p[model.slots.inbox];
  const inbox = model.inbox;
  const count = inbox.count;
  const latest = inbox.items[0];
  const family = env.widgetFamily;
  const ready = model.state === 'ready';

  const kindLabel = (kind: string) =>
    kind === 'MENTION' ? 'MENTION' : kind === 'PAYBACK' ? 'OWED' : kind === 'POLL' ? 'AVAILABILITY' : 'PAID BACK';
  const verb = (kind: string) =>
    kind === 'MENTION'
      ? 'mentioned you'
      : kind === 'PAYBACK'
        ? 'paid · owed back'
        : kind === 'POLL'
          ? 'asked when you’re free'
          : 'paid you back';
  const countText = count > 99 ? '99+' : String(count);

  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[widgetURL(model.urls.inbox)]}>
        <AccessoryWidgetBackground />
        <VStack spacing={1}>
          <Image systemName={count > 0 ? 'tray.full.fill' : 'tray'} size={14} />
          <Text modifiers={[font({ size: 20, weight: 'heavy' }), lineLimit(1), minimumScaleFactor(0.5)]}>
            {ready ? countText : '0'}
          </Text>
        </VStack>
      </ZStack>
    );
  }

  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });
  const shell = [containerBackground(b.bg, 'widget'), widgetURL(model.urls.inbox)];

  const caps = (text: string) => (
    <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft), lineLimit(1)]}>{text}</Text>
  );

  if (!ready) {
    return (
      <VStack alignment="leading" spacing={4} modifiers={[...shell, fill]}>
        {caps('INBOX')}
        <Spacer />
        <Text modifiers={[font({ size: 20, weight: 'black' }), foregroundStyle(b.ink), lineLimit(4), minimumScaleFactor(0.6)]}>
          {model.stateMessage ?? 'Open Band Wall'}
        </Text>
      </VStack>
    );
  }

  const bigCount = (size: number) => (
    <Text modifiers={[font({ size, weight: 'black' }), kerning(-size * 0.04), foregroundStyle(b.accent), lineLimit(1), minimumScaleFactor(0.4)]}>
      {countText}
    </Text>
  );
  const unit = count === 0 ? 'ALL CLEAR' : 'WAITING';

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[...shell, fill]}>
        {caps('INBOX')}
        <Spacer />
        {bigCount(64)}
        <Text modifiers={[font({ size: 13, weight: 'black' }), kerning(0.5), foregroundStyle(b.ink)]}>{unit}</Text>
        <Spacer />
        {latest ? (
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ size: 14, weight: 'heavy' }), foregroundStyle(b.ink), lineLimit(1)]}>{latest.actor}</Text>
            <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
              {`${verb(latest.kind)} · ${latest.ago}`}
            </Text>
          </VStack>
        ) : (
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(2)]}>
            Nothing waiting for you.
          </Text>
        )}
      </VStack>
    );
  }

  // systemMedium
  return (
    <HStack spacing={14} modifiers={[...shell, fill]}>
      <VStack alignment="leading" spacing={0} modifiers={[frame({ width: 96, maxHeight: 10000, alignment: 'topLeading' })]}>
        {caps('INBOX')}
        <Spacer />
        {bigCount(64)}
        <Text modifiers={[font({ size: 13, weight: 'black' }), kerning(0.5), foregroundStyle(b.ink), lineLimit(1), minimumScaleFactor(0.7)]}>
          {unit}
        </Text>
      </VStack>
      <VStack alignment="leading" spacing={8} modifiers={[fill]}>
        {inbox.items.length === 0 ? (
          <VStack alignment="leading" spacing={2} modifiers={[fill]}>
            <Spacer />
            <Text modifiers={[font({ size: 20, weight: 'black' }), foregroundStyle(b.ink), lineLimit(2)]}>All caught up</Text>
            <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(2)]}>
              Mentions and paybacks land here.
            </Text>
          </VStack>
        ) : (
          inbox.items.slice(0, 2).map((item, i) => (
            <VStack key={item.id} alignment="leading" spacing={2}>
              {i > 0 && <Rectangle modifiers={[foregroundStyle(b.soft), frame({ maxWidth: 10000, height: 1 })]} />}
              <HStack spacing={6}>
                {caps(kindLabel(item.kind))}
                <Spacer />
                <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{item.ago}</Text>
              </HStack>
              <Text modifiers={[font({ size: 14, weight: 'heavy' }), foregroundStyle(b.ink), lineLimit(1)]}>
                {item.kind === 'MENTION' && item.excerpt !== '' ? item.excerpt : item.title}
              </Text>
              <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
                {item.kind === 'MENTION' && item.excerpt !== '' ? `${item.actor} · ${item.title}` : item.actor}
              </Text>
            </VStack>
          ))
        )}
        {count > 2 && inbox.items.length > 0 && (
          <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.6), foregroundStyle(b.soft)]}>{`+${count - 2} MORE`}</Text>
        )}
      </VStack>
    </HStack>
  );
};

export default createWidget('Inbox', InboxWidget);

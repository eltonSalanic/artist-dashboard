'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { HStack, Image, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  background,
  clipShape,
  containerBackground,
  fixedSize,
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
 * Next show: a countdown poster.
 *
 * Small — the number of days, huge, on the band's Shows colour.
 * Medium — the countdown beside the date, venue and status.
 * Large — the next show as a poster, then the ones after it.
 * Lock screen — days left in a ring, the show on a line.
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const NextShowWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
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
  const b = p[model.slots.shows];

  // The band's mascot, in a lane kept free on the right so it never covers
  // text (see MascotStyle). Pictures come from the shared folder the app
  // copied them into; none until then.
  const mm = model.mascot;
  const mg = env.widgetContentMargins ? env.widgetContentMargins : { top: 16, bottom: 16, leading: 16, trailing: 16 };
  const mascotOn = !!(mm && mm.dir && mm.style !== 'off');
  // Two placements: 'peek' keeps a lane free on the right on every size;
  // 'stand' only goes on the large size, in the corner the list leaves free
  // by showing one row fewer.
  const lane = mascotOn && mm.style === 'peek';
  const corner = mascotOn && mm.style !== 'peek';
  const LANE = 56;
  const withMascot = (view: React.JSX.Element, dark: boolean, big: boolean) => {
    if (!mascotOn || (corner && !big)) return view;
    const pose = lane ? 'peek' : 'hero';
    const ratios: Record<string, number> = {
      'dez-peek': 240 / 175, 'dez-hero': 158 / 300, 'bunz-peek': 240 / 102, 'bunz-hero': 213 / 287,
    };
    const ratio = ratios[mm.name + '-' + pose] || 1;
    // Bunz's pigtails make her read bigger than Dez at the same height.
    const scale = mm.name === 'bunz' ? 0.85 : 1;
    const laneW = big ? LANE : 46;
    const w = pose === 'peek' ? (laneW + 6) * scale : 62 * ratio * scale;
    const h = w / ratio;
    const picture = (
      <Image
        uiImage={`${mm.dir}/${mm.name}-${pose}-${dark ? 'light' : 'ink'}.png`}
        modifiers={[resizable(), frame({ width: w, height: h })]}
      />
    );
    // Peeking heads sit on the bottom edge; standing figures just inside it.
    const y = pose === 'peek' ? mg.bottom + 1 : mg.bottom - 6;
    if (!big) {
      return (
        <HStack spacing={6} alignment="bottom">
          {view}
          <VStack spacing={0} modifiers={[frame({ width: laneW, maxHeight: 10000, alignment: 'bottom' }), offset({ x: mg.trailing - 6, y })]}>
            <Spacer />
            {picture}
          </VStack>
        </HStack>
      );
    }
    return (
      <ZStack alignment="bottomTrailing">
        {view}
        <VStack spacing={0} modifiers={[frame({ width: LANE, alignment: 'bottom' }), offset({ x: mg.trailing - 12, y })]}>
          {picture}
        </VStack>
      </ZStack>
    );
  };

  const show = model.nextShow;
  const family = env.widgetFamily;

  if (family === 'accessoryInline') {
    return (
      <Text>
        {show ? `${show.relative} · ${show.venue ?? show.title}` : 'No shows booked'}
      </Text>
    );
  }
  if (family === 'accessoryCircular') {
    return (
      <VStack spacing={0} modifiers={[widgetURL(show?.url ?? model.urls.app)]}>
        <Text modifiers={[font({ size: 22, weight: 'heavy' }), minimumScaleFactor(0.5), lineLimit(1)]}>
          {show ? (show.days === 0 ? 'NOW' : String(show.days)) : '0'}
        </Text>
        <Text modifiers={[font({ size: 9, weight: 'semibold' })]}>
          {show ? (show.days === 1 ? 'DAY' : show.days === 0 ? 'SHOW' : 'DAYS') : 'SHOWS'}
        </Text>
      </VStack>
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(show?.url ?? model.urls.app)]}>
        <Text modifiers={[font({ size: 13, weight: 'heavy' }), lineLimit(1)]}>
          {show ? `${show.relative.toUpperCase()}` : 'NEXT SHOW'}
        </Text>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1)]}>
          {show ? show.venue ?? show.title : 'Nothing booked'}
        </Text>
        <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>
          {show ? `${show.dateLabel} · ${show.time}` : model.bandName}
        </Text>
      </VStack>
    );
  }

  const shell = [containerBackground(b.bg, 'widget'), widgetURL(show?.url ?? model.urls.app)];

  if (!show || model.state !== 'ready') {
    return (
      <VStack alignment="leading" spacing={4} modifiers={[...shell, frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <Text modifiers={[font({ size: 12, weight: 'heavy' }), kerning(0.6), foregroundStyle(b.soft)]}>NEXT SHOW</Text>
        <Spacer />
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), minimumScaleFactor(0.6)]}>
          {model.stateMessage ?? 'Nothing booked yet'}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft)]}>{model.bandName}</Text>
      </VStack>
    );
  }

  const countdown = (size: number) => (
    <VStack alignment="leading" spacing={-size * 0.12}>
      <Text
        modifiers={[
          font({ size, weight: 'black' }),
          kerning(-size * 0.04),
          foregroundStyle(b.accent),
          lineLimit(1),
          minimumScaleFactor(0.4),
        ]}>
        {show.countdown}
      </Text>
      {show.countdownUnit !== '' && (
        <Text modifiers={[font({ size: size * 0.24, weight: 'black' }), kerning(0.5), foregroundStyle(b.ink)]}>
          {show.countdownUnit}
        </Text>
      )}
    </VStack>
  );

  const statusPill = show.status ? (
    <Text
      modifiers={[
        font({ size: 11, weight: 'bold' }),
        foregroundStyle(b.bg),
        padding({ horizontal: 7, vertical: 3 }),
        background(b.ink),
        clipShape('capsule'),
        lineLimit(1),
        fixedSize(),
      ]}>
      {show.status.label}
    </Text>
  ) : null;

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[...shell, frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft)]}>NEXT SHOW</Text>
        <Spacer />
        {countdown(show.countdownUnit === '' ? 40 : 58)}
        <Spacer />
        <Text modifiers={[font({ size: 14, weight: 'heavy' }), foregroundStyle(b.ink), lineLimit(1)]}>
          {show.venue ?? show.title}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
          {`${show.weekday} ${show.day} ${show.month} · ${show.time}`}
        </Text>
      </VStack>
    );
  }

  if (family === 'systemMedium') {
    return withMascot(
      <HStack spacing={14} modifiers={[...shell]}>
        <VStack alignment="leading" spacing={0} modifiers={[frame({ width: 112, maxHeight: 10000, alignment: 'leading' })]}>
          <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft)]}>NEXT SHOW</Text>
          <Spacer />
          {countdown(show.countdownUnit === '' ? 38 : 64)}
        </VStack>
        <VStack alignment="leading" spacing={3} modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
          <HStack spacing={6}>
            <Text modifiers={[font({ size: 12, weight: 'heavy' }), foregroundStyle(b.ink)]}>
              {`${show.weekday} ${show.day} ${show.month}`}
            </Text>
            <Spacer />
            {statusPill}
          </HStack>
          <Spacer />
          <Text modifiers={[font({ size: 20, weight: 'black' }), foregroundStyle(b.ink), lineLimit(2), minimumScaleFactor(0.7)]}>
            {show.venue ?? show.title}
          </Text>
          {show.venue != null && show.venue !== show.title && (
            <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{show.title}</Text>
          )}
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
            {show.place ? `${show.time} · ${show.place}` : show.time}
          </Text>
        </VStack>
      </HStack>
    , b.dark, false);
  }

  // systemLarge
  return withMascot(
    <VStack alignment="leading" spacing={0} modifiers={[containerBackground(p.canvas, 'widget'), widgetURL(show.url), padding({ top: -((env.widgetContentMargins ? env.widgetContentMargins.top : 16) + 1), bottom: -((env.widgetContentMargins ? env.widgetContentMargins.bottom : 16) + 1), leading: -((env.widgetContentMargins ? env.widgetContentMargins.leading : 16) + 1), trailing: -((env.widgetContentMargins ? env.widgetContentMargins.trailing : 16) + 1) })]}>
      <VStack alignment="leading" spacing={6} modifiers={[padding({ all: 16 }), frame({ maxWidth: 10000, alignment: 'leading' }), background(b.bg)]}>
        <HStack>
          <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(b.soft)]}>NEXT SHOW</Text>
          <Spacer />
          {statusPill}
        </HStack>
        <HStack alignment="bottom" spacing={12}>
          {countdown(show.countdownUnit === '' ? 44 : 78)}
          <Spacer />
          <VStack alignment="trailing" spacing={0}>
            <Text modifiers={[font({ size: 13, weight: 'heavy' }), foregroundStyle(b.soft)]}>{show.weekday}</Text>
            <Text modifiers={[font({ size: 36, weight: 'black' }), foregroundStyle(b.ink)]}>{show.day}</Text>
            <Text modifiers={[font({ size: 13, weight: 'heavy' }), foregroundStyle(b.soft)]}>{show.month}</Text>
          </VStack>
        </HStack>
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), lineLimit(1), minimumScaleFactor(0.7)]}>
          {show.venue ?? show.title}
        </Text>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
          {show.place ? `${show.time} · ${show.place}` : show.time}
        </Text>
      </VStack>
      <VStack alignment="leading" spacing={0} modifiers={[padding({ leading: 16, trailing: lane ? LANE + 4 : 16, top: 12, bottom: 12 }), frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}>
        <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(p.soft), padding({ bottom: 6 })]}>
          {model.laterShows.length > 0 ? 'AFTER THAT' : 'NOTHING ELSE BOOKED YET'}
        </Text>
        {model.laterShows.slice(0, corner ? 2 : 3).map((later) => (
          <HStack key={later.id} spacing={12} modifiers={[padding({ vertical: 5 })]}>
            <VStack spacing={-2} modifiers={[frame({ width: 34 })]}>
              <Text modifiers={[font({ size: 10, weight: 'heavy' }), foregroundStyle(p.soft)]}>{later.weekday}</Text>
              <Text modifiers={[font({ size: 20, weight: 'black' }), foregroundStyle(p.ink)]}>{later.day}</Text>
            </VStack>
            <VStack alignment="leading" spacing={1}>
              <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(p.ink), lineLimit(1)]}>{later.venue ?? later.title}</Text>
              <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(p.soft), lineLimit(1)]}>
                {later.place ? `${later.month} ${later.day} · ${later.place}` : `${later.month} ${later.day} · ${later.time}`}
              </Text>
            </VStack>
            <Spacer />
            {later.status && (
              <ZStack modifiers={[frame({ width: 8, height: 8 })]}>
                <Rectangle modifiers={[foregroundStyle(later.status.color), clipShape('circle')]} />
              </ZStack>
            )}
          </HStack>
        ))}
        <Spacer />
      </VStack>
    </VStack>
  , env.colorScheme === 'dark', true);
};

export default createWidget('NextShow', NextShowWidget);

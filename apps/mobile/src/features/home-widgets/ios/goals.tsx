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
 * Goals: how far along each goal is.
 *
 * Small — the top goal as one huge percentage, its bar and its title.
 * Medium — up to three goals, each a title, a bar and "3 of 5".
 * Large — the band's overall progress big on the Goals colour, then up to
 * six goals with bars on the page canvas.
 *
 * Bars have fixed widths (a widget has no geometry reader); each sits beside
 * a trailing figure and a Spacer, so a narrower phone only loses slack.
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const GoalsWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
  'widget';
  const p = model.theme[env.colorScheme === 'dark' ? 'dark' : 'light'];
  const b = p[model.slots.goals];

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

  const goals = model.goals;
  const family = env.widgetFamily;
  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });
  const top = goals[0];
  const shell = [containerBackground(b.bg, 'widget'), widgetURL(top && family === 'systemSmall' ? top.url : model.urls.band)];

  const pct = (progress: number) => `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`;

  const caps = (text: string, color: string) => (
    <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(color), lineLimit(1)]}>{text}</Text>
  );

  const bar = (progress: number, width: number, height: number, ink: string, track: string) => {
    const clamped = Math.max(0, Math.min(1, progress));
    return (
      <ZStack alignment="leading" modifiers={[frame({ width, height })]}>
        <Rectangle modifiers={[foregroundStyle(track), frame({ width, height }), clipShape('capsule')]} />
        {clamped > 0 && (
          <Rectangle modifiers={[foregroundStyle(ink), frame({ width: Math.max(height, width * clamped), height }), clipShape('capsule')]} />
        )}
      </ZStack>
    );
  };

  if (model.state !== 'ready' || !top) {
    const ready = model.state === 'ready';
    return (
      <VStack alignment="leading" spacing={4} modifiers={[...shell, fill]}>
        {caps('GOALS', b.soft)}
        <Spacer />
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), lineLimit(3), minimumScaleFactor(0.6)]}>
          {ready ? 'No goals yet' : model.stateMessage ?? 'Open Band Wall'}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(2)]}>
          {ready ? 'Set one for the month or year in Band Wall.' : model.bandName}
        </Text>
      </VStack>
    );
  }

  if (family === 'systemSmall') {
    const more = goals.length - 1;
    return (
      <VStack alignment="leading" spacing={0} modifiers={[...shell, fill]}>
        {caps(`GOAL · ${top.periodLabel.toUpperCase()}`, b.soft)}
        <Spacer />
        <Text modifiers={[font({ size: 52, weight: 'black' }), kerning(-2), foregroundStyle(b.accent), lineLimit(1), minimumScaleFactor(0.5)]}>
          {pct(top.progress)}
        </Text>
        {bar(top.progress, 120, 6, b.ink, b.soft)}
        <Spacer />
        <Text modifiers={[font({ size: 14, weight: 'heavy' }), foregroundStyle(b.ink), lineLimit(2)]}>{top.title}</Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
          {more > 0 ? `${top.progressLabel} · +${more} more` : top.progressLabel}
        </Text>
      </VStack>
    );
  }

  if (family === 'systemMedium') {
    return (
      <VStack alignment="leading" spacing={0} modifiers={[...shell, fill]}>
        <HStack>
          {caps('GOALS', b.soft)}
          <Spacer />
          {caps(goals.length === 1 ? '1 OPEN' : `${goals.length} OPEN`, b.soft)}
        </HStack>
        <Spacer />
        <VStack alignment="leading" spacing={9}>
          {goals.slice(0, 3).map((goal) => (
            <VStack key={goal.id} alignment="leading" spacing={4}>
              <HStack spacing={8}>
                <Text modifiers={[font({ size: 14, weight: 'heavy' }), foregroundStyle(b.ink), lineLimit(1)]}>{goal.title}</Text>
                <Spacer />
                <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{goal.progressLabel}</Text>
              </HStack>
              <HStack spacing={8}>
                {bar(goal.progress, 236, 6, b.ink, b.soft)}
                <Spacer />
                <Text modifiers={[font({ size: 12, weight: 'black' }), foregroundStyle(b.ink), lineLimit(1)]}>{pct(goal.progress)}</Text>
              </HStack>
            </VStack>
          ))}
        </VStack>
        <Spacer />
      </VStack>
    );
  }

  // systemLarge: overall progress on the colour block, the list on the canvas.
  const done = goals.reduce((sum, g) => sum + g.done, 0);
  const total = goals.reduce((sum, g) => sum + g.total, 0);
  const overall = total === 0 ? 0 : done / total;
  return withMascot(
    <VStack alignment="leading" spacing={0} modifiers={[containerBackground(p.canvas, 'widget'), widgetURL(model.urls.band), padding({ top: -((env.widgetContentMargins ? env.widgetContentMargins.top : 16) + 1), bottom: -((env.widgetContentMargins ? env.widgetContentMargins.bottom : 16) + 1), leading: -((env.widgetContentMargins ? env.widgetContentMargins.leading : 16) + 1), trailing: -((env.widgetContentMargins ? env.widgetContentMargins.trailing : 16) + 1) })]}>
      <VStack alignment="leading" spacing={4} modifiers={[padding({ all: 16 }), frame({ maxWidth: 10000, alignment: 'leading' }), background(b.bg)]}>
        <HStack>
          {caps('GOALS', b.soft)}
          <Spacer />
          {caps(model.bandName.toUpperCase(), b.soft)}
        </HStack>
        <HStack alignment="bottom" spacing={10}>
          <Text modifiers={[font({ size: 60, weight: 'black' }), kerning(-2.4), foregroundStyle(b.accent), lineLimit(1), minimumScaleFactor(0.5)]}>
            {pct(overall)}
          </Text>
          <VStack alignment="leading" spacing={0} modifiers={[padding({ bottom: 10 })]}>
            <Text modifiers={[font({ size: 13, weight: 'black' }), foregroundStyle(b.ink), lineLimit(1)]}>
              {total === 0 ? 'NO TASKS YET' : `${done} OF ${total} TASKS`}
            </Text>
            <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
              {goals.length === 1 ? 'across 1 goal' : `across ${goals.length} goals`}
            </Text>
          </VStack>
          <Spacer />
        </HStack>
      </VStack>
      <VStack alignment="leading" spacing={0} modifiers={[padding({ horizontal: 16, top: 10, bottom: 12 }), fill]}>
        {goals.slice(0, corner ? 3 : 6).map((goal, i) => (
          <VStack key={goal.id} alignment="leading" spacing={4} modifiers={[padding({ vertical: 3 })]}>
            {i > 0 && <Rectangle modifiers={[foregroundStyle(p.rule), frame({ maxWidth: 10000, height: 1 })]} />}
            <HStack spacing={8}>
              <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(p.ink), lineLimit(1)]}>{goal.title}</Text>
              <Spacer />
              <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(p.soft), lineLimit(1)]}>
                {`${goal.progressLabel} · ${goal.periodLabel}`}
              </Text>
            </HStack>
            <HStack spacing={8}>
              {bar(goal.progress, 236, 5, b.bg, p.rule)}
              <Spacer />
              <Text modifiers={[font({ size: 12, weight: 'black' }), foregroundStyle(p.ink), lineLimit(1)]}>{pct(goal.progress)}</Text>
            </HStack>
          </VStack>
        ))}
        <Spacer />
      </VStack>
    </VStack>
  , env.colorScheme === 'dark');
};

export default createWidget('Goals', GoalsWidget);

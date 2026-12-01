'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import { HStack, Image, Link, Rectangle, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  background,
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
 * Band notes.
 *
 * Medium — the latest note on the band's Notes colour: its title big, the
 * start of the body under it. The whole widget opens that note.
 * Large — the latest note as a header block, then up to three more titles on
 * the page, each opening its own note.
 *
 * Everything this function uses has to be declared inside it: the widget
 * runtime only receives the function body (see the 'widget' directive).
 */
const NotesWidget = (model: HomeWidgetModel, env: WidgetEnvironment) => {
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
  const b = p[model.slots.notes];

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

  const notes = model.notes;
  const family = env.widgetFamily;
  const fill = frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' });

  const label = (text: string, color: string) => (
    <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.8), foregroundStyle(color), lineLimit(1)]}>{text}</Text>
  );

  if (model.state !== 'ready' || notes.length === 0) {
    return (
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[containerBackground(b.bg, 'widget'), widgetURL(model.urls.band), fill]}>
        {label('BAND NOTES', b.soft)}
        <Spacer />
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), minimumScaleFactor(0.6), lineLimit(3)]}>
          {model.stateMessage ?? 'No notes yet'}
        </Text>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>
          {model.state === 'ready' ? 'Setlists, lyrics, plans: write one in the app.' : model.bandName}
        </Text>
      </VStack>
    );
  }

  const latest = notes[0];

  if (family !== 'systemLarge') {
    // systemMedium
    return (
      <VStack
        alignment="leading"
        spacing={0}
        modifiers={[containerBackground(b.bg, 'widget'), widgetURL(latest.url), fill]}>
        <HStack spacing={6}>
          {label('LATEST NOTE', b.soft)}
          <Spacer />
          <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{latest.edited}</Text>
        </HStack>
        <Spacer />
        <Text modifiers={[font({ size: 22, weight: 'black' }), foregroundStyle(b.ink), lineLimit(latest.excerpt ? 1 : 2), minimumScaleFactor(0.7)]}>
          {latest.title}
        </Text>
        {latest.excerpt !== '' && (
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(3), padding({ top: 3 })]}>
            {latest.excerpt}
          </Text>
        )}
        <Spacer />
        {notes.length > 1 && (
          <Text modifiers={[font({ size: 11, weight: 'heavy' }), kerning(0.4), foregroundStyle(b.accent), lineLimit(1)]}>
            {`ALSO · ${notes[1].title.toUpperCase()}`}
          </Text>
        )}
      </VStack>
    );
  }

  // systemLarge
  const more = notes.slice(1, corner ? 3 : 4);
  return withMascot(
    <VStack
      alignment="leading"
      spacing={0}
      modifiers={[containerBackground(p.canvas, 'widget'), widgetURL(latest.url), padding({ top: -((env.widgetContentMargins ? env.widgetContentMargins.top : 16) + 1), bottom: -((env.widgetContentMargins ? env.widgetContentMargins.bottom : 16) + 1), leading: -((env.widgetContentMargins ? env.widgetContentMargins.leading : 16) + 1), trailing: -((env.widgetContentMargins ? env.widgetContentMargins.trailing : 16) + 1) })]}>
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[padding({ all: 16 }), frame({ maxWidth: 10000, alignment: 'leading' }), background(b.bg)]}>
        <HStack spacing={6}>
          {label('LATEST NOTE', b.soft)}
          <Spacer />
          <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(1)]}>{latest.edited}</Text>
        </HStack>
        <Text modifiers={[font({ size: 26, weight: 'black' }), foregroundStyle(b.ink), lineLimit(2), minimumScaleFactor(0.7), padding({ top: 6 })]}>
          {latest.title}
        </Text>
        {latest.excerpt !== '' && (
          <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(b.soft), lineLimit(more.length > 0 ? 4 : 9)]}>
            {latest.excerpt}
          </Text>
        )}
      </VStack>
      <VStack alignment="leading" spacing={0} modifiers={[padding({ horizontal: 16, top: 12, bottom: 12 }), fill]}>
        {label(more.length > 0 ? 'MORE NOTES' : 'NO OTHER NOTES YET', p.soft)}
        <VStack alignment="leading" spacing={0} modifiers={[padding({ top: 4 })]}>
          {more.map((n, i) => (
            <Link key={n.id} destination={n.url}>
              <VStack alignment="leading" spacing={0}>
                {i > 0 && <Rectangle modifiers={[frame({ height: 1 }), foregroundStyle(p.rule)]} />}
                <VStack alignment="leading" spacing={1} modifiers={[padding({ vertical: 7 }), frame({ maxWidth: 10000, alignment: 'leading' })]}>
                  <Text modifiers={[font({ size: 16, weight: 'heavy' }), foregroundStyle(p.ink), lineLimit(1)]}>{n.title}</Text>
                  <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(p.soft), lineLimit(1)]}>
                    {n.excerpt ? `${n.edited} · ${n.excerpt}` : n.edited}
                  </Text>
                </VStack>
              </VStack>
            </Link>
          ))}
        </VStack>
        <Spacer />
      </VStack>
    </VStack>
  , env.colorScheme === 'dark');
};

export default createWidget('Notes', NotesWidget);

'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import type { WidgetInfo, WidgetRepresentation } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { NextShowAndroid } from './next-show';
import { MascotAndroid } from './mascot';
import { UpNextAndroid } from './up-next';
import { MyTodosAndroid } from './my-todos';
import { RemindersAndroid } from './reminders';
import { BandFocusAndroid } from './band-focus';
import { GoalsAndroid } from './goals';
import { MoneyAndroid } from './money';
import { ActivityAndroid } from './activity';
import { InboxAndroid } from './inbox';
import { NotesAndroid } from './notes';
import { BandGlanceAndroid } from './band-glance';
import { NextRehearsalAndroid } from './next-rehearsal';
import type { Scheme } from './theme';
import { MASCOT_LANE, withMascot } from './mascot-corner';

type Renderer = (props: { model: HomeWidgetModel; scheme: Scheme; width: number; height: number; reserveRight?: number; fewerRows?: boolean }) => React.JSX.Element;

/**
 * Every Android widget, by the `name` in home-widgets.config.js. Add a widget
 * here and there.
 */
const RENDERERS: Record<string, Renderer> = {
  NextShow: NextShowAndroid,
  UpNext: UpNextAndroid,
  MyTodos: MyTodosAndroid,
  Reminders: RemindersAndroid,
  BandFocus: BandFocusAndroid,
  Goals: GoalsAndroid,
  Money: MoneyAndroid,
  Activity: ActivityAndroid,
  Inbox: InboxAndroid,
  Notes: NotesAndroid,
  BandGlance: BandGlanceAndroid,
  NextRehearsal: NextRehearsalAndroid,
  Mascot: MascotAndroid,
};

export const ANDROID_WIDGET_NAMES = Object.keys(RENDERERS);

/** Light and dark versions; the launcher picks one with the system theme. */
export function renderAndroidWidget(
  name: string,
  model: HomeWidgetModel,
  info: Pick<WidgetInfo, 'width' | 'height'>,
): WidgetRepresentation {
  const Render = RENDERERS[name];
  if (!Render) throw new Error(`No Android widget named ${name}`);
  const draw = (scheme: Scheme) => {
    const slot = MASCOT_ON[name];
    // The mascot sits on the medium and large sizes only: a 2×2 has no room.
    const big = info.height >= 280;
    const style = model.mascot.style;
    // 'peek' keeps a lane free on the right on every size; 'stand' only goes
    // on the large size, where the list shows one row fewer to make room.
    const on = !!slot && info.width >= 250 && style !== 'off' && (style === 'peek' || big);
    const lane = on && style === 'peek';
    const view = (
      <Render model={model} scheme={scheme} width={info.width} height={info.height} reserveRight={lane ? MASCOT_LANE : 0} fewerRows={on && !lane} />
    );
    if (!on || !slot) return view;
    // Large widgets put the corner on the page canvas, medium ones on the block.
    const dark = big ? scheme === 'dark' : model.theme[scheme][model.slots[slot]].dark;
    return withMascot(model, view, dark, big);
  };
  return { light: draw('light'), dark: draw('dark') };
}

/** Widgets with the mascot in the corner, and the palette slot they paint with. */
const MASCOT_ON: Record<string, keyof HomeWidgetModel['slots'] | undefined> = {
  NextShow: 'shows',
  MyTodos: 'todos',
  UpNext: 'agenda',
  Goals: 'goals',
  Activity: 'activity',
  Notes: 'notes',
};

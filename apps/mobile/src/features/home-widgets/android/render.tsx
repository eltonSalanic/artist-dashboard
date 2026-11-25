'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import type { WidgetInfo, WidgetRepresentation } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { NextShowAndroid } from './next-show';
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

type Renderer = (props: { model: HomeWidgetModel; scheme: Scheme; width: number; height: number }) => React.JSX.Element;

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
  return {
    light: <Render model={model} scheme="light" width={info.width} height={info.height} />,
    dark: <Render model={model} scheme="dark" width={info.width} height={info.height} />,
  };
}

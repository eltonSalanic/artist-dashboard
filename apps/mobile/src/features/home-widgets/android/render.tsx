import type { WidgetInfo, WidgetRepresentation } from 'react-native-android-widget';
import type { HomeWidgetModel } from '../model';
import { NextShowAndroid } from './next-show';
import type { Scheme } from './theme';

type Renderer = (props: { model: HomeWidgetModel; scheme: Scheme; width: number; height: number }) => React.JSX.Element;

/**
 * Every Android widget, by the `name` in home-widgets.config.js. Add a widget
 * here and there.
 */
const RENDERERS: Record<string, Renderer> = {
  NextShow: NextShowAndroid,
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

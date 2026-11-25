'use no memo';
// Widgets are not React components: iOS serializes these functions for the
// widget runtime and Android calls them to build a tree, so the React
// Compiler's memo hooks must stay out.
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { readSource } from '../publish.android';
import { modelAt, type WidgetSource } from '../source';
import { renderAndroidWidget } from './render';

const SIGNED_OUT: WidgetSource = { kind: 'empty', state: 'signedOut' };

/**
 * Android asks for a widget to be drawn when it's added, resized, and every 30
 * minutes. This runs headless (no screen, maybe no app open): it reads the
 * source the app last published and draws the widget for the current moment.
 * Taps are OPEN_URI deep links handled by the OS, so WIDGET_CLICK has nothing
 * to do.
 */
export async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return;
  const source = (await readSource()) ?? SIGNED_OUT;
  renderWidget(renderAndroidWidget(widgetInfo.widgetName, modelAt(source, new Date()), widgetInfo));
}

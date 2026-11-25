import AsyncStorage from '@react-native-async-storage/async-storage';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { ANDROID_WIDGET_NAMES, renderAndroidWidget } from './android/render';
import { modelAt, type WidgetSource } from './source';

export const SOURCE_KEY = 'bandwall.homeWidgets.source';

/**
 * Stores the source for the headless task (which renders on its own schedule:
 * when a widget is added, resized, or every 30 minutes) and redraws every
 * widget on the home screen now.
 */
export async function publishWidgets(source: WidgetSource): Promise<void> {
  await AsyncStorage.setItem(SOURCE_KEY, JSON.stringify(source));
  await Promise.all(
    ANDROID_WIDGET_NAMES.map((widgetName) =>
      requestWidgetUpdate({
        widgetName,
        renderWidget: (info) => renderAndroidWidget(widgetName, modelAt(source, new Date()), info),
      }),
    ),
  );
}

export async function readSource(): Promise<WidgetSource | null> {
  const raw = await AsyncStorage.getItem(SOURCE_KEY);
  return raw ? (JSON.parse(raw) as WidgetSource) : null;
}

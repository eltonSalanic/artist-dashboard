import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { requestPinWidget, WidgetPreview } from 'react-native-android-widget';
import { useThemeColors } from '@/theme';
import { ANDROID_WIDGET_NAMES, renderAndroidWidget } from './android/render';
import { readSource } from './publish.android';
import { modelAt, type WidgetSource } from './source';

/** Each widget's sizes, in dp: roughly a 2×2, a 4×2 and a 4×4 drop. */
const SIZES = [
  { w: 170, h: 170 },
  { w: 360, h: 170 },
  { w: 360, h: 380 },
];

/**
 * Dev-only. Pin buttons and live previews of every Android widget, drawn by
 * the same native builder the launcher uses. `only` shows one widget's three
 * sizes on one screen (for screenshots); `scheme` picks light or dark.
 */
export function AndroidWidgetGallery({ only, scheme = 'light' }: { only?: string; scheme?: 'light' | 'dark' }) {
  const colors = useThemeColors();
  const [source, setSource] = useState<WidgetSource | null>(null);
  useEffect(() => {
    void readSource().then(setSource);
    const timer = setInterval(() => void readSource().then(setSource), 1500);
    return () => clearInterval(timer);
  }, []);
  const model = source ? modelAt(source, new Date()) : null;
  const names = only ? [only] : ANDROID_WIDGET_NAMES;

  return (
    <>
      {names.map((name) => (
        <View key={name} style={{ gap: 12 }}>
          {only ? null : (
            <Pressable
              onPress={() => void requestPinWidget({ widgetName: name })}
              style={{ padding: 12, borderRadius: 12, backgroundColor: colors.card }}
            >
              <Text style={{ color: colors.foreground, fontSize: 16 }}>Add “{name}” to home screen</Text>
            </Pressable>
          )}
          {model
            ? SIZES.map(({ w, h }) => (
                <WidgetPreview
                  key={`${w}x${h}`}
                  width={w}
                  height={h}
                  renderWidget={() => {
                    const r = renderAndroidWidget(name, model, { width: w, height: h });
                    return 'light' in r ? (scheme === 'dark' && r.dark ? r.dark : r.light) : r;
                  }}
                />
              ))
            : null}
        </View>
      ))}
    </>
  );
}

/** Asks the launcher to add a widget (`/widget-lab?pin=NextShow`). */
export function pinWidget(name: string) {
  void requestPinWidget({ widgetName: name });
}

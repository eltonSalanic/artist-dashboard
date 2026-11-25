import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { requestPinWidget, WidgetPreview } from 'react-native-android-widget';
import { useThemeColors } from '@/theme';
import { ANDROID_WIDGET_NAMES, renderAndroidWidget } from './android/render';
import { readSource } from './publish.android';
import { modelAt, type WidgetSource } from './source';

/** Each widget's sizes, in dp: a 2×2, a 4×2 and a 4×4 drop. */
const SIZES = [
  { w: 170, h: 170 },
  { w: 350, h: 170 },
  { w: 350, h: 380 },
];

/** Dev-only. Pin buttons and live previews of every Android widget. */
export function AndroidWidgetGallery() {
  const colors = useThemeColors();
  const [source, setSource] = useState<WidgetSource | null>(null);
  useEffect(() => {
    const timer = setInterval(() => void readSource().then(setSource), 1500);
    return () => clearInterval(timer);
  }, []);
  const model = source ? modelAt(source, new Date()) : null;

  return (
    <>
      {ANDROID_WIDGET_NAMES.map((name) => (
        <View key={name} style={{ gap: 8 }}>
          <Pressable
            onPress={() => void requestPinWidget({ widgetName: name })}
            style={{ padding: 12, borderRadius: 12, backgroundColor: colors.card }}
          >
            <Text style={{ color: colors.foreground, fontSize: 16 }}>Add “{name}” to home screen</Text>
          </Pressable>
          {model
            ? SIZES.map(({ w, h }) => (
                <WidgetPreview
                  key={`${w}x${h}`}
                  width={w}
                  height={h}
                  renderWidget={() => {
                    const r = renderAndroidWidget(name, model, { width: w, height: h });
                    return 'light' in r ? r.light : r;
                  }}
                />
              ))
            : null}
        </View>
      ))}
    </>
  );
}

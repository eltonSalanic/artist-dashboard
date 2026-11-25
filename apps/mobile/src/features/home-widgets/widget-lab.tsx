import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { BoardPalettes, type BoardPalette } from '@artist/shared';
import { useThemeColors } from '@/theme';
import { widgetLab } from './home-widget-sync';
import { publishWidgets } from './publish';
import { sampleInput } from './sample';
import type { WidgetSource } from './source';
import { AndroidWidgetGallery } from './widget-lab-android';

/** Dev-only. See `app/widget-lab.tsx`. */
export function WidgetLab() {
  const colors = useThemeColors();
  const [status, setStatus] = useState('Showing your band');

  const show = (source: WidgetSource, label: string) => {
    widgetLab.paused = true;
    publishWidgets(source)
      .then(() => setStatus(label))
      .catch((error: unknown) => setStatus(`Failed: ${String(error)}`));
  };

  const button = (label: string, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={onPress}
      style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.card }}
    >
      <Text style={{ color: colors.foreground, fontSize: 16 }}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 80 }} style={{ backgroundColor: colors.background }}>
      <Text style={{ color: colors.mutedForeground, fontSize: 14 }}>{status}</Text>
      {BoardPalettes.map((palette: BoardPalette) =>
        button(`Sample band · ${palette}`, () =>
          show({ kind: 'band', input: sampleInput(new Date(), palette) }, `Sample band, ${palette} palette`),
        ),
      )}
      {button('Sample band · nothing booked', () => {
        const input = sampleInput();
        show({ kind: 'band', input: { ...input, events: [], tasks: [], reminders: [], goals: [], notes: [], activity: [], inbox: [], focus: [], finance: null, myTaskReminders: {}, myEventReminders: {} } }, 'Empty band');
      })}
      {button('Signed out', () => show({ kind: 'empty', state: 'signedOut' }, 'Signed out'))}
      {button('Band locked', () => show({ kind: 'empty', state: 'locked' }, 'Locked'))}
      {button('Back to my band', () => {
        widgetLab.paused = false;
        setStatus('Showing your band again from the next refresh');
      })}
      {Platform.OS === 'android' ? (
        <View style={{ gap: 10, marginTop: 12 }}>
          <AndroidWidgetGallery />
        </View>
      ) : null}
    </ScrollView>
  );
}

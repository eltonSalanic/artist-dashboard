import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { BoardPalettes, type BoardPalette } from '@artist/shared';
import { useThemeColors } from '@/theme';
import { widgetLab } from './home-widget-sync';
import { publishWidgets } from './publish';
import { sampleInput } from './sample';
import { useMascot } from '@/features/mascot/mascot-preference';
import type { MascotName, MascotStyle } from './model';
import type { WidgetSource } from './source';
import { AndroidWidgetGallery, pinWidget } from './widget-lab-android';

/** Dev-only. See `app/widget-lab.tsx`. */
export function WidgetLab() {
  const colors = useThemeColors();
  const [status, setStatus] = useState('Showing your band');
  // `?only=NextShow&scheme=dark&palette=sunset`: one widget, sample data, for screenshots.
  const params = useLocalSearchParams<{ only?: string; scheme?: 'light' | 'dark'; palette?: BoardPalette; pin?: string; mascot?: MascotStyle; who?: MascotName }>();
  const { mascot: chosen } = useMascot();
  const sample = (palette: BoardPalette = 'playful') => ({
    ...sampleInput(new Date(), palette),
    mascot: params.who ?? chosen,
    mascotStyle: params.mascot ?? 'stand',
  });

  const show = (source: WidgetSource, label: string) => {
    widgetLab.paused = true;
    publishWidgets(source)
      .then(() => setStatus(label))
      .catch((error: unknown) => setStatus(`Failed: ${String(error)}`));
  };

  useEffect(() => {
    if (!params.only) return;
    widgetLab.paused = true;
    const send = () => void publishWidgets({ kind: 'band', input: sample(params.palette ?? 'playful') });
    send();
    // Again shortly after, in case a sign-out publish from launch lands later.
    const again = setTimeout(send, 3000);
    return () => clearTimeout(again);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.only, params.palette, params.mascot, params.who, chosen]);

  useEffect(() => {
    if (params.pin) pinWidget(params.pin);
  }, [params.pin]);

  if (params.only) {
    const dark = params.scheme === 'dark';
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} style={{ backgroundColor: dark ? '#111111' : '#e9e4da' }}>
        <Text style={{ color: dark ? '#ffffff' : '#222222', fontSize: 15, fontWeight: '600' }}>{params.only}</Text>
        <AndroidWidgetGallery only={params.only} scheme={params.scheme} />
      </ScrollView>
    );
  }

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
          show({ kind: 'band', input: sample(palette) }, `Sample band, ${palette} palette`),
        ),
      )}
      {button('Sample band · nothing booked', () => {
        const input = sample();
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

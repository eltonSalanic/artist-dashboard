import { useState } from 'react';
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import type { ShowStatusDto } from '@artist/api-client';
import { PosterText } from '@/components/poster-text';
import { Dot } from '@/components/row';
import { FactTile } from '@/features/board/detail-tiles';
import { ShowStatusOption } from '@/features/board/show-status-option';
import { radius, spacing, usePosterCanvas, useShadows, type WidgetInk } from '@/theme';

const RISE = SlideInDown.duration(260).reduceMotion(ReduceMotion.System);

/**
 * A new show's status, as the show screen's Status tile: the colour and name,
 * and a tap that lists the band's statuses. The list rises in a sheet over
 * the form rather than an action sheet, because a band can have any number
 * of statuses and Android's dialog holds three.
 */
export function ShowStatusTile({
  ink,
  statuses,
  value,
  onChange,
}: {
  ink: WidgetInk;
  statuses: ShowStatusDto[];
  value: string;
  onChange: (statusId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = statuses.find((s) => s.id === value);
  const close = () => setOpen(false);

  return (
    <>
      <FactTile
        ink={ink}
        label="Status"
        value={current?.name ?? 'Pick one'}
        empty={!current}
        lead={current ? <Dot color={current.color} size={11} /> : undefined}
        onPress={() => setOpen(true)}
        picker
        accessibilityHint="Changes the show's status"
      />
      <StatusPicker
        visible={open}
        statuses={statuses}
        value={value}
        onClose={close}
        onPick={(id) => {
          void Haptics.selectionAsync();
          onChange(id);
          close();
        }}
      />
    </>
  );
}

function StatusPicker({
  visible,
  statuses,
  value,
  onClose,
  onPick,
}: {
  visible: boolean;
  statuses: ShowStatusDto[];
  value: string;
  onClose: () => void;
  onPick: (statusId: string) => void;
}) {
  const canvas = usePosterCanvas();
  const shadows = useShadows();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.32)',
          }}
        />
        <Animated.View
          entering={RISE}
          accessibilityViewIsModal
          style={{
            maxHeight: height * 0.7,
            backgroundColor: canvas.background,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            borderCurve: 'continuous',
            boxShadow: shadows.overlay,
            paddingBottom: Math.max(insets.bottom, spacing.md),
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 36,
              height: 5,
              borderRadius: radius.full,
              backgroundColor: canvas.rule,
              marginTop: spacing.sm,
            }}
          />
          <View
            style={{
              marginHorizontal: spacing.md,
              paddingHorizontal: spacing.xs,
              paddingVertical: spacing.sm + 2,
              borderBottomWidth: 1,
              borderBottomColor: canvas.rule,
            }}
          >
            <PosterText variant="title" color={canvas.ink} accessibilityRole="header">
              Status
            </PosterText>
          </View>
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ padding: spacing.md, gap: spacing.xs }}
          >
            {statuses.map((status) => (
              <ShowStatusOption
                key={status.id}
                status={status}
                selected={status.id === value}
                onPress={() => onPick(status.id)}
              />
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

import { useRef } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  useMe,
  usePermissions,
  useShowSettlement,
  useVoidFinanceEntry,
} from '@artist/api-client';
import {
  canEditEntry,
  formatMoney,
  type FinanceEntryDto,
  type FinanceKind,
} from '@artist/shared';
import { Icon } from '@/components/icon';
import { ListState } from '@/components/list-state';
import { PosterText } from '@/components/poster-text';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { shortDate } from '@/features/board/format';
import { FinanceEntryRow } from '@/features/finances/entry-row';
import { ActionButton, Panel } from '@/features/finances/wallet-ui';
import { sheetBackground } from '@/lib/liquid-glass';
import { radius, spacing, usePosterCanvas, useScheme, useTokens } from '@/theme';
import { MONEY_COLORS } from '@/theme/money-colors';

/** How far a row slides to show its Remove button. */
const REMOVE_WIDTH = 88;

/**
 * A show's money, as a sheet over the show: what came in, what went out and
 * the net, then every entry filed against the show. Opened from the show's
 * Net tile.
 *
 * Anyone who may log money adds an expense or income from here (the finance
 * form, with the show already picked). An entry they may change (the shared
 * `canEditEntry` rule, as in the form) slides left to show Remove; removing
 * voids it after a confirm, as the form's Void button does, so it stays in the
 * history but stops counting. Tapping an entry opens its form.
 *
 * Laid out like the help sheet: the title sits above the scroll view rather
 * than in the sheet's bar, which content scrolled under (HelpSheet says why).
 */
export function ShowMoneySheet({ boardId, eventId }: { boardId: string; eventId: string }) {
  const canvas = usePosterCanvas();
  const tokens = useTokens();
  const insets = useSafeAreaInsets();
  const { can } = usePermissions();
  const me = useMe(true);
  const visible = can('finance.view');
  const settlement = useShowSettlement(boardId, visible ? eventId : null);
  const voidEntry = useVoidFinanceEntry(boardId);

  const background = sheetBackground(canvas.background);
  const data = settlement.data;
  const currency = data?.currency ?? 'USD';
  const myId = me.data?.user.id ?? '';
  const mayAdd = can('finance.create');
  const manages = can('finance.manage');
  const mayRemove = (entry: FinanceEntryDto) =>
    mayAdd && !!myId && canEditEntry(entry, myId, manages);
  const name = (userId: string) =>
    data?.members.find((m) => m.id === userId)?.displayName ?? 'Former member';
  const entries = data?.entries ?? [];
  const anyRemovable = entries.some(mayRemove);

  const add = (kind: FinanceKind) =>
    router.push(`/board/${boardId}/form/finance?money=${kind}&eventId=${eventId}`);

  const confirmRemove = (entry: FinanceEntryDto, onKeep?: () => void) => {
    const title = entry.description || (entry.kind === 'INCOME' ? 'this income' : 'this expense');
    Alert.alert(
      'Remove this entry?',
      `${title}, ${formatMoney(entry.amountCents, currency)}, stops counting toward this show. It stays in the band's history as void.`,
      [
        { text: 'Keep', style: 'cancel', onPress: onKeep },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            voidEntry.mutate(entry.id, {
              onSuccess: () =>
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
              onError: onKeep,
            }),
        },
      ],
      { onDismiss: onKeep },
    );
  };

  return (
    // Two siblings, not one wrapping view: see HelpSheet.
    <>
      <View
        collapsable={false}
        style={{
          backgroundColor: background,
          paddingTop: spacing.lg,
          paddingBottom: spacing.sm,
          paddingHorizontal: spacing.lg,
          alignItems: 'center',
          gap: 2,
        }}
      >
        <ThemedText
          variant="headline"
          accessibilityRole="header"
          numberOfLines={1}
          accessibilityLabel={data ? `Money for ${data.event.title}` : 'Show money'}
        >
          {data?.event.title ?? 'Show money'}
        </ThemedText>
        <PosterText variant="cardMeta" color={canvas.soft} numberOfLines={1}>
          {data ? `Money · ${shortDate(data.event.startsAt)}` : 'Money'}
        </PosterText>
      </View>
      <ScrollView
        style={{ flex: 1, backgroundColor: background }}
        contentContainerStyle={{
          padding: spacing.md,
          paddingTop: spacing.sm,
          paddingBottom: spacing.xl + insets.bottom,
          gap: spacing.md,
        }}
      >
        {!visible ? (
          <PosterText variant="paragraph" color={canvas.soft} style={{ textAlign: 'center' }}>
            {"Only members who can see the band's money can see this."}
          </PosterText>
        ) : settlement.isError ? (
          <ListState
            pending={false}
            error={settlement.error}
            onRetry={() => void settlement.refetch()}
            icon={{ sf: 'dollarsign.circle', md: 'account-balance-wallet' }}
            title="Could not load this"
          />
        ) : !data ? (
          <View style={{ gap: spacing.md }} accessibilityLabel="Loading" accessible>
            <Skeleton width="100%" height={76} />
            <Skeleton width="100%" height={48} />
            <Skeleton width="100%" height={64} />
            <Skeleton width="100%" height={64} />
          </View>
        ) : (
          <>
            <Summary
              currency={currency}
              incomeCents={data.incomeCents}
              expenseCents={data.expenseCents}
              netCents={data.netCents}
              expectedCents={data.expectedCents}
            />

            {mayAdd && (
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <ActionButton
                  primary
                  label="Add expense"
                  icon={{ sf: 'minus', md: 'remove' }}
                  onPress={() => add('EXPENSE')}
                />
                <ActionButton
                  label="Add income"
                  icon={{ sf: 'plus', md: 'add' }}
                  onPress={() => add('INCOME')}
                />
              </View>
            )}

            {entries.length === 0 ? (
              <View style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg }}>
                <Icon
                  name={{ sf: 'dollarsign.circle', md: 'account-balance-wallet' }}
                  size={28}
                  color={tokens.mutedForeground}
                />
                <PosterText variant="title" color={tokens.foreground}>
                  Nothing logged yet
                </PosterText>
                <PosterText
                  variant="body"
                  color={tokens.mutedForeground}
                  style={{ textAlign: 'center' }}
                >
                  {mayAdd
                    ? 'Log the fee, merch, and what the night cost, and the net adds itself up.'
                    : 'Nothing has been logged for this show.'}
                </PosterText>
              </View>
            ) : (
              <View style={{ gap: spacing.sm }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    paddingHorizontal: spacing.xs,
                  }}
                >
                  <PosterText variant="title" color={tokens.foreground} accessibilityRole="header">
                    Entries
                  </PosterText>
                  <PosterText variant="cardMeta" color={tokens.mutedForeground}>
                    {`${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`}
                  </PosterText>
                </View>
                {/* The swipe needs a gesture root inside the sheet's own view. */}
                <GestureHandlerRootView>
                  <Panel>
                    {entries.map((entry, i) => (
                      <EntrySwipeRow
                        key={entry.id}
                        entry={entry}
                        first={i === 0}
                        currency={currency}
                        name={name}
                        removable={mayRemove(entry)}
                        busy={voidEntry.isPending && voidEntry.variables === entry.id}
                        onOpen={() => router.push(`/board/${boardId}/form/finance?id=${entry.id}`)}
                        onRemove={confirmRemove}
                      />
                    ))}
                  </Panel>
                </GestureHandlerRootView>
                {anyRemovable && (
                  <PosterText
                    variant="cardMeta"
                    color={tokens.mutedForeground}
                    style={{ textAlign: 'center' }}
                    // VoiceOver has its own Remove action on each row.
                    importantForAccessibility="no"
                    accessibilityElementsHidden
                  >
                    Swipe an entry left to remove it. Tap it to change it.
                  </PosterText>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}

/** In, Out and Net side by side, in the money colours, and what's still expected. */
function Summary({
  currency,
  incomeCents,
  expenseCents,
  netCents,
  expectedCents,
}: {
  currency: string;
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  expectedCents: number;
}) {
  const tokens = useTokens();
  const money = MONEY_COLORS[useScheme()];
  const fmt = (cents: number) => formatMoney(cents, currency);
  const figures = [
    {
      label: 'In',
      value: incomeCents > 0 ? `+${fmt(incomeCents)}` : fmt(0),
      color: incomeCents > 0 ? money.positive : tokens.mutedForeground,
    },
    {
      label: 'Out',
      value: expenseCents > 0 ? `−${fmt(expenseCents)}` : fmt(0),
      color: expenseCents > 0 ? money.negative : tokens.mutedForeground,
    },
    {
      label: 'Net',
      value: netCents > 0 ? `+${fmt(netCents)}` : netCents < 0 ? `−${fmt(-netCents)}` : fmt(0),
      color: netCents > 0 ? money.positive : netCents < 0 ? money.negative : tokens.foreground,
    },
  ];
  return (
    <Panel padded>
      <View
        accessible
        accessibilityLabel={`In ${fmt(incomeCents)}, out ${fmt(expenseCents)}, net ${fmt(netCents)}${
          expectedCents > 0 ? `, ${fmt(expectedCents)} still expected` : ''
        }.`}
        style={{ gap: spacing.sm }}
      >
        <View style={{ flexDirection: 'row' }}>
          {figures.map((f, i) => (
            <View
              key={f.label}
              style={{
                flex: 1,
                gap: 2,
                paddingLeft: i > 0 ? spacing.sm + 2 : 0,
                borderLeftWidth: i > 0 ? 1 : 0,
                borderLeftColor: tokens.border,
              }}
            >
              <PosterText variant="meta" color={tokens.mutedForeground}>
                {f.label}
              </PosterText>
              <PosterText
                variant="title"
                color={f.color}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ fontVariant: ['tabular-nums'] }}
              >
                {f.value}
              </PosterText>
            </View>
          ))}
        </View>
        {expectedCents > 0 && (
          <PosterText variant="cardMeta" color={tokens.mutedForeground}>
            {`${fmt(expectedCents)} still expected, not counted yet`}
          </PosterText>
        )}
      </View>
    </Panel>
  );
}

/** One entry; slides left to show Remove when the viewer may remove it. */
function EntrySwipeRow({
  entry,
  first,
  currency,
  name,
  removable,
  busy,
  onOpen,
  onRemove,
}: {
  entry: FinanceEntryDto;
  first: boolean;
  currency: string;
  name: (userId: string) => string;
  removable: boolean;
  busy: boolean;
  onOpen: () => void;
  onRemove: (entry: FinanceEntryDto, onKeep?: () => void) => void;
}) {
  const swipe = useRef<SwipeableMethods>(null);
  const close = () => swipe.current?.close();

  return (
    <ReanimatedSwipeable
      ref={swipe}
      enabled={removable && !busy}
      friction={2}
      rightThreshold={REMOVE_WIDTH / 2}
      overshootRight={false}
      renderRightActions={(_progress, translation) => (
        <RemoveAction translation={translation} onPress={() => onRemove(entry, close)} />
      )}
    >
      <View style={{ opacity: busy ? 0.4 : 1 }}>
        <FinanceEntryRow
          entry={entry}
          currency={currency}
          first={first}
          name={name}
          onPress={onOpen}
          accessibilityActions={removable ? [{ name: 'remove', label: 'Remove' }] : undefined}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'remove') onRemove(entry);
          }}
        />
      </View>
    </ReanimatedSwipeable>
  );
}

/** The red Remove button a row slides over to show, following the row in. */
function RemoveAction({
  translation,
  onPress,
}: {
  translation: SharedValue<number>;
  onPress: () => void;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: translation.value + REMOVE_WIDTH }],
  }));
  return (
    <Animated.View style={[{ width: REMOVE_WIDTH, padding: 4 }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Remove entry"
        onPress={onPress}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: 44,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
          borderRadius: radius.lg,
          borderCurve: 'continuous',
          // The deep red money uses on a coloured card: white reads on it in
          // both schemes, which the dark scheme's brighter red would not.
          backgroundColor: MONEY_COLORS.onColor.negative,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Icon name={{ sf: 'trash', md: 'delete' }} size={18} color="#ffffff" />
        <PosterText variant="meta" color="#ffffff">
          Remove
        </PosterText>
      </Pressable>
    </Animated.View>
  );
}

import { useEffect, useRef, useState, type RefObject } from 'react';
import { Alert, Keyboard, Pressable, ScrollView, Switch, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useConfirmSupport, useMe, useMySupport, useUpdateSupport } from '@artist/api-client';
import { BAND_WALL_LINKS, type SupportMode } from '@artist/shared';
import { Button } from '@/components/button';
import { MyMascot } from '@/components/mascot';
import { PosterText } from '@/components/poster-text';
import { SheetTint } from '@/components/sheet-tint';
import { TextField } from '@/components/text-field';
import { AmountSlider } from '@/features/billing/amount-slider';
import { SupportHistory } from '@/features/billing/support-history';
import { Nice, SixSevenHands } from '@/features/billing/amount-eggs';
import {
  billingAvailable,
  buySupport,
  fallbackOptions,
  manageMonthlySupport,
  restoreSupport,
  supportOptions,
  type SupportOption,
} from '@/features/billing/purchases';
import { SUPPORTER_GOLD } from '@/features/billing/supporters';
import { reportError } from '@/lib/report-error';
import { posterRadius, radius, spacing, usePosterCanvas, useTokens } from '@/theme';

const centred = { textAlign: 'center' } as const;
/** $10 in both modes: the second stop. */
const START_INDEX = 1;

/**
 * Pay what you want (docs/billing.md). Slides up from the You tab's
 * "Support Band Wall" row and the "Just kidding" welcome.
 *
 * One time or monthly, a slider that lands on set amounts with the price big
 * above it, and one button that buys it through RevenueCat. Prices are the
 * store's; if the offering doesn't load, the plain dollar amounts show and the
 * button says it can't buy right now. After a purchase the sheet turns into
 * the thank-you: the crown goes on, and the Thanks list details.
 */
export function SupportSheet() {
  const canvas = usePosterCanvas();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ preview?: string; mode?: string; amount?: string }>();
  // Dev builds only: open a state directly, for screenshots and checks.
  const preview = __DEV__ ? params : {};
  const [thanked, setThanked] = useState(preview.preview === 'thanks');
  const scroll = useRef<ScrollView>(null);
  // Held here, not in Choose: a purchase swaps Choose for the thank-you,
  // and the check with RevenueCat has to outlive that swap.
  const { confirm } = useConfirmSupport();

  // A scroll view, so a long history still fits and the thank-you's fields
  // can move clear of the keyboard: its insets grow by what the keyboard
  // covers, and the thank-you scrolls its fields up into the space left.
  return (
    <ScrollView
      ref={scroll}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing.md }}
    >
      <SheetTint color={canvas.background} />
      {thanked ? (
        <ThankYou scroll={scroll} />
      ) : (
        <Choose
          startMode={preview.mode === 'monthly' ? 'monthly' : 'oneTime'}
          startAmount={preview.amount ? Number(preview.amount) : undefined}
          onConfirm={confirm}
          onThanked={() => setThanked(true)}
        />
      )}
    </ScrollView>
  );
}

function Choose({
  startMode,
  startAmount,
  onConfirm: confirm,
  onThanked,
}: {
  startMode: SupportMode;
  startAmount?: number;
  /** Starts the check with RevenueCat after a purchase or restore. */
  onConfirm: () => void;
  onThanked: () => void;
}) {
  const canvas = usePosterCanvas();
  const tokens = useTokens();
  const me = useMe(true);
  const userId = me.data?.user.id ?? '';
  const support = useMySupport();
  const [options, setOptions] = useState(fallbackOptions);
  const [mode, setMode] = useState<SupportMode>(startMode);
  const [index, setIndex] = useState<Record<SupportMode, number>>(() => {
    const at = (m: SupportMode) => {
      const i = options[m].findIndex((o) => o.amount === startAmount);
      return i === -1 ? START_INDEX : i;
    };
    return { oneTime: at('oneTime'), monthly: at('monthly') };
  });
  // Bumped on each landing on $67 or $69, so the egg plays again.
  const [egg, setEgg] = useState(0);
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);

  useEffect(() => {
    if (!userId || !billingAvailable()) return;
    supportOptions(userId)
      .then(setOptions)
      .catch((error: unknown) => reportError(error, { where: 'support.offerings' }));
  }, [userId]);

  const list = options[mode];
  const option: SupportOption = list[index[mode]];
  const monthly = mode === 'monthly';

  const pick = (i: number) => {
    void Haptics.selectionAsync();
    setIndex((current) => ({ ...current, [mode]: i }));
    const amount = options[mode][i].amount;
    if (mode === 'oneTime' && (amount === 67 || amount === 69)) setEgg((n) => n + 1);
  };

  const buy = async () => {
    if (!option.pkg) {
      Alert.alert(
        "Can't take payments right now",
        'The amounts didn’t load from the store. Check your connection and try again.',
      );
      return;
    }
    setBusy('buy');
    try {
      const outcome = await buySupport(userId, option.pkg);
      if (outcome === 'purchased') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        confirm();
        onThanked();
      }
    } catch (error) {
      reportError(error, { where: 'support.buy' });
      Alert.alert("That didn't go through", 'Nothing was charged. Try again in a moment.');
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy('restore');
    try {
      if (await restoreSupport(userId)) {
        confirm();
        Alert.alert('Restored', 'Thanks for supporting Band Wall.');
      } else {
        Alert.alert('Nothing to restore', 'This Apple ID has no Band Wall support on it.');
      }
    } catch (error) {
      reportError(error, { where: 'support.restore' });
      Alert.alert("Couldn't restore", 'Try again in a moment.');
    } finally {
      setBusy(null);
    }
  };

  const manage = () =>
    void manageMonthlySupport(userId).catch((error: unknown) => {
      reportError(error, { where: 'support.manage' });
      Alert.alert("Couldn't open that", 'Manage it in your App Store settings instead.');
    });

  const showEgg = mode === 'oneTime' && egg > 0;

  return (
    <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.lg, gap: spacing.md }}>
      <View style={{ alignItems: 'center', gap: spacing.xs }}>
        <MyMascot pose="hero" width={104} crown />
        <PosterText variant="title" color={canvas.ink} style={centred} accessibilityRole="header">
          Support Band Wall
        </PosterText>
        <PosterText variant="body" color={canvas.soft} style={centred}>
          Thanks for keeping it free for every band, including the broke ones.
        </PosterText>
      </View>

      <ModeToggle mode={mode} onChange={setMode} />

      <View style={{ alignItems: 'center', justifyContent: 'center', minHeight: 72 }}>
        {showEgg && option.amount === 67 && <SixSevenHands key={`67-${egg}`} />}
        <View>
          <PosterText
            variant="figure"
            color={canvas.ink}
            style={centred}
            numberOfLines={1}
            adjustsFontSizeToFit
            accessibilityLiveRegion="polite"
          >
            {option.price}
            {monthly && (
              <PosterText variant="title" color={canvas.soft}>
                {' '}/ month
              </PosterText>
            )}
          </PosterText>
          {showEgg && option.amount === 69 && <Nice key={`69-${egg}`} color={tokens.primary} />}
        </View>
      </View>

      <AmountSlider
        key={mode}
        labels={list.map((o) => `$${o.amount}`)}
        index={index[mode]}
        onChange={pick}
        ink={canvas.ink}
        soft={canvas.soft}
        fill={SUPPORTER_GOLD}
      />

      <Button
        title={`Support with ${option.price}${monthly ? '/month' : ''}`}
        loading={busy === 'buy'}
        disabled={busy !== null}
        onPress={() => void buy()}
      />

      <View style={{ gap: spacing.sm }}>
        {monthly && (
          <PosterText variant="meta" color={canvas.soft} style={centred}>
            {`${option.price} a month, charged to your Apple ID. It renews automatically each month unless you cancel at least 24 hours before it renews. Cancel any time in your App Store settings.`}
          </PosterText>
        )}
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            columnGap: spacing.md,
            rowGap: spacing.xs,
          }}
        >
          <FooterLink label="Restore purchases" onPress={() => void restore()} disabled={busy !== null} />
          {support.data?.monthly?.active && (
            <FooterLink label="Manage monthly support" onPress={manage} />
          )}
          <FooterLink label="Terms" onPress={() => void WebBrowser.openBrowserAsync(BAND_WALL_LINKS.terms)} />
          <FooterLink label="Privacy" onPress={() => void WebBrowser.openBrowserAsync(BAND_WALL_LINKS.privacy)} />
        </View>
      </View>

      <SupportHistory />
    </View>
  );
}

/** One time | Monthly, as a two-part pill. */
function ModeToggle({ mode, onChange }: { mode: SupportMode; onChange: (mode: SupportMode) => void }) {
  const canvas = usePosterCanvas();
  const choices: [SupportMode, string][] = [
    ['oneTime', 'One time'],
    ['monthly', 'Monthly'],
  ];
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        alignSelf: 'center',
        padding: 4,
        borderRadius: radius.full,
        backgroundColor: canvas.ink + '14',
      }}
    >
      {choices.map(([value, label]) => {
        const on = mode === value;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              void Haptics.selectionAsync();
              onChange(value);
            }}
            style={{
              minWidth: 112,
              minHeight: 40,
              paddingHorizontal: spacing.md,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: radius.full,
              backgroundColor: on ? canvas.ink : 'transparent',
            }}
          >
            <PosterText variant="chip" color={on ? canvas.background : canvas.ink}>
              {label}
            </PosterText>
          </Pressable>
        );
      })}
    </View>
  );
}

function FooterLink({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const canvas = usePosterCanvas();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={({ pressed }) => ({ minHeight: 32, justifyContent: 'center', opacity: pressed || disabled ? 0.5 : 1 })}
    >
      <PosterText variant="meta" color={canvas.soft} style={{ textDecorationLine: 'underline' }}>
        {label}
      </PosterText>
    </Pressable>
  );
}

/**
 * After a purchase: the crown goes on, and whether (and as what) to show up
 * on the Thanks list on everyone's home page.
 */
function ThankYou({ scroll }: { scroll: RefObject<ScrollView | null> }) {
  const canvas = usePosterCanvas();
  const me = useMe(true);
  const support = useMySupport();
  const save = useUpdateSupport();
  const saved = support.data;
  const [show, setShow] = useState(saved?.showOnThanks ?? false);
  const [name, setName] = useState(saved?.thanksName ?? me.data?.user.displayName ?? '');
  const [project, setProject] = useState(saved?.projectName ?? '');

  // Typing a name: once the keyboard is up (and the scroll view's insets
  // have grown), bring the bottom up, so the name, the project field and
  // Done all sit above the keyboard rather than the project field under it.
  useEffect(() => {
    if (!show) return;
    const sub = Keyboard.addListener('keyboardDidShow', () =>
      scroll.current?.scrollToEnd({ animated: true }),
    );
    return () => sub.remove();
  }, [show, scroll]);

  const done = () =>
    save.mutate(
      {
        showOnThanks: show,
        thanksName: name.trim() || null,
        projectName: project.trim() || null,
      },
      { onSuccess: () => router.back() },
    );

  return (
    <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.lg, gap: spacing.md }}>
      <View style={{ alignItems: 'center', gap: spacing.xs }}>
        <MyMascot pose="celebrateBare" width={150} crown />
        <PosterText variant="display" color={canvas.ink} style={centred} accessibilityRole="header">
          Thank you!
        </PosterText>
        <PosterText variant="body" color={canvas.soft} style={centred}>
          Thank you from the bottom of my heart. You are my goat!
        </PosterText>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: posterRadius.block,
          borderCurve: 'continuous',
          backgroundColor: canvas.ink + '0D',
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <PosterText variant="rowTitle" color={canvas.ink}>
            Show my name on the Thanks list?
          </PosterText>
          <PosterText variant="cardMeta" color={canvas.soft}>
            On the home page, for everyone on Band Wall
          </PosterText>
        </View>
        <Switch
          value={show}
          onValueChange={setShow}
          trackColor={{ true: SUPPORTER_GOLD }}
          accessibilityLabel="Show my name on the Thanks list"
        />
      </View>

      {show && (
        <>
          <TextField label="Your name" value={name} onChangeText={setName} maxLength={60} autoCapitalize="words" />
          <TextField
            label="Band / project name"
            hint="Optional: a band, studio or label"
            value={project}
            onChangeText={setProject}
            maxLength={80}
          />
        </>
      )}

      <Button title="Done" loading={save.isPending} disabled={show && !name.trim()} onPress={done} />
    </View>
  );
}

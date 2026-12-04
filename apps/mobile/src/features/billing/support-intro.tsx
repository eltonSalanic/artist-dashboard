import { useEffect, useRef, useState } from 'react';
import { Modal, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Animated, {
  FadeIn,
  FadeOut,
  ZoomIn,
  useReducedMotion,
} from 'react-native-reanimated';
import { useMarkSupportIntroSeen, useMe, useMySupport } from '@artist/api-client';
import { Button } from '@/components/button';
import { MyMascot, PhraseLettering } from '@/components/mascot';
import { requestSupportPulse } from './support-row';
import { PosterText } from '@/components/poster-text';
import { face, posterRadius, spacing, usePosterCanvas, useShadows } from '@/theme';

/** How long the fake paywall gets before the joke lands. */
const BEAT_MS = 1900;
/** Screens a new band goes through first: the welcome waits until they're done. */
const ONBOARDING = ['/band-live', '/welcome-in', '/start-band'];
const centred = { textAlign: 'center' } as const;

/**
 * "Just kidding": the once-per-person welcome to pay what you want
 * (docs/billing.md). Mounted once under the tabs.
 *
 * It shows when the server says you haven't seen it and you are in a band:
 * right after starting your first one, or on the next launch for people who
 * were already in one. It is marked seen as soon as it shows, so closing the
 * app mid-joke doesn't bring it back.
 *
 * Beat one looks like a paywall, with the sad mascot. Beat two swaps in the
 * happy one and "Just kidding!", and says where support lives.
 */
export function SupportIntroHost() {
  const me = useMe(true);
  const support = useMySupport({ enabled: (me.data?.boards.length ?? 0) > 0 });
  const markSeen = useMarkSupportIntroSeen();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const shown = useRef(false);

  const due =
    support.data?.introSeen === false &&
    (me.data?.boards.length ?? 0) > 0 &&
    !ONBOARDING.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (!due || shown.current) return;
    shown.current = true;
    setOpen(true);
    markSeen.mutate();
  }, [due, markSeen]);

  if (!open) return null;
  return (
    <SupportIntro
      onClose={() => setOpen(false)}
      onSupport={() => {
        setOpen(false);
        requestSupportPulse();
        router.navigate('/(you)/you');
      }}
    />
  );
}

export function SupportIntro({
  onClose,
  onSupport,
  startJoked = false,
}: {
  onClose: () => void;
  onSupport: () => void;
  /** Dev previews only: open on the second beat. */
  startJoked?: boolean;
}) {
  const canvas = usePosterCanvas();
  const shadows = useShadows();
  const reduce = useReducedMotion();
  const [joked, setJoked] = useState(startJoked);

  useEffect(() => {
    if (joked) return;
    const timer = setTimeout(() => {
      setJoked(true);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, BEAT_MS);
    return () => clearTimeout(timer);
  }, [joked]);

  const enter = reduce ? FadeIn.duration(150) : ZoomIn.springify().damping(14);

  return (
    <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: spacing.lg,
          backgroundColor: 'rgba(0,0,0,0.55)',
        }}
      >
        <View
          accessibilityViewIsModal
          style={{
            alignSelf: 'stretch',
            maxWidth: 420,
            alignItems: 'center',
            gap: spacing.md,
            padding: spacing.lg,
            borderRadius: posterRadius.block + 8,
            borderCurve: 'continuous',
            backgroundColor: canvas.background,
            boxShadow: shadows.raised,
          }}
        >
          {joked ? (
            <Animated.View
              key="joke"
              entering={enter}
              style={{ alignItems: 'center', gap: spacing.md, alignSelf: 'stretch' }}
            >
              <View style={{ alignItems: 'center', gap: spacing.xs }}>
                <MyMascot pose="celebrateBare" width={170} />
                <PhraseLettering phrase="yay" label="Yay!" />
              </View>
              <PosterText
                variant="display"
                color={canvas.ink}
                style={centred}
                accessibilityRole="header"
              >
                Just kidding!
              </PosterText>
              <PosterText variant="paragraph" color={canvas.soft} style={centred}>
                We want to embody the NOTAFLAF spirit of DIY shows (nobody turned away for lack
                of funds), so{' '}
                <PosterText variant="paragraph" color={canvas.ink} style={{ fontFamily: face.heavy }}>
                  Band Wall
                </PosterText>{' '}
                is completely free to use. If you find it useful and are able to, you can pay what
                you want. Find it in the You tab.
              </PosterText>
              <View style={{ alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.xs }}>
                <Button title="Support Band Wall" onPress={onSupport} />
                <Button title="No, thanks" variant="ghost" onPress={onClose} />
              </View>
            </Animated.View>
          ) : (
            <Animated.View
              key="paywall"
              exiting={FadeOut.duration(150)}
              style={{ alignItems: 'center', gap: spacing.md, alignSelf: 'stretch' }}
            >
              <MyMascot pose="sad" width={170} crown={false} />
              <PosterText
                variant="title"
                color={canvas.ink}
                style={centred}
                accessibilityRole="header"
              >
                You need a subscription to use this app…
              </PosterText>
            </Animated.View>
          )}
        </View>
      </View>
    </Modal>
  );
}

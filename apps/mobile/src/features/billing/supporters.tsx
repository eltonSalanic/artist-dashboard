import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { useBoard, useMySupport } from '@artist/api-client';
import type { SupporterKind } from '@artist/shared';
import { Icon } from '@/components/icon';
import { useSelectedBoard } from '@/features/board/selected-board';

/** The gold of a supporter's ring and the crown's band (docs/billing.md). */
export const SUPPORTER_GOLD = '#E8B10D';

/**
 * Whether you are a supporter right now, for the Support row's thank-you
 * line. A context rather than a query in each reader, because the app shell
 * reads it once for everything under the tabs.
 */
const CrownContext = createContext(false);

export function SupporterCrownProvider({ children }: { children: ReactNode }) {
  const crowned = useMySupport().data?.isSupporter ?? false;
  return <CrownContext.Provider value={crowned}>{children}</CrownContext.Provider>;
}

/** Whether you support Band Wall right now. */
export const useCrowned = () => useContext(CrownContext);

/**
 * What kind of supporter each person in the band on show is right now, by
 * user id: a gold ring on every supporter's avatar, and a gold heart badge
 * as well on monthly ones. You included: you see your own ring and heart.
 */
export function useSupporterKinds(boardId?: string): ReadonlyMap<string, SupporterKind> {
  const { board } = useSelectedBoard();
  const detail = useBoard(boardId ?? board?.id);
  const members = detail.data?.members;
  return useMemo(
    () =>
      new Map(
        (members ?? []).flatMap((m) => (m.supporterKind ? [[m.userId, m.supporterKind] as const] : [])),
      ),
    [members],
  );
}

/** One person's supporter kind, for their avatar. Null for a non-supporter. */
export function useSupporterKind(userId: string | undefined, boardId?: string): SupporterKind | null {
  const kinds = useSupporterKinds(boardId);
  return (userId && kinds.get(userId)) || null;
}

/**
 * The gold ring itself, as a style for a round face of `size`: an outline a
 * hair outside the face, so it doesn't eat into the initials.
 */
export function supporterRing(size: number) {
  const width = Math.max(2, Math.round(size / 18));
  return {
    outlineColor: SUPPORTER_GOLD,
    outlineStyle: 'solid' as const,
    outlineWidth: width,
    outlineOffset: Math.max(1, Math.round(width * 0.75)),
  };
}

/**
 * A monthly supporter's badge: a small gold heart (the one on the Thanks
 * list) in a disc at the bottom right of a round face of `size`. `backdrop`
 * is the colour behind the avatar, so the disc cuts cleanly into the ring.
 */
export function SupporterHeart({ size, backdrop }: { size: number; backdrop: string }) {
  const disc = Math.max(14, Math.round(size * 0.38));
  return (
    <View
      accessible={false}
      pointerEvents="none"
      style={{
        position: 'absolute',
        right: -Math.round(disc * 0.2),
        bottom: -Math.round(disc * 0.2),
        width: disc,
        height: disc,
        borderRadius: disc / 2,
        backgroundColor: backdrop,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={{ sf: 'heart.fill', md: 'favorite' }} size={Math.round(disc * 0.62)} color={SUPPORTER_GOLD} />
    </View>
  );
}

/** Words for a screen reader, after the person's name. */
export function supporterLabel(kind: SupporterKind | null): string {
  if (kind === 'monthly') return ', monthly supporter';
  if (kind === 'tip') return ', supporter';
  return '';
}

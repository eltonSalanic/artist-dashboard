import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useBoard, useMe, useMySupport } from '@artist/api-client';
import { useSelectedBoard } from '@/features/board/selected-board';

/** The gold of a supporter's ring and the crown's band (docs/billing.md). */
export const SUPPORTER_GOLD = '#E8B10D';

/**
 * Whether you are a supporter right now, for the crown on your mascot. A
 * context rather than a query in `MyMascot`, because the mascot also draws on
 * the crash screen, outside the query client.
 */
const CrownContext = createContext(false);

export function SupporterCrownProvider({ children }: { children: ReactNode }) {
  const crowned = useMySupport().data?.isSupporter ?? false;
  return <CrownContext.Provider value={crowned}>{children}</CrownContext.Provider>;
}

/** You see a crown on your own mascot while you support Band Wall. */
export const useCrowned = () => useContext(CrownContext);

/**
 * The people in the band on show who support Band Wall right now, by user id.
 * Everyone else sees a gold ring on them; you don't see one on yourself, your
 * mascot's crown says it.
 */
export function useSupporterIds(boardId?: string): ReadonlySet<string> {
  const { board } = useSelectedBoard();
  const detail = useBoard(boardId ?? board?.id);
  const meId = useMe(true).data?.user.id;
  const members = detail.data?.members;
  return useMemo(
    () =>
      new Set(
        (members ?? []).filter((m) => m.isSupporter && m.userId !== meId).map((m) => m.userId),
      ),
    [members, meId],
  );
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

/** One person's gold ring: a supporter, and not you. */
export function useIsSupporter(userId: string | undefined, boardId?: string): boolean {
  const ids = useSupporterIds(boardId);
  return !!userId && ids.has(userId);
}

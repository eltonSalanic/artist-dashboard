"use client";

import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  MySupportDto,
  SupportHistoryItemDto,
  ThanksEntryDto,
  UpdateSupportDto,
} from "@artist/shared";
import { apiFetch, notify } from "../client";
import { toUserMessage } from "../messages";

export const MY_SUPPORT_KEY = ["my-support"] as const;
export const THANKS_KEY = ["supporters", "thanks"] as const;
export const SUPPORT_HISTORY_KEY = ["my-support", "history"] as const;

/** How often to look again while a purchase waits on RevenueCat. */
const AWAITING_PURCHASE_POLL_MS = 3_000;
/** How long to keep looking. Support needs nothing unlocked, so then we just stop. */
const AWAITING_PURCHASE_TIMEOUT_MS = 20_000;

/**
 * Your support for Band Wall (pay what you want): whether you're a supporter
 * now, your monthly support, your Thanks list details, and whether you've
 * seen the "Just kidding" welcome.
 */
export function useMySupport({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: MY_SUPPORT_KEY,
    queryFn: () => apiFetch<MySupportDto>("/me/support"),
    enabled,
  });
}

/**
 * Right after a purchase: ask the API to check with RevenueCat (the store
 * answers the app before RevenueCat's webhook reaches the API), polling until
 * it says you're a supporter or a while has passed. Nothing waits on this:
 * the thank-you shows as soon as the store says yes, and the crown and gold
 * ring catch up when the API does.
 */
export function useConfirmSupport() {
  const queryClient = useQueryClient();
  const [since, setSince] = useState<number | null>(null);

  useEffect(() => {
    if (since === null) return;
    let stopped = false;
    const tick = async () => {
      try {
        const mine = await apiFetch<MySupportDto>("/me/support/sync", {
          method: "POST",
        });
        queryClient.setQueryData(MY_SUPPORT_KEY, mine);
        if (mine.isSupporter && mine.lastSupportedAt &&
          Date.parse(mine.lastSupportedAt) >= since - 60_000) {
          stopped = true;
        }
      } catch {
        // Keep trying; the webhook is the main path anyway.
      }
      if (stopped || Date.now() - since > AWAITING_PURCHASE_TIMEOUT_MS) {
        setSince(null);
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: ["board"] }),
          queryClient.invalidateQueries({ queryKey: THANKS_KEY }),
          queryClient.invalidateQueries({ queryKey: SUPPORT_HISTORY_KEY }),
        ]);
        return;
      }
      timer = setTimeout(() => void tick(), AWAITING_PURCHASE_POLL_MS);
    };
    let timer = setTimeout(() => void tick(), 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [since, queryClient]);

  return {
    confirming: since !== null,
    confirm: useCallback(() => setSince(Date.now()), []),
  };
}

/**
 * "Your support": every tip and month of monthly support you've paid,
 * newest first. Only ever your own.
 */
export function useSupportHistory({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: SUPPORT_HISTORY_KEY,
    queryFn: () => apiFetch<SupportHistoryItemDto[]>("/me/support/history"),
    enabled,
  });
}

/** Saves your Thanks list details from the thank-you screen. */
export function useUpdateSupport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: UpdateSupportDto) =>
      apiFetch<MySupportDto>("/me/support", { method: "PATCH", body: dto }),
    onSuccess: (mine) => {
      queryClient.setQueryData(MY_SUPPORT_KEY, mine);
      return queryClient.invalidateQueries({ queryKey: THANKS_KEY });
    },
    onError: (error) =>
      notify.error(toUserMessage(error, "Couldn't save that")),
  });
}

/** The "Just kidding" welcome has been shown: it won't show again. */
export function useMarkSupportIntroSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<{ introSeen: true }>("/me/support/intro-seen", {
        method: "POST",
      }),
    onMutate: () => {
      queryClient.setQueryData<MySupportDto>(MY_SUPPORT_KEY, (mine) =>
        mine ? { ...mine, introSeen: true } : mine,
      );
    },
  });
}

/** Everyone who supported Band Wall and asked to be named, A to Z. */
export function useThanksList() {
  return useQuery({
    queryKey: THANKS_KEY,
    queryFn: () => apiFetch<ThanksEntryDto[]>("/supporters/thanks"),
    staleTime: 5 * 60_000,
  });
}

/** Owner only. Forever, for everyone in the band; `name` is the typed confirmation. */
export function useDeleteBoard(boardId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      apiFetch<{ deleted: true }>(`/boards/${boardId}`, {
        method: "DELETE",
        body: { name },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] }),
    onError: (error) =>
      notify.error(toUserMessage(error, "Couldn't delete the band")),
  });
}

/** Owner only: hand the band to another member. */
export function useTransferBoard(boardId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      apiFetch<{ ownerId: string }>(`/boards/${boardId}/transfer`, {
        method: "POST",
        body: { userId },
      }),
    onSuccess: () => {
      notify.success("Done, the band's theirs now.");
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["me"] }),
        queryClient.invalidateQueries({ queryKey: ["board", boardId] }),
      ]);
    },
    onError: (error) =>
      notify.error(toUserMessage(error, "Couldn't hand the band over")),
  });
}

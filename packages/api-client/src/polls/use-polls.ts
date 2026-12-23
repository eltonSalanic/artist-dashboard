"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AnswerPollDto,
  CreatePollDto,
  FillInLinkDto,
  PollDto,
} from "@artist/shared";
import { apiFetch, notify } from "../client";
import { INLINE_ERROR, toUserMessage } from "../messages";

const showError = (error: unknown) => notify.error(toUserMessage(error));

/**
 * Availability polls. Answering one changes the inbox row's "You answered"
 * too, so every mutation refreshes the inbox along with the polls.
 */
function useInvalidatePolls(boardId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["polls", boardId] }),
      queryClient.invalidateQueries({ queryKey: ["poll", boardId] }),
      queryClient.invalidateQueries({ queryKey: ["inbox"] }),
    ]);
}

/** Every poll on the board, newest first; `open` keeps only the open ones. */
export function usePolls(boardId: string, options: { open?: boolean } = {}) {
  return useQuery({
    queryKey: ["polls", boardId, options.open ?? false],
    queryFn: () =>
      apiFetch<PollDto[]>(
        `/boards/${boardId}/polls${options.open ? "?open=true" : ""}`,
      ),
  });
}

export function usePoll(boardId: string, pollId: string | null) {
  return useQuery({
    meta: INLINE_ERROR,
    queryKey: ["poll", boardId, pollId],
    queryFn: () => apiFetch<PollDto>(`/boards/${boardId}/polls/${pollId}`),
    enabled: !!pollId,
  });
}

export function useCreatePoll(boardId: string) {
  const invalidate = useInvalidatePolls(boardId);
  return useMutation({
    mutationFn: (dto: CreatePollDto) =>
      apiFetch<PollDto>(`/boards/${boardId}/polls`, {
        method: "POST",
        body: dto,
      }),
    onSuccess: invalidate,
    onError: showError,
  });
}

export function useAnswerPoll(boardId: string) {
  const invalidate = useInvalidatePolls(boardId);
  return useMutation({
    mutationFn: ({ pollId, dto }: { pollId: string; dto: AnswerPollDto }) =>
      apiFetch<PollDto>(`/boards/${boardId}/polls/${pollId}/answer`, {
        method: "PUT",
        body: dto,
      }),
    onSuccess: invalidate,
    onError: showError,
  });
}

export function useNudgePoll(boardId: string) {
  const invalidate = useInvalidatePolls(boardId);
  return useMutation({
    mutationFn: (pollId: string) =>
      apiFetch<{ nudged: number }>(`/boards/${boardId}/polls/${pollId}/nudge`, {
        method: "POST",
      }),
    onSuccess: invalidate,
    onError: showError,
  });
}

export function useClosePoll(boardId: string) {
  const invalidate = useInvalidatePolls(boardId);
  return useMutation({
    mutationFn: ({ pollId, reopen = false }: { pollId: string; reopen?: boolean }) =>
      apiFetch<PollDto>(
        `/boards/${boardId}/polls/${pollId}/${reopen ? "reopen" : "close"}`,
        { method: "POST" },
      ),
    onSuccess: invalidate,
    onError: showError,
  });
}

/** Links the event made from a poll, which closes the poll. */
export function useLinkPollEvent(boardId: string) {
  const invalidate = useInvalidatePolls(boardId);
  return useMutation({
    mutationFn: ({ pollId, eventId }: { pollId: string; eventId: string }) =>
      apiFetch<PollDto>(`/boards/${boardId}/polls/${pollId}/event`, {
        method: "PUT",
        body: { eventId },
      }),
    onSuccess: invalidate,
    onError: showError,
  });
}

export function useDeletePoll(boardId: string) {
  const invalidate = useInvalidatePolls(boardId);
  return useMutation({
    mutationFn: (pollId: string) =>
      apiFetch<{ deleted: true }>(`/boards/${boardId}/polls/${pollId}`, {
        method: "DELETE",
      }),
    onSuccess: invalidate,
    onError: showError,
  });
}

/** Asks someone outside the band, by name; the admin then sends their link. */
export function useAddFillIn(boardId: string) {
  const invalidate = useInvalidatePolls(boardId);
  return useMutation({
    mutationFn: ({ pollId, name }: { pollId: string; name: string }) =>
      apiFetch<FillInLinkDto>(`/boards/${boardId}/polls/${pollId}/fill-ins`, {
        method: "POST",
        body: { name },
      }),
    onSuccess: invalidate,
    onError: showError,
  });
}

/** A fill-in's private link, fetched when an admin is about to send it. */
export function useFillInLink(boardId: string) {
  return useMutation({
    mutationFn: ({ pollId, inviteeId }: { pollId: string; inviteeId: string }) =>
      apiFetch<FillInLinkDto>(
        `/boards/${boardId}/polls/${pollId}/fill-ins/${inviteeId}/link`,
      ),
    onError: showError,
  });
}

export function useRemoveFillIn(boardId: string) {
  const invalidate = useInvalidatePolls(boardId);
  return useMutation({
    mutationFn: ({ pollId, inviteeId }: { pollId: string; inviteeId: string }) =>
      apiFetch<PollDto>(
        `/boards/${boardId}/polls/${pollId}/fill-ins/${inviteeId}`,
        { method: "DELETE" },
      ),
    onSuccess: invalidate,
    onError: showError,
  });
}

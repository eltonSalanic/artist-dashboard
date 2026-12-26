"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AnswerPollDto,
  CreatePollDto,
  EventPeopleDto,
  SetEventPersonDto,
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
      // Answers and fill-ins show on the event the poll asks about.
      queryClient.invalidateQueries({ queryKey: ["event-people", boardId] }),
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

/**
 * Who can go to an event: the band, then fill-ins, each with what was said
 * last on the event page or in one of its Confirm polls.
 */
export function useEventPeople(boardId: string, eventId: string | null) {
  return useQuery({
    queryKey: ["event-people", boardId, eventId],
    queryFn: () =>
      apiFetch<EventPeopleDto>(`/boards/${boardId}/events/${eventId}/people`),
    enabled: !!eventId,
  });
}

function useEventPeopleMutation<T>(
  boardId: string,
  eventId: string,
  request: (body: T) => Promise<EventPeopleDto>,
) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidatePolls(boardId);
  return useMutation({
    mutationFn: request,
    onSuccess: (people) => {
      queryClient.setQueryData(["event-people", boardId, eventId], people);
      // Adding or removing a fill-in changes the event's open poll too.
      return invalidate();
    },
    onError: showError,
  });
}

/** Can go (true), can't (false), or cleared (null), for a bandmate or a fill-in. */
export function useSetEventPerson(boardId: string, eventId: string) {
  return useEventPeopleMutation(boardId, eventId, (dto: SetEventPersonDto) =>
    apiFetch<EventPeopleDto>(`/boards/${boardId}/events/${eventId}/people`, {
      method: "PUT",
      body: dto,
    }),
  );
}

export function useAddEventFillIn(boardId: string, eventId: string) {
  return useEventPeopleMutation(boardId, eventId, (name: string) =>
    apiFetch<EventPeopleDto>(
      `/boards/${boardId}/events/${eventId}/people/fill-ins`,
      { method: "POST", body: { name } },
    ),
  );
}

/** Off the event and its polls; their links stop working. */
export function useRemoveEventFillIn(boardId: string, eventId: string) {
  return useEventPeopleMutation(boardId, eventId, (name: string) =>
    apiFetch<EventPeopleDto>(
      `/boards/${boardId}/events/${eventId}/people/fill-ins?name=${encodeURIComponent(name)}`,
      { method: "DELETE" },
    ),
  );
}

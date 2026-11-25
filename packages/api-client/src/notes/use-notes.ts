"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NoteDto, NoteParentKind, UpdateNoteDto } from "@artist/shared";
import { apiFetch, notify } from "../client";
import { toUserMessage } from "../messages";

const showError = (error: unknown) =>
  notify.error(toUserMessage(error));

export const notesKey = (boardId: string, kind: NoteParentKind, parentId?: string) =>
  ["notes", boardId, kind, parentId ?? null] as const;

/**
 * The titled notes on one task, event, goal or reminder, or the band's own
 * (kind `BAND`, no `parentId`: the Notes widget), plus add / edit / delete.
 * Every write refetches the list (it is small).
 */
export function useNotes(boardId: string, kind: NoteParentKind, parentId?: string) {
  const queryClient = useQueryClient();
  const key = notesKey(boardId, kind, parentId);
  const isBand = kind === "BAND";
  const query = useQuery({
    queryKey: key,
    queryFn: () =>
      apiFetch<NoteDto[]>(
        `/boards/${boardId}/notes?kind=${kind}${isBand ? "" : `&parentId=${parentId}`}`,
      ),
    enabled: !!boardId && (isBand || !!parentId),
  });
  const refetch = () => queryClient.invalidateQueries({ queryKey: key });

  const add = useMutation({
    mutationFn: (dto: { title: string; body: string }) =>
      apiFetch<NoteDto>(`/boards/${boardId}/notes`, {
        method: "POST",
        body: isBand ? { kind, ...dto } : { kind, parentId, ...dto },
      }),
    onSuccess: refetch,
    onError: showError,
  });
  const update = useMutation({
    mutationFn: ({ noteId, dto }: { noteId: string; dto: UpdateNoteDto }) =>
      apiFetch<NoteDto>(`/boards/${boardId}/notes/${noteId}`, {
        method: "PATCH",
        body: dto,
      }),
    onSuccess: refetch,
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: (noteId: string) =>
      apiFetch(`/boards/${boardId}/notes/${noteId}`, { method: "DELETE" }),
    onSuccess: refetch,
    onError: showError,
  });

  return { ...query, add, update, remove };
}

/** The band's own notes: the Notes widget's ledger, last edited first. */
export const useBandNotes = (boardId: string) => useNotes(boardId, "BAND");

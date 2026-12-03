"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateNoteDto,
  NoteDto,
  NoteParentKind,
  UpdateNoteDto,
} from "@artist/shared";
import { apiFetch, notify } from "../client";
import { toUserMessage } from "../messages";

const showError = (error: unknown) =>
  notify.error(toUserMessage(error));

export const notesKey = (boardId: string, kind: NoteParentKind, parentId?: string) =>
  ["notes", boardId, kind, parentId ?? null] as const;

/** Adds one titled note to a task, event, goal or reminder. */
export const addNote = (boardId: string, dto: CreateNoteDto) =>
  apiFetch<NoteDto>(`/boards/${boardId}/notes`, { method: "POST", body: dto });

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
    mutationFn: (dto: { title: string; body: string }) => {
      if (kind === "BAND") return addNote(boardId, { kind, ...dto });
      // An item's note needs the item: the list query waits for it too.
      if (!parentId) throw new Error("This note has nothing to attach to yet.");
      return addNote(boardId, { kind, parentId, ...dto });
    },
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

/**
 * Adds a note to an item that the caller only learns the id of at save time:
 * the first note written on a new show's form, saved once the show exists.
 * Errors are left to the caller, which knows the item itself did save.
 */
export function useAddNote(boardId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: CreateNoteDto) => addNote(boardId, dto),
    onSuccess: (_note, dto) =>
      queryClient.invalidateQueries({
        queryKey: notesKey(
          boardId,
          dto.kind,
          "parentId" in dto ? dto.parentId : undefined,
        ),
      }),
  });
}

import { z } from 'zod';
import type { Action } from '../permissions';
import { noteReadableText } from '../note-format';

/**
 * Where a note lives. `BAND` is a standalone note in the band's Notes widget
 * (the ledger), attached to nothing. The rest hang off an item; shows,
 * meetings and rehearsals are EVENT.
 */
export const NoteParentKinds = ['BAND', 'TASK', 'EVENT', 'GOAL', 'REMINDER'] as const;
export type NoteParentKind = (typeof NoteParentKinds)[number];
/** The kinds that hang off an item and so carry a `parentId`. */
export const NoteItemKinds = ['TASK', 'EVENT', 'GOAL', 'REMINDER'] as const;
export type NoteItemKind = (typeof NoteItemKinds)[number];

/**
 * Who may add, edit or delete notes: whoever may edit the item itself. The
 * band's own notes are the Notes widget, which admins look after.
 */
export const NOTE_EDIT_ACTION: Record<NoteParentKind, Action> = {
  BAND: 'widget.manage',
  TASK: 'task.editFields',
  EVENT: 'event.manage',
  GOAL: 'goal.manage',
  REMINDER: 'reminder.manage',
};

export const noteParentSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('BAND') }),
  z.object({ kind: z.enum(NoteItemKinds), parentId: z.uuid() }),
]);
export type NoteParentDto = z.infer<typeof noteParentSchema>;

const noteFieldsSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().max(10_000).default(''),
});

export const createNoteSchema = z.intersection(noteParentSchema, noteFieldsSchema);
export type CreateNoteDto = z.infer<typeof createNoteSchema>;

export const updateNoteSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    body: z.string().max(10_000),
  })
  .partial();
export type UpdateNoteDto = z.infer<typeof updateNoteSchema>;

export interface NoteDto {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Whether a note matches a search: every word of the query appears in its
 * title or text, ignoring case and accents. An empty query matches all.
 * Formatting marks and link addresses don't count: only what the note reads as.
 */
export function noteMatches(note: Pick<NoteDto, 'title' | 'body'>, query: string): boolean {
  const fold = (s: string) =>
    s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const haystack = fold(`${note.title}\n${noteReadableText(note.body)}`);
  return fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

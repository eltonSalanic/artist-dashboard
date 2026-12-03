import { useRef, useState } from "react";
import { Alert } from "react-native";
import { router } from "expo-router";
import {
  NOTE_EDIT_ACTION,
  type NoteDto,
  type NoteParentKind,
} from "@artist/shared";
import { useNotes, usePermissions } from "@artist/api-client";
import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import type { TextInput } from "@/components/text-input";
import { FormGate } from "./form-gate";
import { FormScreen, useLeaveForm } from "./form-screen";
import { LinkSheet } from "./link-sheet";
import { NoteEditorField, NoteToolbar, useNoteEditor } from "./note-editor";
import { useRequiredFields } from "./required-fields";

/**
 * One titled note: a title and formatted text (bold, italic, lists, links), on a task, event, goal or
 * reminder, or one of the band's own in the Notes widget (kind `BAND`, no
 * `parentId`). New when `noteId` is absent.
 */
export function ItemNoteForm({
  boardId,
  kind,
  parentId,
  noteId,
}: {
  boardId: string;
  kind: NoteParentKind;
  parentId?: string;
  noteId?: string;
}) {
  const { can } = usePermissions();
  const notes = useNotes(boardId, kind, parentId);
  const note = noteId ? notes.data?.find((n) => n.id === noteId) : undefined;

  return (
    <FormGate
      allowed={can(NOTE_EDIT_ACTION[kind])}
      pending={!!noteId && notes.isPending}
      missing={!!noteId && !note}
      what="note"
    >
      <NoteFields notes={notes} note={note ?? null} />
    </FormGate>
  );
}

function NoteFields({
  notes,
  note,
}: {
  notes: ReturnType<typeof useNotes>;
  note: NoteDto | null;
}) {
  const leave = useLeaveForm();
  const [title, setTitle] = useState(note?.title ?? "");
  const [body, setBody] = useState(note?.body ?? "");
  const dirty = title !== (note?.title ?? "") || body !== (note?.body ?? "");
  const titleInput = useRef<TextInput>(null);
  const required = useRequiredFields([
    {
      name: "title",
      ref: titleInput,
      missing: title.trim().length === 0,
      message: "Add a title",
    },
  ]);
  const editor = useNoteEditor(note?.body ?? "", setBody);

  // The link on the selected words, or the one under the caret, to add,
  // change or take off in the link sheet. The selection is kept so the link
  // lands on it even though the sheet took focus from the editor.
  const [linking, setLinking] = useState<{
    words: string;
    url?: string;
    from: number;
    to: number;
  } | null>(null);
  const openLink = async () => {
    const state = editor.getEditorState();
    const words = await editor.getSelectedText();
    setLinking({ words, url: state.activeLink, ...state.selection });
  };
  const putLink = (url: string) => {
    if (!linking) return;
    editor.setSelection(linking.from, linking.to);
    editor.setLink(url);
    setLinking(null);
  };

  const save = async () => {
    if (!note) {
      await notes.add.mutateAsync({ title: title.trim(), body });
    } else {
      await notes.update.mutateAsync({
        noteId: note.id,
        dto: {
          ...(title !== note.title && { title: title.trim() }),
          ...(body !== note.body && { body }),
        },
      });
    }
  };

  // Only built for an existing note. Reading `note!.id` in a closure made
  // for every render crashed the new-note form: the compiler hoists the
  // property read into render, where `note` is null.
  const confirmDelete = note
    ? () =>
        Alert.alert(`Delete “${note.title}”?`, "This cannot be undone.", [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: () =>
              notes.remove.mutate(note.id, {
                onSuccess: () => leave(() => router.back()),
              }),
          },
        ])
    : undefined;

  return (
    <FormScreen
      title={note ? "Edit note" : "New note"}
      dirty={dirty}
      canSave={dirty || !note}
      required={required}
      saving={notes.add.isPending || notes.update.isPending}
      onSave={save}
      overlay={<NoteToolbar editor={editor} onLink={() => void openLink()} />}
    >
      <TextField
        label="Title"
        ref={titleInput}
        required
        error={required.error("title")}
        placeholder="Setlist, gear, load-in…"
        value={title}
        onChangeText={setTitle}
        autoFocus={!note}
        maxLength={200}
        returnKeyType="next"
      />
      <NoteEditorField editor={editor} label="Note" />
      {linking && (
        <LinkSheet
          words={linking.words}
          url={linking.url}
          onCancel={() => {
            setLinking(null);
            editor.focus();
          }}
          onSave={putLink}
          onRemove={linking.url ? () => putLink("") : undefined}
        />
      )}
      {confirmDelete && (
        <Button
          title="Delete note"
          variant="destructive"
          size="sm"
          disabled={notes.remove.isPending}
          onPress={confirmDelete}
        />
      )}
    </FormScreen>
  );
}

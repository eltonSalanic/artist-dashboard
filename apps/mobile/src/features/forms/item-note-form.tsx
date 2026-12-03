import { useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  NOTE_EDIT_ACTION,
  noteLinkAt,
  noteLinkMarkup,
  type NoteDto,
  type NoteParentKind,
} from '@artist/shared';
import { useNotes, usePermissions } from '@artist/api-client';
import { Button } from '@/components/button';
import { PosterText } from '@/components/poster-text';
import { TextField } from '@/components/text-field';
import type { TextInput } from '@/components/text-input';
import { FormGate } from './form-gate';
import { FormScreen, useLeaveForm } from './form-screen';
import { LinkSheet } from './link-sheet';
import { useRequiredFields } from './required-fields';
import { spacing, useTokens } from '@/theme';

/**
 * One titled note: a title and plain text, on a task, event, goal or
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
  const tokens = useTokens();
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const dirty = title !== (note?.title ?? '') || body !== (note?.body ?? '');
  const titleInput = useRef<TextInput>(null);
  const required = useRequiredFields([
    { name: 'title', ref: titleInput, missing: title.trim().length === 0, message: 'Add a title' },
  ]);

  // The note field's selection, kept after it blurs so the link button,
  // which takes focus from it, still knows what was selected.
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [linking, setLinking] = useState<{
    start: number;
    end: number;
    words: string;
    url?: string;
  } | null>(null);
  const existing = noteLinkAt(body, selection.start, selection.end);
  const selected = body.slice(selection.start, selection.end);
  const canLink = existing !== null || selected.trim() !== '';
  const openLink = () => {
    if (existing) setLinking(existing);
    else if (canLink) setLinking({ start: selection.start, end: selection.end, words: selected });
  };
  const putLink = (replacement: string) => {
    if (!linking) return;
    setBody(body.slice(0, linking.start) + replacement + body.slice(linking.end));
    const at = linking.start + replacement.length;
    setSelection({ start: at, end: at });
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
        Alert.alert(`Delete “${note.title}”?`, 'This cannot be undone.', [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () =>
              notes.remove.mutate(note.id, { onSuccess: () => leave(() => router.back()) }),
          },
        ])
    : undefined;

  return (
    <FormScreen
      title={note ? 'Edit note' : 'New note'}
      dirty={dirty}
      canSave={dirty || !note}
      required={required}
      saving={notes.add.isPending || notes.update.isPending}
      onSave={save}
    >
      <TextField
        label="Title"
        ref={titleInput}
        required
        error={required.error('title')}
        placeholder="Setlist, gear, load-in…"
        value={title}
        onChangeText={setTitle}
        autoFocus={!note}
        maxLength={200}
        returnKeyType="next"
      />
      <TextField
        label="Note"
        placeholder="Write something…"
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={10_000}
        style={{ minHeight: 200, textAlignVertical: 'top' }}
        onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
      />
      <View style={{ gap: spacing.xs, alignItems: 'flex-start' }}>
        <Button
          title={existing ? 'Edit link' : 'Link selected text'}
          variant="secondary"
          size="sm"
          icon={<Ionicons name="link-outline" size={16} color={tokens.foreground} />}
          disabled={!canLink}
          onPress={openLink}
        />
        <PosterText variant="cardMeta" color={tokens.mutedForeground}>
          Select some words to put a link on them. Addresses you type or paste become links
          on their own.
        </PosterText>
      </View>
      {linking && (
        <LinkSheet
          words={linking.words}
          url={linking.url}
          onCancel={() => setLinking(null)}
          onSave={(url) => putLink(noteLinkMarkup(linking.words, url))}
          onRemove={linking.url ? () => putLink(linking.words) : undefined}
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

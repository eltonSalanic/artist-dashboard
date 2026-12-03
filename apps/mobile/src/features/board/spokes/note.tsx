import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { noteMatches, noteReadableText } from '@artist/shared';
import { useBandNotes, usePermissions } from '@artist/api-client';
import { PosterText } from '@/components/poster-text';
import { Row } from '@/components/row';
import { SearchField } from '@/components/search-field';
import { SpokeList } from '@/components/spoke-list';
import { shortAgo } from '../format';
import { SpokeHeader } from '../spoke-header';
import { spacing, useTokens } from '@/theme';

/**
 * The band's Notes: a ledger of titled notes attached to nothing, last edited
 * first, with a search over their titles and text. Everyone reads them (a tap
 * opens one in full); admins add them from the header's + and edit them from
 * the note (`widget.manage`). Notes on tasks, shows and the rest stay on
 * their items and are not listed or searched here.
 */
export function NoteSpoke({ boardId }: { boardId: string }) {
  const tokens = useTokens();
  const { can } = usePermissions();
  const notes = useBandNotes(boardId);
  const [query, setQuery] = useState('');
  const all = notes.data ?? [];
  const shown = all.filter((note) => noteMatches(note, query));
  const canManage = can('widget.manage');

  return (
    <SpokeList
      pending={notes.isPending}
      error={notes.error}
      onRetry={() => void notes.refetch()}
      empty={all.length === 0}
      emptyIcon={{ sf: 'square.and.pencil', md: 'edit-note' }}
      emptyTitle="Nothing written yet"
      emptyBody={
        canManage
          ? "Setlists, gear, who's driving: the band's notes live here. Tap + to write one."
          : "Setlists, gear, who's driving: the band's notes live here."
      }
      header={
        <SpokeHeader
          boardId={boardId}
          widgetType="CUSTOM"
          summary={
            all.length > 0
              ? `${all.length} ${all.length === 1 ? 'note' : 'notes'} · edited ${shortAgo(all[0].updatedAt)}`
              : null
          }
        />
      }
      pinned={
        all.length > 0 ? (
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Search notes…"
            label="Search notes"
          />
        ) : undefined
      }
    >
      {shown.length === 0 ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center', gap: spacing.xs }}>
          <PosterText variant="title" color={tokens.foreground}>
            No matches
          </PosterText>
          <PosterText
            variant="body"
            color={tokens.mutedForeground}
            style={{ textAlign: 'center' }}
          >
            No note has “{query.trim()}” in its title or text.
          </PosterText>
        </View>
      ) : (
        shown.map((note, index) => (
          <Row
            key={note.id}
            first={index === 0}
            title={note.title}
            meta={firstLine(note.body)}
            trailing={shortAgo(note.updatedAt)}
            onPress={() => router.push(`/board/${boardId}/note/${note.id}`)}
          />
        ))
      )}
    </SpokeList>
  );
}

/** The opening of a note's text, on one line, for its row. */
function firstLine(body: string): string | null {
  const line = noteReadableText(body)
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l !== '');
  return line ?? null;
}

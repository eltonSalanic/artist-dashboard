import { useEffect, useRef } from 'react';
import { router, Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useBandNotes, usePermissions } from '@artist/api-client';
import { LinkedText } from '@/components/linked-text';
import { PosterText } from '@/components/poster-text';
import { DetailLoading, DetailMissing, HeaderEdit } from '@/features/board/detail-poster';
import { DetailHeader } from '@/features/board/detail-tiles';
import { shortAgo } from '@/features/board/format';
import { useWidgetInk } from '@/features/board/spoke-header';
import { spacing, useThemeColors, useTokens } from '@/theme';

/**
 * One of the band's notes (the Notes widget), read in full by everyone. Edit
 * in the header is for admins (`widget.manage`), and opens the note form,
 * where it can be deleted too. Wrapped by its route in `BoardPermissions`.
 */
export function NoteDetailScreen({ boardId, noteId }: { boardId: string; noteId: string }) {
  const colors = useThemeColors();
  const tokens = useTokens();
  const notes = useBandNotes(boardId);
  const ink = useWidgetInk(boardId, 'CUSTOM');
  const { can } = usePermissions();
  const note = notes.data?.find((n) => n.id === noteId);

  // Deleted from its form, the note leaves the list: go back to the list
  // rather than stand on a "not found" screen.
  const seen = useRef(false);
  const found = note !== undefined;
  useEffect(() => {
    if (found) seen.current = true;
    else if (seen.current && router.canGoBack()) router.back();
  }, [found]);

  if (notes.isPending) return <DetailLoading />;

  if (!note) {
    return <DetailMissing what="Note" reason="It may have been deleted, or belong to another band." />;
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: can('widget.manage')
            ? () => (
                <HeaderEdit
                  label="Edit note"
                  onPress={() => router.push(`/board/${boardId}/form/note?id=${note.id}`)}
                />
              )
            : undefined,
        }}
      />
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView
          style={{ flex: 1 }}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}
        >
          <DetailHeader boardId={boardId} ink={ink} label="Note" title={note.title} />
          <PosterText variant="cardMeta" color={tokens.mutedForeground}>
            Edited {shortAgo(note.updatedAt)}
          </PosterText>
          {note.body.trim() !== '' ? (
            <LinkedText
              variant="paragraph"
              color={tokens.foreground}
              linkColor={colors.primary}
              selectable
            >
              {note.body}
            </LinkedText>
          ) : (
            <PosterText variant="body" color={tokens.mutedForeground}>
              Just a title so far.
            </PosterText>
          )}
        </ScrollView>
      </View>
    </>
  );
}

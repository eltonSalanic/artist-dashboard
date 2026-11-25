import { useLocalSearchParams } from 'expo-router';
import { BoardPermissions } from '@/features/board/board-permissions';
import { NoteDetailScreen } from '@/screens/note-detail';

/** `/board/:boardId/note/:noteId` — one of the band's notes, read in full. */
export default function NoteDetail() {
  const { boardId, noteId } = useLocalSearchParams<{ boardId: string; noteId: string }>();

  return (
    <BoardPermissions boardId={boardId}>
      <NoteDetailScreen boardId={boardId} noteId={noteId} />
    </BoardPermissions>
  );
}

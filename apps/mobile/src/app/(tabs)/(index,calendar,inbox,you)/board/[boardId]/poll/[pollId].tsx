import { useLocalSearchParams } from 'expo-router';
import { BoardPermissions } from '@/features/board/board-permissions';
import { PollDetailScreen } from '@/screens/poll-detail';

/**
 * `/board/:boardId/poll/:pollId` — one availability poll. Where its push and
 * its inbox row land, so it opens from cold with the board in the path.
 * `?answer=1` (an ask you haven't answered) goes on to a Find poll's answer sheet.
 */
export default function PollDetail() {
  const { boardId, pollId, answer } = useLocalSearchParams<{
    boardId: string;
    pollId: string;
    answer?: string;
  }>();
  return (
    <BoardPermissions boardId={boardId}>
      <PollDetailScreen boardId={boardId} pollId={pollId} openAnswer={answer === '1'} />
    </BoardPermissions>
  );
}

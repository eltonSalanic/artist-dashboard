import { useLocalSearchParams } from 'expo-router';
import { BoardPermissions } from '@/features/board/board-permissions';
import { ShowMoneySheet } from '@/screens/show-money-sheet';

/** `/board/:boardId/show-money/:eventId` — a show's money and its entries, as a native sheet. */
export default function ShowMoney() {
  const { boardId, eventId } = useLocalSearchParams<{
    boardId: string;
    eventId: string;
  }>();

  return (
    <BoardPermissions boardId={boardId}>
      <ShowMoneySheet boardId={boardId} eventId={eventId} />
    </BoardPermissions>
  );
}

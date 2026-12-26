import { useLocalSearchParams } from 'expo-router';
import { BoardPermissions } from '@/features/board/board-permissions';
import { EventPeopleSheet } from '@/screens/event-people-sheet';

/** `/board/:boardId/event-people/:eventId` — who can go on an event, as a native sheet. */
export default function EventPeople() {
  const { boardId, eventId } = useLocalSearchParams<{ boardId: string; eventId: string }>();
  return (
    <BoardPermissions boardId={boardId}>
      <EventPeopleSheet boardId={boardId} eventId={eventId} />
    </BoardPermissions>
  );
}

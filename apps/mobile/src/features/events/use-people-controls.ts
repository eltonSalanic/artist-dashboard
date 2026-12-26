import { useState } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  useAddEventFillIn,
  useEventPeople,
  useMe,
  usePermissions,
  useRemoveEventFillIn,
  useSetEventPerson,
} from '@artist/api-client';
import type { EventDto } from '@artist/api-client';
import type { EventPersonDto } from '@artist/shared';
import { confirmAction, confirmHref, personActions, type PersonAction } from './event-people';

/**
 * Who can go on an event, for the line under its title and the sheet it opens:
 * the list, who may change what, adding and removing fill-ins, and Confirm.
 */
export function usePeopleControls(boardId: string, event: EventDto) {
  const { can } = usePermissions();
  const me = useMe(true).data?.user.id ?? null;
  const people = useEventPeople(boardId, event.id);
  const set = useSetEventPerson(boardId, event.id);
  const add = useAddEventFillIn(boardId, event.id);
  const remove = useRemoveEventFillIn(boardId, event.id);
  const [draft, setDraft] = useState('');
  const manage = can('event.people');
  const ask = can('poll.manage');
  const openPollId = people.data?.openPollId ?? null;

  const apply = (person: EventPersonDto, action: PersonAction) => {
    void Haptics.selectionAsync();
    if (action === 'remove') {
      Alert.alert(
        `Remove ${person.name}?`,
        'They come off this event and its polls, and their link stops working.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(person.name) },
        ],
      );
      return;
    }
    const available = action === 'yes' ? true : action === 'no' ? false : null;
    set.mutate(
      person.fillIn ? { fillInName: person.name, available } : { userId: person.userId!, available },
    );
  };

  const actionsFor = (person: EventPersonDto) => personActions(person, me, manage);

  const addFillIn = () => {
    const name = draft.trim();
    if (name === '') return;
    add.mutate(name, { onSuccess: () => setDraft('') });
  };

  /** 'see' opens the linked poll, 'confirm' starts one, null hides the button. */
  const confirmMode = ask ? confirmAction(event, openPollId) : null;
  const confirm = () => router.push(confirmHref(boardId, event, openPollId) as never);

  return {
    list: people.data?.people ?? null,
    me,
    manage,
    ask,
    openPollId,
    apply,
    actionsFor,
    confirmMode,
    draft,
    setDraft,
    addFillIn,
    confirm,
  };
}

export type PeopleControls = ReturnType<typeof usePeopleControls>;

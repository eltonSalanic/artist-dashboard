import { useState } from 'react';
import { ActionSheetIOS, Alert, Pressable, View } from 'react-native';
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
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { AddSomeonePill, NameBox } from '@/features/polls/add-name';
import { posterRadius, spacing, useScheme, useTokens } from '@/theme';
import { MONEY_COLORS } from '@/theme/money-colors';
import {
  ACTION_LABEL,
  confirmHref,
  personActions,
  shortName,
  statusWords,
  type PersonAction,
} from './event-people';

/**
 * Who can go, right under the event's title: plain text, not a card. The band
 * left to right as "Alex R", then fill-ins, each with a tick or a red cross
 * once said. Tapping your own name (or anyone's, as an admin) offers Can go /
 * Can't go / Clear; a fill-in also offers Remove. Admins get Add someone and
 * Confirm, which starts a Confirm poll filled in from the event, or opens the
 * one already asking.
 */
export function EventPeopleRow({ boardId, event }: { boardId: string; event: EventDto }) {
  const tokens = useTokens();
  const money = MONEY_COLORS[useScheme()];
  const { can } = usePermissions();
  const me = useMe(true).data?.user.id ?? null;
  const people = useEventPeople(boardId, event.id);
  const set = useSetEventPerson(boardId, event.id);
  const add = useAddEventFillIn(boardId, event.id);
  const remove = useRemoveEventFillIn(boardId, event.id);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const manage = can('event.people');
  const ask = can('poll.manage');

  if (!people.data) return null;
  const list = people.data.people;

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
      person.fillIn
        ? { fillInName: person.name, available }
        : { userId: person.userId!, available },
    );
  };

  const open = (person: EventPersonDto) => {
    const actions = personActions(person, me, manage);
    const labels = actions.map((a) => ACTION_LABEL[a]);
    if (process.env.EXPO_OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: person.name,
          options: [...labels, 'Cancel'],
          cancelButtonIndex: labels.length,
          destructiveButtonIndex: actions.indexOf('remove'),
        },
        (index) => {
          const action = actions[index];
          if (action) apply(person, action);
        },
      );
    } else {
      Alert.alert(
        person.name,
        undefined,
        actions.map((a) => ({
          text: ACTION_LABEL[a],
          style: a === 'remove' ? ('destructive' as const) : undefined,
          onPress: () => apply(person, a),
        })),
        { cancelable: true },
      );
    }
  };

  const save = () => {
    const name = draft.trim();
    if (name === '') return;
    add.mutate(name, { onSuccess: () => setDraft('') });
    setAdding(false);
  };

  return (
    <View style={{ gap: spacing.sm, paddingHorizontal: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <View style={{ height: 28, justifyContent: 'center' }}>
          <Icon name={{ sf: 'person.2.fill', md: 'groups' }} size={18} color={tokens.mutedForeground} />
        </View>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            columnGap: spacing.md,
            rowGap: spacing.xs,
          }}
        >
          {list.map((person) => {
            const actions = personActions(person, me, manage);
            const label = `${person.name}${person.fillIn ? ', fill-in' : ''}, ${statusWords(person.available)}`;
            return (
              <Pressable
                key={person.userId ?? `fill-in:${person.name}`}
                accessibilityRole={actions.length > 0 ? 'button' : 'text'}
                accessibilityLabel={label}
                accessibilityHint={actions.length > 0 ? 'Changes whether they can go' : undefined}
                disabled={actions.length === 0}
                hitSlop={6}
                onPress={() => open(person)}
                style={({ pressed }) => ({
                  minHeight: 28,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <PosterText
                  variant="body"
                  color={person.fillIn ? tokens.mutedForeground : tokens.foreground}
                  style={person.fillIn ? { fontStyle: 'italic' } : undefined}
                >
                  {shortName(person.name)}
                </PosterText>
                {person.available === true ? (
                  <Icon name={{ sf: 'checkmark.circle.fill', md: 'check-circle' }} size={16} color={money.positive} />
                ) : person.available === false ? (
                  <Icon name={{ sf: 'xmark.circle.fill', md: 'cancel' }} size={16} color={money.negative} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      {manage || ask ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingLeft: 26 }}>
          {manage && !adding ? <AddSomeonePill onPress={() => setAdding(true)} /> : null}
          {ask ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={people.data.openPollId ? 'See the Confirm poll' : 'Confirm who can go'}
              accessibilityHint={
                people.data.openPollId ? undefined : 'Starts a Confirm Availability poll for this event'
              }
              hitSlop={4}
              onPress={() => router.push(confirmHref(boardId, event, people.data.openPollId) as never)}
              style={({ pressed }) => ({
                minHeight: 36,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.xs,
                paddingLeft: spacing.sm + 2,
                paddingRight: spacing.md - 2,
                borderRadius: posterRadius.chip,
                borderCurve: 'continuous',
                backgroundColor: tokens.foreground,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Icon name={{ sf: 'calendar.badge.checkmark', md: 'event-available' }} size={14} color={tokens.background} />
              <PosterText variant="chip" numberOfLines={1} color={tokens.background}>
                {people.data.openPollId ? 'See poll' : 'Confirm'}
              </PosterText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {manage && adding ? (
        <View style={{ paddingLeft: 26 }}>
          <NameBox draft={draft} onChangeDraft={setDraft} onAdd={save} onClose={() => setAdding(false)} />
        </View>
      ) : null}
    </View>
  );
}

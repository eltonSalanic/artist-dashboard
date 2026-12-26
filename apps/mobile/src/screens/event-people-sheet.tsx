import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEvent, type EventDto } from '@artist/api-client';
import type { EventPersonDto } from '@artist/shared';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { SheetTint } from '@/components/sheet-tint';
import { Skeleton } from '@/components/skeleton';
import { headcount, shortName, statusWords } from '@/features/events/event-people';
import { usePeopleControls, type PeopleControls } from '@/features/events/use-people-controls';
import { NameBox } from '@/features/polls/add-name';
import { posterRadius, spacing, usePosterCanvas, useScheme } from '@/theme';
import { MONEY_COLORS } from '@/theme/money-colors';

/**
 * Who can go on an event: a row per member with a tick and a cross, the
 * fill-ins with Remove, Add someone and Confirm. A native sheet like the show
 * status one, so the bar ("Who can go"), grabber and tint are the app's own;
 * the event's name and the counts sit under the bar the way the status sheet
 * names its show.
 */
export function EventPeopleSheet({ boardId, eventId }: { boardId: string; eventId: string }) {
  const canvas = usePosterCanvas();
  const event = useEvent(boardId, eventId);
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  return (
    // A plain View, not a ScrollView, so the sheet fits its contents.
    <View
      style={{
        padding: spacing.md,
        paddingTop: headerHeight + spacing.sm,
        paddingBottom: spacing.md + insets.bottom,
        gap: spacing.md,
      }}
    >
      <SheetTint color={canvas.background} />
      {event.data ? (
        <People boardId={boardId} event={event.data} />
      ) : (
        [0, 1, 2].map((i) => <Skeleton key={i} width="100%" height={48} />)
      )}
    </View>
  );
}

function People({ boardId, event }: { boardId: string; event: EventDto }) {
  const canvas = usePosterCanvas();
  const people = usePeopleControls(boardId, event);
  const [adding, setAdding] = useState(false);
  if (!people.list) return [0, 1, 2].map((i) => <Skeleton key={i} width="100%" height={48} />);
  const band = people.list.filter((p) => !p.fillIn);
  const fillIns = people.list.filter((p) => p.fillIn);
  return (
    <>
      <View
        style={{
          paddingHorizontal: spacing.xs,
          paddingBottom: spacing.sm + 2,
          borderBottomWidth: 1,
          borderBottomColor: canvas.rule,
          gap: 2,
        }}
      >
        <PosterText variant="title" color={canvas.ink} numberOfLines={2}>
          {event.title}
        </PosterText>
        <PosterText variant="cardMeta" color={canvas.soft}>
          {headcount(people.list)}
        </PosterText>
      </View>

      <View style={{ paddingHorizontal: spacing.xs }}>
        {band.map((p) => (
          <PersonLine key={p.userId} person={p} people={people} />
        ))}
      </View>

      {fillIns.length > 0 || people.manage ? (
        <View style={{ paddingHorizontal: spacing.xs, gap: spacing.xs }}>
          <PosterText variant="label" color={canvas.soft}>
            FILL-INS
          </PosterText>
          {fillIns.map((p) => (
            <PersonLine key={`f:${p.name}`} person={p} people={people} />
          ))}
          {people.manage ? (
            adding ? (
              <NameBox
                draft={people.draft}
                onChangeDraft={people.setDraft}
                onAdd={() => {
                  people.addFillIn();
                  setAdding(false);
                }}
                onClose={() => setAdding(false)}
              />
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => setAdding(true)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  minHeight: 44,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Icon name={{ sf: 'plus.circle', md: 'add-circle-outline' }} size={20} color={canvas.ink} />
                <PosterText variant="body" color={canvas.ink}>
                  Add someone
                </PosterText>
              </Pressable>
            )
          ) : null}
        </View>
      ) : null}

      {people.confirmMode ? (
        <Button
          title={people.confirmMode === 'see' ? 'See the Confirm poll' : 'Confirm with a poll'}
          onPress={() => {
            router.back();
            people.confirm();
          }}
        />
      ) : null}
    </>
  );
}

/** A name, then a tick and a cross to press (filled when chosen), and Remove for fill-ins. */
function PersonLine({ person, people }: { person: EventPersonDto; people: PeopleControls }) {
  const canvas = usePosterCanvas();
  const money = MONEY_COLORS[useScheme()];
  const can = people.actionsFor(person).length > 0;
  const toggle = (value: boolean) =>
    people.apply(person, person.available === value ? 'clear' : value ? 'yes' : 'no');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52 }}>
      {/* The label sits on a View: iOS keeps a Text's first label after it changes. */}
      <View
        accessible
        accessibilityLabel={`${person.name}${person.fillIn ? ', fill-in' : ''}, ${statusWords(person.available)}`}
        style={{ flex: 1 }}
      >
        <PosterText
          variant="rowTitle"
          color={person.fillIn ? canvas.soft : canvas.ink}
          style={person.fillIn ? { fontStyle: 'italic' } : undefined}
        >
          {shortName(person.name)}
        </PosterText>
      </View>
      {[true, false].map((value) => {
        const on = person.available === value;
        const color = value ? money.positive : money.negative;
        return (
          <Pressable
            key={String(value)}
            accessibilityRole="button"
            accessibilityLabel={`${person.name} ${value ? 'can go' : 'can’t go'}`}
            accessibilityState={{ selected: on, disabled: !can }}
            disabled={!can}
            onPress={() => toggle(value)}
            style={({ pressed }) => ({
              width: 40,
              height: 40,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? color : canvas.rule,
              opacity: !can && !on ? 0.4 : pressed ? 0.7 : 1,
            })}
          >
            <Icon
              name={value ? { sf: 'checkmark', md: 'check' } : { sf: 'xmark', md: 'close' }}
              size={16}
              color={on ? '#fff' : canvas.soft}
            />
          </Pressable>
        );
      })}
      {person.fillIn && people.manage ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${person.name}`}
          onPress={() => people.apply(person, 'remove')}
          hitSlop={6}
          style={{ paddingHorizontal: spacing.sm, height: 40, justifyContent: 'center', borderRadius: posterRadius.chip }}
        >
          <PosterText variant="chip" color={money.negative}>
            Remove
          </PosterText>
        </Pressable>
      ) : null}
    </View>
  );
}

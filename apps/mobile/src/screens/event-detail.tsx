import { router, Stack } from 'expo-router';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { notify, useEvent, usePermissions, useShowSettlement } from '@artist/api-client';
import { formatMoney, mapsUrl } from '@artist/shared';
import { Icon } from '@/components/icon';
import { PosterText } from '@/components/poster-text';
import { Dot } from '@/components/row';
import { SectionCards } from '@/components/section';
import { TaskAttachments } from '@/features/attachments/task-attachments';
import { DetailLoading, DetailMissing, HeaderEdit } from '@/features/board/detail-poster';
import {
  ActionCapsule,
  CAPSULE_ROOM,
  DetailHeader,
  FactGrid,
  FactTile,
  ScrollAnchor,
  useScrollAnchors,
  type CapsuleAction,
} from '@/features/board/detail-tiles';
import { daysAway, timeOfDay } from '@/features/board/format';
import { EVENT_WIDGET, useWidgetInk } from '@/features/board/spoke-header';
import { ItemLinksSection } from '@/features/item-links/item-links-section';
import { ItemNotesSection } from '@/features/item-notes/item-notes-section';
import { EventReminderSection } from '@/features/reminders/event-reminder-section';
import { EventPeopleLine } from '@/features/events/event-people-line';
import { LinkedTasks } from '@/features/links/linked-tasks';
import { showStatusLabel } from '@/features/board/show-status';
import { spacing, useThemeColors } from '@/theme';

const TYPE_TITLE = { SHOW: 'Show', REHEARSAL: 'Rehearsal', MEETING: 'Meeting' } as const;

/**
 * The phone's maps app at the venue's address. Only the address is searched:
 * the venue's name alone can land in the wrong city.
 */
function openDirections(address: string) {
  const url = mapsUrl(address, process.env.EXPO_OS === 'ios' ? 'ios' : 'android');
  if (!url) return;
  void Linking.openURL(url).catch(() => notify.error('Could not open Maps.'));
}

/**
 * One show, rehearsal or meeting: when, where, the notes, its tasks, and its
 * files.
 *
 * It exists for the files. A show's rider, stage plot and setlist are what
 * the whole band needs on the day, and before this the only way into an event
 * on the phone was the admin's edit form, so a member could not reach them.
 * Read-only otherwise; Edit in the header opens that form for whoever may
 * change events. Wrapped by its route in `BoardPermissions`.
 *
 * A slim block in its widget's colour names it; the when, where, how far off,
 * status, the venue and the night's net are tiles; Status / Files / Directions sit in the
 * capsule at the bottom. The venue's name is a plain tile; only its address
 * opens Maps, and without one neither it nor Directions appears.
 */
export function EventDetailScreen({ boardId, eventId }: { boardId: string; eventId: string }) {
  const colors = useThemeColors();
  const event = useEvent(boardId, eventId);
  const { can } = usePermissions();
  const { scroll, anchor, scrollTo } = useScrollAnchors<'files'>();
  // Until the event lands its type is unknown; Shows is only a placeholder,
  // and the loading state paints no block with it.
  const ink = useWidgetInk(boardId, EVENT_WIDGET[event.data?.type ?? 'SHOW']);
  // The same query the money sheet makes, so it opens with its totals ready.
  const moneyVisible = can('finance.view') && event.data?.type === 'SHOW';
  const settlement = useShowSettlement(boardId, moneyVisible ? eventId : null);

  if (event.isPending) return <DetailLoading />;

  if (event.isError || !event.data) {
    return (
      <DetailMissing what="Event" reason="It may have been deleted, or belong to another band." />
    );
  }

  const e = event.data;
  const kind = TYPE_TITLE[e.type];
  const status = showStatusLabel(e.showStatus, e.startsAt, e.endsAt);
  const starts = new Date(e.startsAt);
  // An end equal to the start is "no end set", not a zero-length show.
  const ends = e.endsAt && e.endsAt !== e.startsAt ? e.endsAt : null;
  const sameYear = starts.getFullYear() === new Date().getFullYear();
  const openStatus =
    status && can('show.changeStatus') && !e.archivedAt
      ? () => router.push(`/board/${boardId}/show-status/${e.id}`)
      : undefined;
  const money = settlement.data;
  const address = e.address?.trim() || null;

  const actions: CapsuleAction[] = [
    ...(openStatus
      ? [
          {
            key: 'status',
            label: 'Status',
            icon: { sf: 'ticket', md: 'confirmation-number' },
            accessibilityLabel: 'Change show status',
            onPress: openStatus,
          } satisfies CapsuleAction,
        ]
      : []),
    {
      key: 'files',
      label: 'Files',
      icon: { sf: 'doc.on.doc', md: 'description' },
      accessibilityHint: 'Jumps to the files',
      onPress: () => scrollTo('files'),
    },
    ...(address
      ? [
          {
            key: 'directions',
            label: 'Directions',
            icon: { sf: 'map', md: 'map' },
            accessibilityHint: 'Opens Maps at the address',
            onPress: () => openDirections(address),
          } satisfies CapsuleAction,
        ]
      : []),
  ];

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: can('event.manage')
            ? () => (
                <HeaderEdit
                  label={`Edit ${kind.toLowerCase()}`}
                  onPress={() => router.push(`/board/${boardId}/form/event?id=${e.id}`)}
                />
              )
            : undefined,
        }}
      />
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScrollView
          ref={scroll}
          style={{ flex: 1 }}
          contentInsetAdjustmentBehavior="automatic"
          // The name box under the title: its check must add on the first tap.
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: spacing.md + CAPSULE_ROOM,
            gap: spacing.md,
          }}
        >
          <DetailHeader
            boardId={boardId}
            ink={ink}
            label={kind}
            aside={e.archivedAt ? 'Archived' : null}
            title={e.title}
          />

          <EventPeopleLine boardId={boardId} eventId={e.id} />

          <FactGrid>
            <FactTile
              ink={ink}
              label="Date"
              value={starts.toLocaleDateString(undefined, {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}
              sub={sameYear ? null : String(starts.getFullYear())}
            />
            <FactTile
              ink={ink}
              label="Time"
              value={timeOfDay(e.startsAt)}
              sub={ends ? `until ${timeOfDay(ends)}` : null}
            />
            <FactTile
              ink={ink}
              label="When"
              value={daysAway(e.startsAt)}
            />
            {status && e.showStatus ? (
              <FactTile
                ink={ink}
                label="Status"
                value={status.label}
                lead={<Dot color={e.showStatus.color} size={11} />}
                onPress={openStatus}
                picker
                accessibilityHint="Changes the show's status"
              />
            ) : null}
            {e.location || address ? (
              <FactTile ink={ink} wide label="Venue" value="">
                <VenueValue
                  name={e.location}
                  address={address}
                  onOpenAddress={() => address && openDirections(address)}
                />
              </FactTile>
            ) : null}
            {moneyVisible ? (
              <FactTile
                ink={ink}
                label="Net"
                value={money ? formatMoney(money.netCents, money.currency) : '…'}
                empty={!money || money.entries.length === 0}
                sub={
                  money
                    ? money.entries.length === 0
                      ? 'Nothing logged yet'
                      : `${money.entries.length} ${money.entries.length === 1 ? 'entry' : 'entries'}`
                    : null
                }
                onPress={() => router.push(`/board/${boardId}/show-money/${e.id}`)}
                accessibilityHint="Opens the show's money: every entry, and adding or removing one"
              />
            ) : null}
            {!e.archivedAt && (
              <FactTile ink={ink} wide label="Remind me at" value="">
                <EventReminderSection boardId={boardId} eventId={e.id} bare />
              </FactTile>
            )}
          </FactGrid>

          <SectionCards>
            <ItemNotesSection
              boardId={boardId}
              kind="EVENT"
              parentId={e.id}
              canEdit={can('event.manage')}
            />

            <ItemLinksSection boardId={boardId} kind="EVENT" parentId={e.id} />

            <LinkedTasks
              boardId={boardId}
              link={{ eventId: e.id }}
              archived={e.archivedAt !== null}
            />

            <ScrollAnchor ink={ink} {...anchor('files')}>
              <TaskAttachments boardId={boardId} parent={{ eventId: e.id }} />
            </ScrollAnchor>
          </SectionCards>
        </ScrollView>
        <ActionCapsule ink={ink} actions={actions} />
      </View>
    </>
  );
}

/**
 * The venue's name and its address in one tile. Only the address is a link
 * (to Maps), set in the accent colour with a map symbol so it reads as one.
 */
function VenueValue({
  name,
  address,
  onOpenAddress,
}: {
  name: string | null;
  address: string | null;
  onOpenAddress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <View style={{ gap: spacing.xs }}>
      {name ? (
        <PosterText variant="title" color={colors.foreground} numberOfLines={3}>
          {name}
        </PosterText>
      ) : null}
      {address ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Address: ${address}`}
          accessibilityHint="Opens Maps at this address"
          hitSlop={8}
          onPress={onOpenAddress}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: spacing.xs + 2,
            minHeight: 44,
            paddingVertical: spacing.xs,
            opacity: pressed ? 0.5 : 1,
          })}
        >
          <Icon name={{ sf: 'map', md: 'map' }} size={16} color={colors.primary} />
          <PosterText
            variant="body"
            color={colors.primary}
            numberOfLines={3}
            style={{ flexShrink: 1, textDecorationLine: 'underline' }}
          >
            {address}
          </PosterText>
        </Pressable>
      ) : null}
    </View>
  );
}

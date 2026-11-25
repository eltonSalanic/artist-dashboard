import { useEffect, useRef, useState } from 'react';
import type { View } from 'react-native';
import { router } from 'expo-router';
import { EventTypes, type EventType } from '@artist/shared';
import {
  useCreateEvent,
  useMyEventReminders,
  useSetEventReminder,
  useDeleteEvent,
  useEvent,
  usePermissions,
  useUpdateEvent,
  type EventDto,
} from '@artist/api-client';
import { PosterText } from '@/components/poster-text';
import { MY_REMINDER_HINT, PAST_REMINDER_ERROR } from '@/features/reminders/my-reminder-section';
import { useThemeColors } from '@/theme';
import { FormGate } from './form-gate';
import { FormScreen } from './form-screen';
import { useRequiredFields } from './required-fields';
import type { TextInput } from '@/components/text-input';
import { EVENT_WIDGET, useWidgetInk } from '@/features/board/spoke-header';
import { FormPoster } from './form-poster';
import { ChoiceTile, DateTile, TextTile } from './form-tiles';
import { FactGrid } from '@/features/board/detail-tiles';
import { ItemActions } from './item-actions';

const TYPE_LABEL: Record<EventType, string> = {
  SHOW: 'Show',
  REHEARSAL: 'Rehearsal',
  MEETING: 'Meeting',
};

const TYPE_PLACEHOLDER: Record<EventType, string> = {
  SHOW: 'Name the show',
  REHEARSAL: 'What are you rehearsing?',
  MEETING: "What's the meeting about?",
};

/**
 * A show, rehearsal or meeting. These are instants, not calendar days: a
 * load-in at 23:30 is that evening wherever the band is, so the picked local
 * time goes through a plain `toISOString()` — unlike a due date.
 */
export function EventForm({
  boardId,
  eventId,
  type,
}: {
  boardId: string;
  eventId?: string;
  /** The type a new event starts as — the spoke it was created from. */
  type?: EventType;
}) {
  const { can } = usePermissions();
  const event = useEvent(boardId, eventId ?? null);

  return (
    <FormGate
      allowed={can('event.manage')}
      pending={!!eventId && event.isPending}
      missing={!!eventId && !event.data}
      what={TYPE_LABEL[event.data?.type ?? type ?? 'SHOW'].toLowerCase()}
    >
      <EventFields boardId={boardId} event={event.data ?? null} initialType={type} />
    </FormGate>
  );
}

function EventFields({
  boardId,
  event,
  initialType,
}: {
  boardId: string;
  event: EventDto | null;
  initialType?: EventType;
}) {
  const create = useCreateEvent(boardId);
  const update = useUpdateEvent(boardId);
  const remove = useDeleteEvent(boardId);
  const myReminders = useMyEventReminders(boardId);
  const setReminder = useSetEventReminder(boardId);

  const initial = {
    type: event?.type ?? initialType ?? ('SHOW' as EventType),
    title: event?.title ?? '',
    location: event?.location ?? '',
    address: event?.address ?? '',
    startsAt: event ? new Date(event.startsAt) : null,
    endsAt: event?.endsAt ? new Date(event.endsAt) : null,
  };
  const [type, setType] = useState<EventType>(initial.type);
  const [title, setTitle] = useState(initial.title);
  const [location, setLocation] = useState(initial.location);
  const [address, setAddress] = useState(initial.address);
  const [startsAt, setStartsAt] = useState<Date | null>(initial.startsAt);
  const [endsAt, setEndsAt] = useState<Date | null>(initial.endsAt);

  // "Remind me at": the editor's own reminder, not part of the event. Saved
  // alongside it, once the event exists to hang it on.
  const savedReminder = event ? (myReminders.data?.get(event.id) ?? null) : null;
  const initialReminder = savedReminder ? new Date(savedReminder) : null;
  const [remindAt, setRemindAt] = useState<Date | null>(initialReminder);
  const touchedReminder = useRef(false);
  // On edit the list can land after the form opened.
  useEffect(() => {
    if (!touchedReminder.current) setRemindAt(savedReminder ? new Date(savedReminder) : null);
  }, [savedReminder]);
  // Checked when picked (a clock read can't happen during render).
  const [reminderInPast, setReminderInPast] = useState(false);

  const iso = (d: Date | null) => d?.toISOString() ?? null;
  const dirty =
    type !== initial.type ||
    title !== initial.title ||
    location !== initial.location ||
    address !== initial.address ||
    iso(startsAt) !== iso(initial.startsAt) ||
    iso(endsAt) !== iso(initial.endsAt) ||
    iso(remindAt) !== iso(initialReminder);
  // The API refuses this too; saying so here keeps the person on the form.
  const endsBeforeStart = !!startsAt && !!endsAt && endsAt < startsAt;
  const label = TYPE_LABEL[type].toLowerCase();

  const titleInput = useRef<TextInput>(null);
  const startsRow = useRef<View>(null);
  const required = useRequiredFields([
    { name: 'title', ref: titleInput, missing: title.trim().length === 0, message: 'Add a title' },
    { name: 'starts', ref: startsRow, missing: !startsAt, message: 'Pick when it starts' },
  ]);

  const save = async () => {
    if (!startsAt) return;
    let eventId = event?.id;
    if (!event) {
      const created = await create.mutateAsync({
        type,
        title: title.trim(),
        location: location.trim() || undefined,
        address: address.trim() || undefined,
        startsAt: startsAt.toISOString(),
        endsAt: iso(endsAt),
      });
      eventId = created.id;
    } else {
      const dto = {
        ...(type !== initial.type && { type }),
        ...(title !== initial.title && { title: title.trim() }),
        ...(location !== initial.location && { location: location.trim() || null }),
        ...(address !== initial.address && { address: address.trim() || null }),
        ...(iso(startsAt) !== iso(initial.startsAt) && {
          startsAt: startsAt.toISOString(),
        }),
        ...(iso(endsAt) !== iso(initial.endsAt) && { endsAt: iso(endsAt) }),
      };
      if (Object.keys(dto).length > 0) await update.mutateAsync({ eventId: event.id, dto });
    }
    if (eventId && iso(remindAt) !== iso(initialReminder)) {
      await setReminder.mutateAsync({ eventId, remindAt: iso(remindAt) });
    }
  };

  // Follows the type chips, so switching a show to a rehearsal repaints the
  // block in Next Rehearsals' colour before it is saved.
  const ink = useWidgetInk(boardId, EVENT_WIDGET[type]);
  const colors = useThemeColors();

  return (
    <FormScreen
      title={event ? `Edit ${label}` : `New ${label}`}
      dirty={dirty}
      canSave={!endsBeforeStart && !reminderInPast && (dirty || !event)}
      saving={create.isPending || update.isPending || setReminder.isPending}
      onSave={save}
      postered
      required={required}
    >
      <FormPoster
        boardId={boardId}
        ink={ink}
        label={event ? `Edit ${label}` : `New ${label}`}
        fieldLabel="Title"
        placeholder={TYPE_PLACEHOLDER[type]}
        value={title}
        onChangeText={setTitle}
        autoFocus={!event}
        ref={titleInput}
        required
        error={required.error('title')}
        maxLength={200}
      />
      <FactGrid>
        <ChoiceTile
          ink={ink}
          label="Type"
          choices={EventTypes.map((t) => ({ value: t, label: TYPE_LABEL[t] }))}
          value={type}
          onChange={setType}
        />
        <TextTile
          ink={ink}
          label="Venue"
          placeholder="The venue's name"
          value={location}
          onChangeText={setLocation}
          maxLength={300}
        />
        <TextTile
          ink={ink}
          wide
          label="Address"
          placeholder="Street, city — opens in Maps"
          value={address}
          onChangeText={setAddress}
          maxLength={500}
          textContentType="fullStreetAddress"
          autoComplete="street-address"
        />
        <DateTile
          ink={ink}
          label="Starts"
          mode="datetime"
          value={startsAt}
          onChange={setStartsAt}
          clearable={false}
          required
          ref={startsRow}
          error={required.error('starts')}
        />
        <DateTile
          ink={ink}
          label="Ends"
          mode="datetime"
          value={endsAt}
          onChange={setEndsAt}
          error={endsBeforeStart ? "It can't end before it starts." : null}
        />
        <DateTile
          ink={ink}
          label="Remind me at"
          mode="datetime"
          value={remindAt}
          onChange={(next) => {
            touchedReminder.current = true;
            setRemindAt(next);
            setReminderInPast(!!next && next.getTime() <= Date.now());
          }}
          error={reminderInPast ? PAST_REMINDER_ERROR : null}
        />
      </FactGrid>
      <PosterText variant="cardMeta" color={colors.mutedForeground}>
        {MY_REMINDER_HINT}
      </PosterText>

      {event && (
        <ItemActions
          boardId={boardId}
          kind="EVENT"
          id={event.id}
          itemLabel={label}
          archivedAt={event.archivedAt}
          liveTaskCount={event.taskCount}
          archivedTaskCount={event.archivedTaskCount}
          linkedTaskCount={event.linkedTaskCount}
          canDelete
          onDelete={(cascadeTasks) =>
            remove.mutateAsync({ eventId: event.id, cascadeTasks })
          }
          onDone={() => router.back()}
        />
      )}
    </FormScreen>
  );
}

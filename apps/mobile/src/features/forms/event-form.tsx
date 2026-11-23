import { useRef, useState } from 'react';
import type { View } from 'react-native';
import { router } from 'expo-router';
import { EventTypes, type EventType } from '@artist/shared';
import {
  useCreateEvent,
  useDeleteEvent,
  useEvent,
  usePermissions,
  useUpdateEvent,
  type EventDto,
} from '@artist/api-client';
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

  const initial = {
    type: event?.type ?? initialType ?? ('SHOW' as EventType),
    title: event?.title ?? '',
    location: event?.location ?? '',
    startsAt: event ? new Date(event.startsAt) : null,
    endsAt: event?.endsAt ? new Date(event.endsAt) : null,
  };
  const [type, setType] = useState<EventType>(initial.type);
  const [title, setTitle] = useState(initial.title);
  const [location, setLocation] = useState(initial.location);
  const [startsAt, setStartsAt] = useState<Date | null>(initial.startsAt);
  const [endsAt, setEndsAt] = useState<Date | null>(initial.endsAt);

  const iso = (d: Date | null) => d?.toISOString() ?? null;
  const dirty =
    type !== initial.type ||
    title !== initial.title ||
    location !== initial.location ||
    iso(startsAt) !== iso(initial.startsAt) ||
    iso(endsAt) !== iso(initial.endsAt);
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
    if (!event) {
      await create.mutateAsync({
        type,
        title: title.trim(),
        location: location.trim() || undefined,
        startsAt: startsAt.toISOString(),
        endsAt: iso(endsAt),
      });
    } else {
      const dto = {
        ...(type !== initial.type && { type }),
        ...(title !== initial.title && { title: title.trim() }),
        ...(location !== initial.location && { location: location.trim() || null }),
        ...(iso(startsAt) !== iso(initial.startsAt) && {
          startsAt: startsAt.toISOString(),
        }),
        ...(iso(endsAt) !== iso(initial.endsAt) && { endsAt: iso(endsAt) }),
      };
      await update.mutateAsync({ eventId: event.id, dto });
    }
  };

  // Follows the type chips, so switching a show to a rehearsal repaints the
  // block in Next Rehearsals' colour before it is saved.
  const ink = useWidgetInk(boardId, EVENT_WIDGET[type]);

  return (
    <FormScreen
      title={event ? `Edit ${label}` : `New ${label}`}
      dirty={dirty}
      canSave={!endsBeforeStart && (dirty || !event)}
      saving={create.isPending || update.isPending}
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
          icon={{ sf: 'square.grid.2x2', md: 'category' }}
          label="Type"
          choices={EventTypes.map((t) => ({ value: t, label: TYPE_LABEL[t] }))}
          value={type}
          onChange={setType}
        />
        <DateTile
          ink={ink}
          icon={{ sf: 'calendar', md: 'event' }}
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
          icon={{ sf: 'clock', md: 'schedule' }}
          label="Ends"
          mode="datetime"
          value={endsAt}
          onChange={setEndsAt}
          error={endsBeforeStart ? "It can't end before it starts." : null}
        />
        <TextTile
          ink={ink}
          icon={{ sf: 'mappin.and.ellipse', md: 'place' }}
          label="Venue"
          placeholder="Where is it?"
          value={location}
          onChangeText={setLocation}
          maxLength={300}
        />
      </FactGrid>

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

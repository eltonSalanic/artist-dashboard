import { useEffect, useRef, useState } from 'react';
import { Alert, type View } from 'react-native';
import { router } from 'expo-router';
import {
  EventTypes,
  NOTE_EDIT_ACTION,
  defaultShowStatus,
  type EventType,
} from '@artist/shared';
import {
  useAddNote,
  useBoard,
  useCreateEvent,
  useMyEventReminders,
  useSetEventReminder,
  useDeleteEvent,
  useEvent,
  useLinkPollEvent,
  usePermissions,
  usePoll,
  useUpdateEvent,
  type EventDto,
} from '@artist/api-client';
import { MY_REMINDER_HINT, PAST_REMINDER_ERROR } from '@/features/reminders/my-reminder-section';
import { FormGate } from './form-gate';
import { FormScreen } from './form-screen';
import { useRequiredFields } from './required-fields';
import type { TextInput } from '@/components/text-input';
import { EVENT_WIDGET, useWidgetInk } from '@/features/board/spoke-header';
import { FormPoster } from './form-poster';
import { ChoiceTile, DateTile, VenueTile } from './form-tiles';
import { FactGrid } from '@/features/board/detail-tiles';
import { ItemActions } from './item-actions';
import { NoteTile } from './note-tile';
import { NoteToolbar, useNoteEditor, useNoteLinkSheet } from './note-editor';
import { ShowStatusTile } from './show-status-tile';
import { followUpFailureNotice, settleFollowUps, type FollowUp } from './create-follow-ups';
import { pollDate } from '@/features/polls/poll-time';

/** A new event made from an availability poll: the poll, and the day and time picked. */
export interface FromPoll {
  pollId: string;
  day: string;
  start: number | null;
  end: number | null;
}

/** With no time picked on the poll, a new event starts at 7 PM: bands meet in the evening. */
const POLL_DEFAULT_START = 19 * 60;

const TYPE_LABEL: Record<EventType, string> = {
  SHOW: 'Show',
  REHEARSAL: 'Rehearsal',
  MEETING: 'Meeting',
};

/** The title a note written on the new-event form is saved under. */
const FIRST_NOTE_TITLE = 'Notes';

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
  fromPoll,
}: {
  boardId: string;
  eventId?: string;
  /** The type a new event starts as — the spoke it was created from. */
  type?: EventType;
  /** Filled in from an availability poll, and linked to it once saved. */
  fromPoll?: FromPoll;
}) {
  const { can } = usePermissions();
  const event = useEvent(boardId, eventId ?? null);
  const poll = usePoll(boardId, fromPoll && !eventId ? fromPoll.pollId : null);

  const prefill =
    fromPoll && poll.data
      ? {
          pollId: fromPoll.pollId,
          type: poll.data.eventType,
          title: poll.data.title ?? '',
          location: poll.data.location ?? '',
          address: poll.data.address ?? '',
          note: poll.data.description ?? '',
          startsAt: pollDate(fromPoll.day, fromPoll.start ?? POLL_DEFAULT_START),
          endsAt: fromPoll.start !== null && fromPoll.end !== null ? pollDate(fromPoll.day, fromPoll.end) : null,
        }
      : undefined;

  return (
    <FormGate
      allowed={can('event.manage')}
      pending={(!!eventId && event.isPending) || (!!fromPoll && !eventId && poll.isPending)}
      missing={!!eventId && !event.data}
      what={TYPE_LABEL[event.data?.type ?? type ?? 'SHOW'].toLowerCase()}
    >
      <EventFields
        boardId={boardId}
        event={event.data ?? null}
        initialType={prefill?.type ?? type}
        prefill={prefill}
      />
    </FormGate>
  );
}

function EventFields({
  boardId,
  event,
  initialType,
  prefill,
}: {
  boardId: string;
  event: EventDto | null;
  initialType?: EventType;
  prefill?: {
    pollId: string;
    title: string;
    location: string;
    address: string;
    note: string;
    startsAt: Date;
    endsAt: Date | null;
  };
}) {
  const create = useCreateEvent(boardId);
  const update = useUpdateEvent(boardId);
  const remove = useDeleteEvent(boardId);
  const myReminders = useMyEventReminders(boardId);
  const setReminder = useSetEventReminder(boardId);
  const addNote = useAddNote(boardId);
  const linkPoll = useLinkPollEvent(boardId);
  const board = useBoard(boardId);
  const { can } = usePermissions();

  const initial = {
    type: event?.type ?? initialType ?? ('SHOW' as EventType),
    title: event?.title ?? prefill?.title ?? '',
    location: event?.location ?? prefill?.location ?? '',
    address: event?.address ?? prefill?.address ?? '',
    startsAt: event ? new Date(event.startsAt) : (prefill?.startsAt ?? null),
    endsAt: event?.endsAt ? new Date(event.endsAt) : (prefill?.endsAt ?? null),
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

  // A new show's status, picked here rather than on the show screen
  // afterwards. Null until picked: the API then gives it the board's default,
  // which is also what the tile shows. Editing a show's status stays on the
  // show screen, where cancelling one warns about money still expected.
  const showStatuses = [...(board.data?.showStatuses ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
  const [showStatusId, setShowStatusId] = useState<string | null>(null);
  const pickedStatus = showStatuses.find((s) => s.id === showStatusId) ?? null;
  const shownStatus = pickedStatus ?? defaultShowStatus(showStatuses);
  const canPickStatus =
    !event && type === 'SHOW' && can('show.changeStatus') && showStatuses.length > 0;

  // The first note, written while creating; saved as a titled note once the
  // event exists. Later notes are added from the event's own screen.
  const canAddNote = !event && can(NOTE_EDIT_ACTION.EVENT);
  const [noteBody, setNoteBody] = useState(prefill?.note ?? '');
  const noteEditor = useNoteEditor(prefill?.note ?? '', setNoteBody, 'Setlist, gear, load-in…');
  const noteLink = useNoteLinkSheet(noteEditor);

  const iso = (d: Date | null) => d?.toISOString() ?? null;
  const dirty =
    type !== initial.type ||
    title !== initial.title ||
    location !== initial.location ||
    address !== initial.address ||
    iso(startsAt) !== iso(initial.startsAt) ||
    iso(endsAt) !== iso(initial.endsAt) ||
    iso(remindAt) !== iso(initialReminder) ||
    (canPickStatus && pickedStatus !== null) ||
    (canAddNote && noteBody.trim() !== '');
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
    const eventId = event?.id;
    if (!event) {
      // A failure here rejects and keeps the form open: nothing was made.
      const created = await create.mutateAsync({
        type,
        title: title.trim(),
        location: location.trim() || undefined,
        address: address.trim() || undefined,
        startsAt: startsAt.toISOString(),
        endsAt: iso(endsAt),
        // In the same request, so a show never exists in the wrong status.
        ...(canPickStatus && pickedStatus && { showStatusId: pickedStatus.id }),
      });
      // From here the event exists. The rest needs its id; if any of it
      // fails, the form still closes (a second Save would make the event
      // twice) and says what to add again.
      const followUps: { kind: FollowUp; run: () => Promise<unknown> }[] = [];
      const note = noteBody.trim();
      if (canAddNote && note) {
        followUps.push({
          kind: 'note',
          run: () =>
            addNote.mutateAsync({
              kind: 'EVENT',
              parentId: created.id,
              title: FIRST_NOTE_TITLE,
              body: note,
            }),
        });
      }
      if (prefill) {
        // Closes the poll and points it at the event.
        followUps.push({
          kind: 'poll',
          run: () => linkPoll.mutateAsync({ pollId: prefill.pollId, eventId: created.id }),
        });
      }
      if (remindAt) {
        followUps.push({
          kind: 'reminder',
          run: () => setReminder.mutateAsync({ eventId: created.id, remindAt: iso(remindAt) }),
        });
      }
      const notice = followUpFailureNotice(label, await settleFollowUps(followUps));
      if (notice) Alert.alert(notice.title, notice.message);
      return;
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

  return (
    <FormScreen
      title={event ? `Edit ${label}` : `New ${label}`}
      dirty={dirty}
      canSave={!endsBeforeStart && !reminderInPast && (dirty || !event)}
      saving={
        create.isPending || update.isPending || setReminder.isPending || addNote.isPending
      }
      onSave={save}
      postered
      required={required}
      overlay={
        canAddNote ? <NoteToolbar editor={noteEditor} onLink={noteLink.openLink} /> : undefined
      }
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
        {canPickStatus && shownStatus ? (
          <ShowStatusTile
            ink={ink}
            statuses={showStatuses}
            value={shownStatus.id}
            onChange={setShowStatusId}
          />
        ) : null}
        <VenueTile
          ink={ink}
          wide
          name={location}
          onChangeName={setLocation}
          address={address}
          onChangeAddress={setAddress}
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
          hint={MY_REMINDER_HINT}
        />
      </FactGrid>
      {canAddNote && (
        <FactGrid>
          <NoteTile ink={ink} label="Notes" editor={noteEditor} />
        </FactGrid>
      )}
      {noteLink.sheet}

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

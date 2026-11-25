"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  cancelledShowMoneyNotice,
  EventTypes,
  mapsUrl,
  type EventType,
} from "@artist/shared";
import {
  useBoard,
  useChangeShowStatus,
  usePermissions,
} from "@artist/api-client";
import { ArchivedBanner } from "@/features/archive/archived-banner";
import { ItemActions } from "@/features/archive/item-actions";
import { isNotFound, toUserMessage, useTasks } from "@artist/api-client";
import { useDeleteEvent, useEvent, useUpdateEvent } from "@artist/api-client";
import { useDetailParams } from "./use-detail-params";
import {
  EventTypeBadge,
  eventTypeLabel,
  formatDateTime,
  fromLocalInputValue,
  ShowStatusPill,
  toLocalInputValue,
} from "./planning-bits";
import { StatusSelect } from "@/features/tasks/task-bits";
import { LinkedTasks } from "./linked-tasks";
import { TaskAttachments } from "@/features/comments/task-attachments";
import type { EventDto } from "@artist/api-client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ItemLinks } from "@/features/links/item-links";
import { ItemNotes } from "@/features/notes/item-notes";
import { ShowMoney } from "@/features/finances/show-money";
import { BandTag } from "@/features/shell/band-tag";

export function EventDetailModal({ boardId }: { boardId: string }) {
  const { get, close } = useDetailParams();
  const eventId = get("event");

  return (
    <Dialog open={!!eventId} onOpenChange={(open) => !open && close("event")}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        {eventId && (
          <EventDetail
            key={eventId}
            boardId={boardId}
            eventId={eventId}
            onClose={() => close("event")}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EventDetail({
  boardId,
  eventId,
  onClose,
}: {
  boardId: string;
  eventId: string;
  onClose: () => void;
}) {
  const event = useEvent(boardId, eventId);

  if (event.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle className="sr-only">Loading event</DialogTitle>
        </DialogHeader>
        <Skeleton className="h-40" />
      </div>
    );
  }
  // "Not found" only when it really is gone; a network blip or a 500
  // gets a retry instead of claiming the event was deleted.
  if (event.isError && !isNotFound(event.error)) {
    return (
      <DialogHeader>
        <DialogTitle>Couldn&apos;t load this event</DialogTitle>
        <DialogDescription>{toUserMessage(event.error)}</DialogDescription>
        <Button
          size="sm"
          className="self-start"
          onClick={() => void event.refetch()}
        >
          Try again
        </Button>
      </DialogHeader>
    );
  }
  if (event.isError || !event.data) {
    return (
      <DialogHeader>
        <DialogTitle>Event not found</DialogTitle>
        <DialogDescription>
          It may have been deleted by an admin.
        </DialogDescription>
      </DialogHeader>
    );
  }

  return (
    <EventDetailBody boardId={boardId} data={event.data} onClose={onClose} />
  );
}

function EventDetailBody({
  boardId,
  data,
  onClose,
}: {
  boardId: string;
  data: EventDto;
  onClose: () => void;
}) {
  const { can } = usePermissions();
  const updateEvent = useUpdateEvent(boardId);
  const deleteEvent = useDeleteEvent(boardId);
  const changeShowStatus = useChangeShowStatus(boardId);
  const board = useBoard(boardId).data;
  const showStatuses = board?.showStatuses ?? [];
  const currency = board?.currency;
  // An archived event keeps its tasks — showing them is the whole point of
  // looking one up in the archive.
  const tasks = useTasks(boardId, {
    eventId: data.id,
    includeArchived: data.archivedAt !== null,
  });

  const [title, setTitle] = useState(data.title);
  const [location, setLocation] = useState(data.location ?? "");
  const [address, setAddress] = useState(data.address ?? "");
  // The saved address, not the one being typed: the link opens what's stored.
  const addressUrl = mapsUrl(data.address, "web");
  const canManage = can("event.manage");

  const saveTitle = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== data.title) {
      updateEvent.mutate({ eventId: data.id, dto: { title: trimmed } });
    }
  };
  const saveLocation = () => {
    const value = location.trim() || null;
    if (value !== (data.location ?? null)) {
      updateEvent.mutate({ eventId: data.id, dto: { location: value } });
    }
  };
  const saveAddress = () => {
    const value = address.trim() || null;
    if (value !== (data.address ?? null)) {
      updateEvent.mutate({ eventId: data.id, dto: { address: value } });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <ArchivedBanner archivedAt={data.archivedAt} />
      <DialogHeader>
        <BandTag boardId={boardId} />
        {canManage ? (
          <Input
            aria-label="Event title"
            className="border-none pr-8 text-lg font-semibold shadow-none focus-visible:ring-0"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => e.key === "Enter" && saveTitle()}
          />
        ) : (
          <DialogTitle>{data.title}</DialogTitle>
        )}
        <DialogDescription className="flex flex-wrap items-center gap-2">
          {eventTypeLabel[data.type]} · {formatDateTime(data.startsAt)}
          <ShowStatusPill
            status={data.showStatus}
            startsAt={data.startsAt}
            endsAt={data.endsAt}
          />
        </DialogDescription>
      </DialogHeader>

      <div className="grid grid-cols-2 gap-4">
        <Field>
          <FieldLabel htmlFor="event-type">Type</FieldLabel>
          {canManage ? (
            <Select
              value={data.type}
              onValueChange={(v) =>
                v &&
                updateEvent.mutate({
                  eventId: data.id,
                  dto: { type: v as EventType },
                })
              }
              items={EventTypes.map((t) => ({
                value: t,
                label: eventTypeLabel[t],
              }))}
            >
              <SelectTrigger id="event-type" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {EventTypes.map((t) => (
                    <SelectItem key={t} value={t}>
                      {eventTypeLabel[t]}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          ) : (
            <EventTypeBadge type={data.type} />
          )}
        </Field>
        {data.type === "SHOW" && data.showStatusId && (
          <Field>
            <FieldLabel htmlFor="event-status">Status</FieldLabel>
            <StatusSelect
              id="event-status"
              value={data.showStatusId}
              statuses={showStatuses}
              disabled={!can("show.changeStatus") || data.archivedAt !== null}
              onChange={(showStatusId) =>
                changeShowStatus.mutate(
                  { eventId: data.id, dto: { showStatusId } },
                  {
                    onSuccess: ({ expectedIncomeCents }) => {
                      if (expectedIncomeCents > 0) {
                        toast.message(
                          cancelledShowMoneyNotice(
                            expectedIncomeCents,
                            currency,
                          ),
                        );
                      }
                    },
                  },
                )
              }
            />
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="event-location">Venue</FieldLabel>
          {canManage ? (
            <Input
              id="event-location"
              placeholder="The venue's name"
              maxLength={300}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              onBlur={saveLocation}
            />
          ) : (
            <span className="text-sm text-muted-foreground">
              {data.location || "No venue"}
            </span>
          )}
        </Field>
        <Field>
          <FieldLabel htmlFor="event-starts">Starts</FieldLabel>
          {canManage ? (
            <DateTimePicker
              id="event-starts"
              mode="datetime"
              clearable={false}
              value={toLocalInputValue(data.startsAt)}
              onChange={(value) =>
                value &&
                updateEvent.mutate({
                  eventId: data.id,
                  dto: { startsAt: fromLocalInputValue(value) },
                })
              }
            />
          ) : (
            <span className="text-sm text-muted-foreground">
              {formatDateTime(data.startsAt)}
            </span>
          )}
        </Field>
        <Field>
          <FieldLabel htmlFor="event-ends">Ends</FieldLabel>
          {canManage ? (
            <DateTimePicker
              id="event-ends"
              mode="datetime"
              placeholder="No end time"
              value={data.endsAt ? toLocalInputValue(data.endsAt) : ""}
              onChange={(value) =>
                updateEvent.mutate({
                  eventId: data.id,
                  dto: { endsAt: value ? fromLocalInputValue(value) : null },
                })
              }
            />
          ) : (
            <span className="text-sm text-muted-foreground">
              {data.endsAt ? formatDateTime(data.endsAt) : "No end time"}
            </span>
          )}
        </Field>
        <Field className="col-span-2">
          <FieldLabel htmlFor="event-address">Address</FieldLabel>
          {canManage && (
            <Input
              id="event-address"
              placeholder="Street, city"
              autoComplete="street-address"
              maxLength={500}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onBlur={saveAddress}
            />
          )}
          {/* Only the address opens a map; the venue's name stays plain. */}
          {addressUrl ? (
            <a
              href={addressUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              {canManage ? "Open in Maps" : data.address}
            </a>
          ) : (
            !canManage && (
              <span className="text-sm text-muted-foreground">No address</span>
            )
          )}
        </Field>
      </div>

      <ItemNotes
        boardId={boardId}
        kind="EVENT"
        parentId={data.id}
        canEdit={canManage}
      />

      <ItemLinks boardId={boardId} kind="EVENT" parentId={data.id} />

      <Separator />

      <LinkedTasks
        boardId={boardId}
        heading="Tasks for this event"
        tasks={tasks.data ?? []}
        isPending={tasks.isPending}
        link={{ eventId: data.id }}
      />

      <Separator />

      <TaskAttachments boardId={boardId} parent={{ eventId: data.id }} />

      {data.type === "SHOW" && (
        <>
          <Separator />
          <ShowMoney boardId={boardId} eventId={data.id} />
        </>
      )}

      {canManage && (
        <>
          <Separator />
          <ItemActions
            boardId={boardId}
            kind="EVENT"
            id={data.id}
            itemLabel={eventTypeLabel[data.type].toLowerCase()}
            archivedAt={data.archivedAt}
            liveTaskCount={data.taskCount}
            archivedTaskCount={data.archivedTaskCount ?? 0}
            linkedTaskCount={data.linkedTaskCount ?? 0}
            deletePending={deleteEvent.isPending}
            onDelete={(cascadeTasks) =>
              deleteEvent.mutate(
                { eventId: data.id, cascadeTasks },
                { onSuccess: onClose },
              )
            }
            onDone={onClose}
          />
        </>
      )}
    </div>
  );
}

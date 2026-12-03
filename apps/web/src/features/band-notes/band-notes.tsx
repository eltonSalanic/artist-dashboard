"use client";

import { useState } from "react";
import { LinkedText } from "@/components/linked-text";
import { NotebookPen, Search } from "lucide-react";
import { useBandNotes, usePermissions } from "@artist/api-client";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ItemNotes } from "@/features/notes/item-notes";

/**
 * The Notes widget: a ledger of the band's own titled notes, attached to no
 * item, last edited first. Everyone reads them; admins add, edit and delete
 * them in the expanded view (`widget.manage`). Its search covers these notes
 * only, not the notes on tasks, shows and the rest.
 */
export function BandNotesWidget({ boardId }: { boardId: string }) {
  const notes = useBandNotes(boardId);
  const { can } = usePermissions();

  if (notes.isPending) return <Skeleton className="h-full min-h-24" />;

  if (!notes.data?.length) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <NotebookPen />
          </EmptyMedia>
          <EmptyTitle>Nothing written yet</EmptyTitle>
          <EmptyDescription>
            {can("widget.manage")
              ? "Add the band's notes from the expanded view."
              : "Nothing here yet."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {notes.data.map((note) => (
        <li key={note.id} className="rounded-lg bg-muted/50 p-2">
          <p className="truncate text-sm font-medium">{note.title}</p>
          {note.body.trim() && (
            <p className="line-clamp-2 whitespace-pre-wrap text-sm text-muted-foreground">
              <LinkedText>{note.body}</LinkedText>
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function BandNotesWidgetExpanded({ boardId }: { boardId: string }) {
  const notes = useBandNotes(boardId);
  const { can } = usePermissions();
  const [query, setQuery] = useState("");
  const any = (notes.data?.length ?? 0) > 0;

  return (
    <div className="flex flex-col gap-4">
      {any && (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search notes"
            placeholder="Search notes…"
            className="pl-8"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}
      <ItemNotes
        boardId={boardId}
        kind="BAND"
        canEdit={can("widget.manage")}
        query={query}
      />
    </div>
  );
}

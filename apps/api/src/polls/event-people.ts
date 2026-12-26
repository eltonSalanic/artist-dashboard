import type { EventPersonDto } from '@artist/shared';

/** A bandmate, in the order the band lists them. */
export interface PeopleMember {
  userId: string;
  displayName: string;
}

/** What was said on the event page. */
export interface PeopleRow {
  userId: string | null;
  fillInName: string | null;
  available: boolean | null;
  statusAt: Date;
}

/** A place on one of the event's polls. */
export interface PeopleInvitee {
  userId: string | null;
  fillInName: string | null;
  /** Only Confirm answers count: a yes or no about this event's day. */
  confirm: boolean;
  available: boolean | null;
  answeredAt: Date | null;
}

/** Fill-ins are one person per name, whatever the case or spacing. */
export const fillInKey = (name: string) =>
  name.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Who can go to an event: everyone in the band, then the fill-ins (added on
 * the event page or asked on one of its polls). For each, whichever was said
 * last wins: a change on the event page (clearing included) or an answer to
 * one of its Confirm polls. Find answers ask about a span of days, not this
 * event, so they don't count; their fill-ins still show.
 *
 * People who left the band drop off, whatever was said for them.
 */
export function mergePeople(
  members: PeopleMember[],
  rows: PeopleRow[],
  invitees: PeopleInvitee[],
): EventPersonDto[] {
  type Said = { available: boolean | null; at: Date };
  const latest = (a: Said | undefined, b: Said | undefined) =>
    !a ? b : !b ? a : b.at > a.at ? b : a;

  const byUser = new Map<string, Said>();
  const byFillIn = new Map<string, { name: string; said?: Said }>();
  const sayFillIn = (name: string, said: Said | undefined) => {
    const key = fillInKey(name);
    const seen = byFillIn.get(key);
    byFillIn.set(key, {
      name: seen?.name ?? name.trim(),
      said: latest(seen?.said, said),
    });
  };

  for (const row of rows) {
    const said = { available: row.available, at: row.statusAt };
    if (row.userId)
      byUser.set(row.userId, latest(byUser.get(row.userId), said)!);
    else if (row.fillInName) sayFillIn(row.fillInName, said);
  }
  for (const i of invitees) {
    const said =
      i.confirm && i.answeredAt
        ? { available: i.available, at: i.answeredAt }
        : undefined;
    if (i.userId) {
      if (said) byUser.set(i.userId, latest(byUser.get(i.userId), said)!);
    } else if (i.fillInName) sayFillIn(i.fillInName, said);
  }

  return [
    ...members.map((m) => ({
      userId: m.userId,
      fillIn: false,
      name: m.displayName,
      available: byUser.get(m.userId)?.available ?? null,
    })),
    ...[...byFillIn.values()].map((f) => ({
      userId: null,
      fillIn: true,
      name: f.name,
      available: f.said?.available ?? null,
    })),
  ];
}

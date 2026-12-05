/**
 * What a new-event form saves after the event itself: things that need the
 * event's id. Once the event exists, a failure here must not keep the form
 * open, or a second Save would create the event twice.
 */
export type FollowUp = 'note' | 'reminder' | 'poll';

/** Runs every follow-up, never throwing, and names the ones that failed. */
export async function settleFollowUps(
  followUps: { kind: FollowUp; run: () => Promise<unknown> }[],
): Promise<FollowUp[]> {
  const results = await Promise.allSettled(followUps.map((f) => f.run()));
  return followUps.filter((_, i) => results[i]?.status === 'rejected').map((f) => f.kind);
}

const WHAT: Record<FollowUp, string> = {
  note: 'the note',
  reminder: 'your reminder',
  poll: 'the link to its poll',
};

/**
 * The alert after an event saved but part of the rest didn't: says the event
 * is there and where to finish. Null when everything saved.
 */
export function followUpFailureNotice(
  label: string,
  failed: FollowUp[],
): { title: string; message: string } | null {
  if (failed.length === 0) return null;
  const what = failed.map((f) => WHAT[f]).join(' and ');
  const them = failed.length === 1 ? 'it' : 'them';
  return {
    title: `${label[0]?.toUpperCase() ?? ''}${label.slice(1)} saved`,
    message: `${what[0]?.toUpperCase() ?? ''}${what.slice(1)} didn't save. Open the ${label} to add ${them} again.`,
  };
}

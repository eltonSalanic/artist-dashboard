import { POLL_MAX_FILL_INS } from '@artist/shared';

/** The names with the one still being typed, skipping blanks and repeats. */
export function withPending(names: string[], draft: string): string[] {
  const name = draft.trim();
  const listed = names.some((n) => n.toLowerCase() === name.toLowerCase());
  return name === '' || listed || names.length >= POLL_MAX_FILL_INS ? names : [...names, name];
}

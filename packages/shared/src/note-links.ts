/**
 * Links in a note's plain text. A note stays plain text: a link someone put on
 * a few words is stored as Markdown-style `[words](url)`, and an address typed
 * or pasted on its own (`https://…`, `www.…`, `example.com/x`) is found when
 * the note is shown, so nothing stored has to change for it to be tappable.
 *
 * Only web links open: a scheme other than http(s) stays text, so a note can't
 * carry a `javascript:` or app link that runs something when tapped.
 */

export type NoteSegment =
  | { kind: 'text'; text: string }
  | { kind: 'link'; text: string; url: string };

/** `[words](url)`: words without brackets or a line break, url without spaces. */
const MARKUP = /\[([^\[\]\n]+)\]\(([^\s()]+)\)/g;

/**
 * An address on its own: with a scheme, starting www., or a bare domain whose
 * last part is letters (example.com, band.co.uk). Not inside a word or an
 * email address, which the lookbehind keeps out.
 */
const BARE =
  /(?<![\w@.\/-])(?:https?:\/\/[^\s<>"]+|www\.[^\s<>"]+|(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,24}(?::\d{2,5})?(?:[/?#][^\s<>"]*)?)(?![\w@])/gi;

/**
 * A bare domain (no scheme, no www.) only counts when it ends in one of these,
 * so file names like setlist.pdf or node.js stay text.
 */
const BARE_TLDS = new Set(
  (
    'com net org edu gov io co ai app dev me fm tv ly gg to sh so xyz info biz ' +
    'live music band site online store shop page link art studio audio ' +
    'uk ca au nz ie us de fr es it nl be ch at se no dk fi pt pl jp br mx in eu'
  ).split(' '),
);

/** Trailing marks that end a sentence rather than the address. */
const TRAILING = /[.,;:!?'"…)\]}*]/;

/**
 * The address a link opens: a missing scheme becomes https, and anything that
 * isn't an http(s) URL without a username or password is refused with null.
 */
export function noteLinkUrl(raw: string): string | null {
  const value = raw.trim();
  if (value === '' || /\s/.test(value)) return null;
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (!url.hostname.includes('.') && url.hostname !== 'localhost') return null;
    return url.href;
  } catch {
    return null;
  }
}

/** Drop sentence marks off the end, but keep a ")" that closes one in the address, as on Wikipedia. */
function trimTrailing(match: string): string {
  let out = match;
  while (out.length > 0 && TRAILING.test(out.slice(-1))) {
    const last = out.slice(-1);
    if (last === ')') {
      const open = (out.match(/\(/g) ?? []).length;
      const close = (out.match(/\)/g) ?? []).length;
      if (open >= close) break;
    }
    out = out.slice(0, -1);
  }
  return out;
}

/**
 * The addresses written on their own in some text (no `[words](url)` markup),
 * each with where it sits and the address it opens.
 */
export function findNoteLinks(text: string): { start: number; end: number; text: string; url: string }[] {
  const out: { start: number; end: number; text: string; url: string }[] = [];
  for (const m of text.matchAll(BARE)) {
    const found = trimTrailing(m[0]);
    const url = found.includes('.') ? noteLinkUrl(found) : null;
    if (!url) continue;
    if (!/^(https?:\/\/|www\.)/i.test(found)) {
      const tld = new URL(url).hostname.split('.').pop() ?? '';
      if (!BARE_TLDS.has(tld)) continue;
    }
    out.push({ start: m.index, end: m.index + found.length, text: found, url });
  }
  return out;
}

function bareLinks(text: string): NoteSegment[] {
  const out: NoteSegment[] = [];
  let at = 0;
  for (const link of findNoteLinks(text)) {
    if (link.start > at) out.push({ kind: 'text', text: text.slice(at, link.start) });
    out.push({ kind: 'link', text: link.text, url: link.url });
    at = link.end;
  }
  if (at < text.length) out.push({ kind: 'text', text: text.slice(at) });
  return out;
}

/**
 * A note's text cut into plain runs and links, in order. Joining every
 * segment's `text` gives what the note reads as, with `[words](url)` shown as
 * its words.
 */
export function parseNoteText(text: string): NoteSegment[] {
  const out: NoteSegment[] = [];
  let at = 0;
  for (const m of text.matchAll(MARKUP)) {
    const url = noteLinkUrl(m[2]);
    if (!url) continue;
    if (m.index > at) out.push(...bareLinks(text.slice(at, m.index)));
    out.push({ kind: 'link', text: m[1], url });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(...bareLinks(text.slice(at)));
  // Adjacent text runs merge, so a renderer gets the fewest spans.
  return out.reduce<NoteSegment[]>((acc, seg) => {
    const last = acc[acc.length - 1];
    if (seg.kind === 'text' && last?.kind === 'text') last.text += seg.text;
    else acc.push({ ...seg });
    return acc;
  }, []);
}

/** The markup for a link on some words. Brackets in the words would end it early, so they go. */
export function noteLinkMarkup(words: string, url: string): string {
  const label = words.replace(/[\[\]]/g, '').replace(/\s*\n\s*/g, ' ');
  return `[${label}](${url})`;
}

/**
 * The `[words](url)` link that covers a selection in the editor, if any, so
 * the link button can edit or remove it. `start`/`end` are the selection.
 */
export function noteLinkAt(
  text: string,
  start: number,
  end: number,
): { start: number; end: number; words: string; url: string } | null {
  for (const m of text.matchAll(MARKUP)) {
    const from = m.index;
    const to = from + m[0].length;
    if (start >= from && end <= to && (start < to || start === end)) {
      if (start === to && end === to) continue;
      return { start: from, end: to, words: m[1], url: m[2] };
    }
  }
  return null;
}

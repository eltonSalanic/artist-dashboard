import { resolve } from 'node:path';
import { renderAsync } from '@resvg/resvg-js';
import { formatMinute, formatPollDay } from '@artist/shared';
import { esc } from '../notifications/mail/escape.js';
import { fillInColors } from './fill-in-colors.js';
import type { FillInPlace } from './polls.service.js';

/**
 * The picture Messages shows over a fill-in's link: the band, what it's
 * asking, and the day set large, in the band's own colour. 1200 × 630 is the
 * size link previews are cut for.
 */
export const PREVIEW_WIDTH = 1200;
export const PREVIEW_HEIGHT = 630;

/** Read from the API's folder, where every start command runs. */
export const FONT_DIR = resolve('assets/fonts');
export const FONT_FILES = [
  'Figtree_500Medium.ttf',
  'Figtree_700Bold.ttf',
  'Figtree_900Black.ttf',
] as const;

const EVENT_WORDS = {
  REHEARSAL: 'a rehearsal',
  MEETING: 'a meeting',
  SHOW: 'a show',
} as const;

/** The big words: "Thu, Dec 10", or "Dec 10 – Dec 20". */
export function previewDays(days: string[]): string {
  const first = days[0];
  const last = days[days.length - 1];
  return first === last
    ? formatPollDay(first, { weekday: true })
    : `${formatPollDay(first)} – ${formatPollDay(last)}`;
}

export function previewSvg({ poll, board }: FillInPlace): string {
  const { band, onBand } = fillInColors(board.theme, 'light');
  const confirm = poll.kind === 'CONFIRM';
  const days = previewDays(poll.days);
  const time =
    poll.startMinute === null
      ? null
      : poll.endMinute === null
        ? formatMinute(poll.startMinute)
        : `${formatMinute(poll.startMinute)} – ${formatMinute(poll.endMinute)}`;
  const under = [time, `for ${EVENT_WORDS[poll.eventType]}`]
    .filter(Boolean)
    .join(' · ');
  const name = bandName(board.name);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PREVIEW_WIDTH}" height="${PREVIEW_HEIGHT}" viewBox="0 0 ${PREVIEW_WIDTH} ${PREVIEW_HEIGHT}">
  <rect width="100%" height="100%" fill="${band}"/>
  <g fill="${onBand}" font-family="Figtree">
    ${name ? `<text x="72" y="122" font-size="${fit(name, 52, 1056)}" font-weight="700" letter-spacing="-1">${esc(name)}</text>` : ''}
    <text x="72" y="272" font-size="60" font-weight="700" letter-spacing="-1.5">${confirm ? 'Are you free?' : 'When are you free?'}</text>
    <text x="68" y="404" font-size="${fit(days, 136, 1064)}" font-weight="900" letter-spacing="-5">${esc(days)}</text>
    <text x="72" y="474" font-size="42" font-weight="500" letter-spacing="-0.5">${esc(under)}</text>
  </g>
  <g transform="translate(72 520)">
    <rect width="270" height="66" rx="33" fill="${onBand}"/>
    <text x="135" y="44" text-anchor="middle" font-family="Figtree" font-size="30" font-weight="700" fill="${band}">Tap to answer</text>
  </g>
  <text x="1128" y="566" text-anchor="end" font-family="Figtree" font-size="32" font-weight="900" letter-spacing="-1" fill="${onBand}">Band Wall</text>
</svg>`;
}

/**
 * The name as the picture can draw it. Figtree covers Latin letters only, and
 * a missing letter would come out as a box, so a name in another script is
 * left to the link's title, which the phone draws itself.
 */
function bandName(raw: string): string | null {
  const name = raw.trim();
  if (!/^[\u0020-\u017f\u2010-\u2026]+$/.test(name)) return null;
  return name.length > 44 ? `${name.slice(0, 43).trimEnd()}…` : name;
}

/** Shrinks text that would run past `width`, by Figtree's average letter. */
function fit(text: string, size: number, width: number): number {
  return Math.floor(Math.min(size, width / (text.length * 0.56)));
}

/** Drawing one takes tens of milliseconds, and each send asks a few times. */
const CACHE_MAX = 100;
const cache = new Map<string, Promise<Buffer>>();

export function previewPng(place: FillInPlace): Promise<Buffer> {
  const svg = previewSvg(place);
  const cached = cache.get(svg);
  if (cached) return cached;
  const png = renderAsync(svg, {
    font: {
      fontFiles: FONT_FILES.map((file) => resolve(FONT_DIR, file)),
      loadSystemFonts: false,
      defaultFontFamily: 'Figtree',
    },
  }).then((image) => image.asPng());
  png.catch(() => cache.delete(svg));
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(svg, png);
  return png;
}

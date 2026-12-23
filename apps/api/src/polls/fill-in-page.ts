import {
  DAY_MINUTES,
  POLL_SLOT_MINUTES,
  fillInQuestion,
  formatMinute,
  formatPollDay,
  daySpan,
  mapsUrl,
  pollTitle,
  pollWeekday,
  type EventType,
} from '@artist/shared';
import { esc } from '../notifications/mail/escape.js';
import { fillInColors, type FillInColors } from './fill-in-colors.js';
import { FILL_IN_SCRIPT } from './fill-in-script.js';
import {
  PREVIEW_HEIGHT,
  PREVIEW_WIDTH,
  previewDays,
} from './fill-in-preview.js';
import type { FillInPlace } from './polls.service.js';

/**
 * The page a fill-in's link opens: the poll's details and their own answer,
 * nothing about who else was asked or what they said. It is one HTML document
 * with its styles and script inside, because the web app has no host yet and
 * a link preview needs its tags in the first response.
 */

const TYPE_LABEL: Record<EventType, string> = {
  SHOW: 'Show',
  REHEARSAL: 'Rehearsal',
  MEETING: 'Meeting',
};

export interface PageContext {
  /** Allows this page's own style and script tags past its security policy. */
  nonce: string;
  /** The link itself, absolute: previews need a full address for the picture. */
  url: string;
}

export function renderFillInPage(place: FillInPlace, ctx: PageContext): string {
  const { poll, board } = place;
  const open = poll.closedAt === null;
  const answered = place.answeredAt !== null;
  const question = fillInQuestion(poll);
  const about = `${board.name} is planning a ${TYPE_LABEL[poll.eventType].toLowerCase()}. Answer here, no app needed.`;

  const head = `
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Band Wall">
  <meta property="og:title" content="${esc(`${board.name}: ${question}`)}">
  <meta property="og:description" content="${esc(about)}">
  <meta property="og:url" content="${esc(ctx.url)}">
  <meta property="og:image" content="${esc(`${ctx.url}/preview.png`)}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="${PREVIEW_WIDTH}">
  <meta property="og:image:height" content="${PREVIEW_HEIGHT}">
  <meta name="twitter:card" content="summary_large_image">`;

  const body = `
  <header class="band">
    <p class="label">${esc(board.name)}</p>
    <h1>${esc(pollTitle(poll))}</h1>
  </header>
  <dl class="facts">${facts(place)}</dl>
  ${poll.description ? `<p class="about">${esc(poll.description)}</p>` : ''}
  ${open ? form(place) : closed(place)}
  <p id="status" class="status${answered && open ? ' saved' : ''}" role="status">${
    answered && open ? esc(savedLine(board.name)) : ''
  }</p>`;

  return document({
    title: `${question} · ${board.name}`,
    head,
    body: `${body}
  <script nonce="${ctx.nonce}" type="application/json" id="data">${json({
    kind: poll.kind,
    findTime: poll.findTime,
    answered,
    days: place.days ?? [],
    labels: Object.fromEntries(
      poll.days.map((day) => [day, formatPollDay(day, { weekday: true })]),
    ),
    times: times(),
    savedLine: savedLine(board.name),
  })}</script>
  ${open ? `<script nonce="${ctx.nonce}">${FILL_IN_SCRIPT}</script>` : ''}`,
    nonce: ctx.nonce,
    theme: board.theme,
  });
}

/** A link that opens nothing: mistyped, or the poll or their place is gone. */
export function renderMissingPage(nonce: string): string {
  return document({
    title: 'Link not found · Band Wall',
    head: '',
    body: `
  <header class="band"><p class="label">Band Wall</p><h1>This link doesn’t work any more</h1></header>
  <p class="about">The band may have deleted the poll or taken you off it. Ask whoever sent it for a new link.</p>`,
    nonce,
    theme: null,
  });
}

function savedLine(band: string): string {
  return `Saved. ${band} can see your answer, and you can change it here until they close the poll.`;
}

function facts({ poll }: FillInPlace): string {
  const tile = (label: string, value: string, sub = '') =>
    `<div><dt>${label}</dt><dd>${value}${sub ? `<small>${sub}</small>` : ''}</dd></div>`;
  const tiles = [
    tile(poll.days.length === 1 ? 'Day' : 'Days', esc(previewDays(poll.days))),
  ];
  if (poll.kind === 'CONFIRM') {
    tiles.push(
      tile(
        'Time',
        poll.startMinute === null ? 'Any time' : formatMinute(poll.startMinute),
        poll.endMinute === null ? '' : `until ${formatMinute(poll.endMinute)}`,
      ),
    );
  } else {
    tiles.push(tile('For a', TYPE_LABEL[poll.eventType]));
  }
  if (poll.location || poll.address) {
    const maps = mapsUrl(poll.address, 'web');
    const address =
      maps && poll.address
        ? `<a href="${esc(maps)}" rel="noreferrer">${esc(poll.address)}</a>`
        : '';
    tiles.push(
      poll.location
        ? tile('Location', esc(poll.location), address)
        : tile('Location', address),
    );
  }
  return tiles.join('');
}

function form(place: FillInPlace): string {
  const hello = `<h2>Hi ${esc(place.name)}. ${esc(fillInQuestion(place.poll))}</h2>`;
  const noscript =
    '<noscript><p class="about">Turn on JavaScript to answer.</p></noscript>';
  if (place.poll.kind === 'CONFIRM') {
    const current = place.answeredAt ? place.available : null;
    const choice = (value: boolean, label: string) =>
      `<button type="button" class="choice" data-available="${value}" aria-pressed="${current === value}">${label}</button>`;
    return `<section class="card">${hello}${noscript}
    <div class="choices">${choice(true, 'Yes')}${choice(false, 'No')}</div></section>`;
  }
  return `<section class="card">${hello}${noscript}
    <p class="hint">Tap the days you’re free. Days you leave alone count as not available.</p>
    ${calendar(place.poll.days)}
    <div id="slots"></div>
    <button type="button" id="save" class="save">Save</button></section>`;
}

function closed({ poll, answeredAt, available, days }: FillInPlace): string {
  const yours = !answeredAt
    ? 'You didn’t answer this one.'
    : poll.kind === 'CONFIRM'
      ? `You answered ${available ? 'yes' : 'no'}.`
      : days && days.length > 0
        ? `You were free on ${days.map((d) => formatPollDay(d.day)).join(', ')}.`
        : 'You weren’t free on any of these days.';
  return `<section class="card"><h2>This poll is closed</h2><p class="hint">${esc(yours)} Ask the band if something has changed.</p></section>`;
}

/** Whole weeks, with the days the poll doesn't ask about greyed out. */
function calendar(days: string[]): string {
  const asked = new Set(days);
  const span = daySpan(days[0], days[days.length - 1]);
  const blanks = '<span></span>'.repeat(pollWeekday(days[0]));
  const cells = span.map((day) => {
    const number = String(Number(day.slice(8)));
    if (!asked.has(day)) return `<span class="off">${number}</span>`;
    const label = formatPollDay(day, { weekday: true });
    return `<button type="button" class="day" data-day="${day}" aria-pressed="false" aria-label="${label}">${number}</button>`;
  });
  const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
    .map(
      (letter) => `<span class="weekday" aria-hidden="true">${letter}</span>`,
    )
    .join('');
  return `<div class="calendar">${letters}${blanks}${cells.join('')}</div>`;
}

/** Every half hour with its name, so the script never formats a time. */
function times(): [number, string][] {
  const out: [number, string][] = [];
  for (let m = 0; m <= DAY_MINUTES; m += POLL_SLOT_MINUTES) {
    out.push([m, formatMinute(m)]);
  }
  return out;
}

/** JSON that can't close the script tag it sits in. */
function json(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function variables(c: FillInColors): string {
  return `--band:${c.band};--on-band:${c.onBand};--background:${c.background};--foreground:${c.foreground};--card:${c.card};--muted:${c.muted};--soft:${c.mutedForeground};--primary:${c.primary};--on-primary:${c.primaryForeground};--destructive:${c.destructive}`;
}

function document(page: {
  title: string;
  head: string;
  body: string;
  nonce: string;
  theme: unknown;
}): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <title>${esc(page.title)}</title>${page.head}
  <style nonce="${page.nonce}">
@font-face{font-family:Figtree;font-weight:500;font-display:swap;src:url(/a/assets/Figtree_500Medium.ttf)}
@font-face{font-family:Figtree;font-weight:700;font-display:swap;src:url(/a/assets/Figtree_700Bold.ttf)}
@font-face{font-family:Figtree;font-weight:900;font-display:swap;src:url(/a/assets/Figtree_900Black.ttf)}
:root{color-scheme:light dark;${variables(fillInColors(page.theme, 'light'))}}
@media (prefers-color-scheme:dark){:root{${variables(fillInColors(page.theme, 'dark'))}}}
*{box-sizing:border-box;margin:0}
body{background:var(--background);color:var(--foreground);font:500 16px/1.4 Figtree,system-ui,sans-serif;-webkit-text-size-adjust:100%;overflow-wrap:anywhere}
main{max-width:480px;margin:0 auto;padding:16px 16px calc(32px + env(safe-area-inset-bottom));display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.band{background:var(--band);color:var(--on-band);border-radius:14px;padding:18px 16px 20px}
.label,dt{font-size:14px;font-weight:700}
h1{font-size:32px;line-height:1.1;font-weight:900;letter-spacing:-.03em;margin-top:28px;text-wrap:balance}
h2{font-size:21px;line-height:1.25;font-weight:700;letter-spacing:-.02em;text-wrap:balance}
.facts{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:0}
.facts div{background:var(--card);border-radius:14px;padding:14px}
.facts div:nth-child(3){grid-column:1/-1}
dt,small,.hint{color:var(--soft)}
dd{font-size:20px;line-height:1.2;font-weight:700;letter-spacing:-.02em;margin-top:6px}
small{display:block;font-size:15px;font-weight:500;letter-spacing:0;margin-top:4px}
a{color:inherit}
.about{padding:4px 2px;white-space:pre-line}
.card{background:var(--card);border-radius:14px;padding:18px 16px;display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.hint{font-size:15px}
button,select{font:inherit;color:inherit;border:0;border-radius:12px;background:var(--muted);min-height:44px;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
button{cursor:pointer}
button:focus-visible,select:focus-visible{outline:3px solid var(--band);outline-offset:2px}
button:disabled{opacity:.5}
.choices{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.choice,.save{font-size:18px;font-weight:700;min-height:56px;border-radius:99px}
[aria-pressed=true],.save{background:var(--primary);color:var(--on-primary)}
.choice[aria-pressed=true]::before{content:"✓ "}
.calendar{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;text-align:center}
.weekday{font-size:13px;font-weight:700;color:var(--soft)}
.day{aspect-ratio:1;min-height:0;padding:0;font-weight:700}
.off{display:grid;place-items:center;color:var(--soft);opacity:.45}
#slots{display:grid;gap:18px}
#slots:empty{display:none}
.slots{border:0;padding:0;min-width:0;display:grid;gap:8px}
.slots legend{font-weight:700;padding:0 0 8px}
.slot{display:grid;grid-template-columns:1fr auto 1fr 44px;gap:8px;align-items:center}
.slot select{width:100%;padding:0 10px;min-width:0}
.slot button{padding:0;background:none;font-size:22px;color:var(--soft)}
.more{display:flex;flex-wrap:wrap;gap:8px}
.more button{padding:0 14px;font-size:15px;font-weight:700}
.bad select{outline:2px solid var(--destructive)}
.status{padding:0 2px;min-height:1.4em;font-weight:700}
.status.error{color:var(--destructive)}
footer{color:var(--soft);font-size:14px;padding:12px 2px 0}
  </style>
</head>
<body>
<main>${page.body}
  <footer>Sent with Band Wall, the app bands use to plan shows and rehearsals.</footer>
</main>
</body>
</html>`;
}

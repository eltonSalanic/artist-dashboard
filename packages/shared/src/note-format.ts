import { findNoteLinks, noteLinkUrl } from './note-links';

/**
 * Formatting in a note's text. A note is stored as a small, readable subset of
 * Markdown, so a note written before formatting existed is already valid and
 * nothing in the database had to change:
 *
 * - `**bold**` and `*italic*` (`_italic_` is read too),
 * - a line starting `- ` (or `* `, `• `) is a bullet, `1. ` a numbered item,
 *   two spaces of indent per level,
 * - `[words](url)` is a link on some words; bare addresses are found as before,
 * - `\` before one of these marks keeps it as a plain character.
 *
 * Every other line is a paragraph of its own; an empty line is a blank line.
 * The phone's editor (TenTap) works in TipTap's JSON, so `noteToDoc` and
 * `docToNote` translate between the two, and `parseNote` gives the blocks a
 * screen draws.
 */

export interface NoteInline {
  text: string;
  bold: boolean;
  italic: boolean;
  /** Set on a link: the address it opens, already checked by `noteLinkUrl`. */
  url?: string;
}

export type NoteBlock =
  | { kind: 'paragraph'; inlines: NoteInline[] }
  | {
      kind: 'item';
      list: 'bullet' | 'ordered';
      /** 0 for a top-level item, 1 for one under it, and so on. */
      depth: number;
      /** The item's number in an ordered list; 0 for a bullet. */
      number: number;
      inlines: NoteInline[];
    };

/** Characters a `\` keeps literal. Anything else after a `\` is two characters. */
const ESCAPABLE = new Set('\\*_[]()-.+#`'.split(''));

const BULLET_LINE = /^( *)[-*•] (.*)$/;
const ORDERED_LINE = /^( *)(\d{1,9})[.)] (.*)$/;
const MARKUP = /\[((?:\\.|[^\[\]\n\\])+)\]\(([^\s()]+)\)/g;

// ---------------------------------------------------------------------------
// Reading

type Atom =
  | { kind: 'char'; ch: string; literal: boolean }
  | { kind: 'link'; label: Atom[]; url: string };

/** Plain characters with escapes resolved; an escaped mark can't open or close anything. */
function charAtoms(text: string): Atom[] {
  const out: Atom[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\' && i + 1 < text.length && ESCAPABLE.has(text[i + 1])) {
      out.push({ kind: 'char', ch: text[i + 1], literal: true });
      i++;
    } else {
      out.push({ kind: 'char', ch, literal: false });
    }
  }
  return out;
}

/** A line cut into characters and links: `[words](url)` first, then bare addresses between. */
function atoms(line: string): Atom[] {
  const out: Atom[] = [];
  const plain = (text: string) => {
    let at = 0;
    for (const link of findNoteLinks(text)) {
      out.push(...charAtoms(text.slice(at, link.start)));
      out.push({
        kind: 'link',
        label: [...link.text].map((ch) => ({ kind: 'char', ch, literal: true })),
        url: link.url,
      });
      at = link.end;
    }
    out.push(...charAtoms(text.slice(at)));
  };
  let at = 0;
  for (const m of line.matchAll(MARKUP)) {
    const url = noteLinkUrl(m[2]);
    if (!url) continue;
    plain(line.slice(at, m.index));
    out.push({ kind: 'link', label: charAtoms(m[1]), url });
    at = m.index + m[0].length;
  }
  plain(line.slice(at));
  return out;
}

const isSpace = (a: Atom | undefined) => a === undefined || (a.kind === 'char' && /\s/.test(a.ch));
const isWordChar = (a: Atom | undefined) =>
  a !== undefined && (a.kind === 'link' || /[\p{L}\p{N}]/u.test(a.ch));

/** The length of the run of unescaped `mark` characters starting at `i`. */
function runAt(list: Atom[], i: number, mark: string): number {
  let n = 0;
  while (true) {
    const a = list[i + n];
    if (a?.kind !== 'char' || a.literal || a.ch !== mark) return n;
    n++;
  }
}

/** Whether a run of `mark` of at least `size` that can close sits after `from`. */
function closerAfter(list: Atom[], from: number, mark: string, size: number): boolean {
  for (let j = from; j < list.length; j++) {
    const run = runAt(list, j, mark);
    if (run === 0) continue;
    if (run >= size && !isSpace(list[j - 1]) && (mark !== '_' || !isWordChar(list[j + run]))) {
      return true;
    }
    j += run - 1;
  }
  return false;
}

/**
 * Bold and italic over a line's atoms. A mark opens only when it is followed
 * by a non-space and a matching mark closes it later on the line, so a lone
 * `*` (5 * 3) or `snake_case` stays as typed.
 */
function inlines(list: Atom[], inLink?: string): NoteInline[] {
  const out: NoteInline[] = [];
  let bold = false;
  let italic = false;
  const push = (text: string, url = inLink, b = bold, it = italic) => {
    const last = out[out.length - 1];
    if (last && last.bold === b && last.italic === it && last.url === url) last.text += text;
    else out.push({ text, bold: b, italic: it, ...(url !== undefined && { url }) });
  };

  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a.kind === 'link') {
      for (const part of inlines(a.label, a.url)) {
        push(part.text, a.url, bold || part.bold, italic || part.italic);
      }
      continue;
    }
    if (a.literal || (a.ch !== '*' && a.ch !== '_')) {
      push(a.ch);
      continue;
    }
    const mark = a.ch;
    const run = runAt(list, i, mark);
    const before = list[i - 1];
    const after = list[i + run];
    const underscoreOk = (closing: boolean) =>
      mark !== '_' || !isWordChar(closing ? after : before);
    const canClose = !isSpace(before) && underscoreOk(true);
    const canOpen = !isSpace(after) && underscoreOk(false);

    let left = run;
    while (left > 0) {
      if (left >= 2 && bold && canClose) {
        bold = false;
        left -= 2;
      } else if (italic && canClose) {
        italic = false;
        left -= 1;
      } else if (left >= 2 && !bold && canOpen && closerAfter(list, i + run, mark, 2)) {
        bold = true;
        left -= 2;
      } else if (!italic && canOpen && closerAfter(list, i + run, mark, 1)) {
        italic = true;
        left -= 1;
      } else {
        push(mark);
        left -= 1;
      }
    }
    i = i + run - 1;
  }
  return out.filter((part) => part.text !== '');
}

/** The inline runs of one line or label of note text. */
export function parseNoteInlines(line: string): NoteInline[] {
  return inlines(atoms(line));
}

/** A note's text as paragraphs and list items, ready to draw. */
export function parseNote(body: string): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  const levels: { list: 'bullet' | 'ordered'; count: number }[] = [];
  let lastDepth = -1;
  for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
    const bullet = BULLET_LINE.exec(line);
    const ordered = bullet ? null : ORDERED_LINE.exec(line);
    const item = bullet ?? ordered;
    if (!item) {
      blocks.push({ kind: 'paragraph', inlines: parseNoteInlines(line) });
      levels.length = 0;
      lastDepth = -1;
      continue;
    }
    // An item can only go one level deeper than the one above it.
    const depth = Math.min(Math.floor(item[1].length / 2), lastDepth + 1);
    const list = bullet ? 'bullet' : 'ordered';
    // The open lists by depth: an item continues the one at its depth when it
    // is the same kind, and closes any deeper ones.
    levels.length = depth + 1;
    const open = levels[depth];
    const number = ordered
      ? open?.list === 'ordered'
        ? open.count + 1
        : Number(ordered[2])
      : 0;
    levels[depth] = { list, count: number };
    blocks.push({
      kind: 'item',
      list,
      depth,
      number,
      inlines: parseNoteInlines(bullet ? bullet[2] : ordered![3]),
    });
    lastDepth = depth;
  }
  // Blank lines at the end are only the editor's trailing paragraph.
  while (blocks.length > 0) {
    const last = blocks[blocks.length - 1];
    if (last.kind === 'paragraph' && last.inlines.every((p) => p.text.trim() === '')) blocks.pop();
    else break;
  }
  return blocks;
}

/** One line's runs as plain text. */
const plainText = (parts: NoteInline[]) => parts.map((p) => p.text).join('');

/**
 * What a note reads as, without any marks: bold and italic as plain words,
 * links as their words, list items with a • or their number. For previews,
 * widgets and search.
 */
export function noteReadableText(body: string): string {
  return parseNote(body)
    .map((b) =>
      b.kind === 'paragraph'
        ? plainText(b.inlines)
        : `${'  '.repeat(b.depth)}${b.list === 'bullet' ? '•' : `${b.number}.`} ${plainText(b.inlines)}`,
    )
    .join('\n');
}

// ---------------------------------------------------------------------------
// TipTap JSON, for the phone's editor

/** The part of TipTap's JSON this file reads and writes. */
export interface NoteDocNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: NoteDocNode[];
}

function textNodes(parts: NoteInline[]): NoteDocNode[] {
  return parts.map((p) => {
    const marks: NonNullable<NoteDocNode['marks']> = [];
    if (p.bold) marks.push({ type: 'bold' });
    if (p.italic) marks.push({ type: 'italic' });
    if (p.url) marks.push({ type: 'link', attrs: { href: p.url } });
    return { type: 'text', text: p.text, ...(marks.length > 0 && { marks }) };
  });
}

const paragraph = (parts: NoteInline[]): NoteDocNode =>
  parts.length > 0 ? { type: 'paragraph', content: textNodes(parts) } : { type: 'paragraph' };

/** A note's text as the TipTap document its editor opens with. */
export function noteToDoc(body: string): NoteDocNode {
  const content: NoteDocNode[] = [];
  // The open lists, outermost first; each holds the list node and its last item.
  let stack: { list: NoteDocNode; item: NoteDocNode }[] = [];
  for (const block of parseNote(body)) {
    if (block.kind === 'paragraph') {
      stack = [];
      content.push(paragraph(block.inlines));
      continue;
    }
    const type = block.list === 'bullet' ? 'bulletList' : 'orderedList';
    stack.length = Math.min(stack.length, block.depth + 1);
    const item: NoteDocNode = { type: 'listItem', content: [paragraph(block.inlines)] };
    const open = stack[block.depth];
    if (open && open.list.type === type) {
      open.list.content!.push(item);
      open.item = item;
      continue;
    }
    const list: NoteDocNode = {
      type,
      ...(type === 'orderedList' && block.number !== 1 && { attrs: { start: block.number } }),
      content: [item],
    };
    stack.length = block.depth;
    const parent = stack[block.depth - 1];
    if (parent) parent.item.content!.push(list);
    else content.push(list);
    stack.push({ list, item });
  }
  return { type: 'doc', content: content.length > 0 ? content : [{ type: 'paragraph' }] };
}

/** Escapes what would otherwise read as a mark. */
const escapeText = (text: string) => text.replace(/[\\*_[\]`]/g, (ch) => `\\${ch}`);

/** A link's address as it goes in `[words](url)`: no spaces or brackets. */
const escapeUrl = (url: string) =>
  url.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');

interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
  href?: string;
}

function runsOf(nodes: NoteDocNode[] | undefined, breakAs: string): Run[] {
  const out: Run[] = [];
  for (const node of nodes ?? []) {
    if (node.type === 'hardBreak') {
      out.push({ text: breakAs, bold: false, italic: false });
      continue;
    }
    if (node.type !== 'text' || !node.text) {
      out.push(...runsOf(node.content, breakAs));
      continue;
    }
    const marks = node.marks ?? [];
    const link = marks.find((m) => m.type === 'link');
    const href = typeof link?.attrs?.href === 'string' ? link.attrs.href : undefined;
    out.push({
      text: node.text,
      bold: marks.some((m) => m.type === 'bold'),
      italic: marks.some((m) => m.type === 'italic'),
      ...(href && noteLinkUrl(href) && { href: noteLinkUrl(href)! }),
    });
  }
  return out;
}

/**
 * Runs as Markdown. Marks open and close only where they change, and spaces
 * at a mark's edge go outside it (`**a** b`, not `**a **b`), so it reads back
 * the same.
 */
function emphasis(runs: Run[]): string {
  let out = '';
  let bold = false;
  let italic = false;
  let pendingSpace = '';
  const close = () => {
    if (italic) out += '*';
    if (bold) out += '**';
    bold = false;
    italic = false;
  };
  for (const run of runs) {
    const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(run.text)!;
    if (core === '') {
      pendingSpace += run.text;
      continue;
    }
    if (bold !== run.bold || italic !== run.italic) {
      // Italic always sits inside bold, so changing either reopens both.
      close();
      out += pendingSpace + lead;
      if (run.bold) out += '**';
      if (run.italic) out += '*';
      bold = run.bold;
      italic = run.italic;
    } else {
      out += pendingSpace + lead;
    }
    out += escapeText(core);
    pendingSpace = trail;
  }
  close();
  return out + pendingSpace;
}

function lineOf(nodes: NoteDocNode[] | undefined, breakAs: string): string {
  const runs = runsOf(nodes, breakAs);
  let out = '';
  let i = 0;
  while (i < runs.length) {
    const href = runs[i].href;
    let j = i;
    while (j < runs.length && runs[j].href === href) j++;
    const group = runs.slice(i, j);
    if (!href) {
      out += emphasis(group);
    } else {
      const words = group.map((r) => r.text).join('');
      const plain = group.every((r) => !r.bold && !r.italic);
      const found = findNoteLinks(words);
      // An address that is its own link is written bare, as it was typed.
      if (plain && found.length === 1 && found[0].start === 0 && found[0].end === words.length && found[0].url === href) {
        out += words;
      } else {
        out += `[${emphasis(group.map((r) => ({ ...r, text: r.text.replace(/\n/g, ' ') })))}](${escapeUrl(href)})`;
      }
    }
    i = j;
  }
  return out;
}

/** A paragraph's line, escaped where it would read as a list item. */
function paragraphLine(nodes: NoteDocNode[] | undefined): string {
  const line = lineOf(nodes, '\n');
  return line
    .split('\n')
    .map((l) => l.replace(/^( *)([-+•]) /, '$1\\$2 ').replace(/^( *)(\d{1,9})([.)]) /, '$1$2\\$3 '))
    .join('\n');
}

function listLines(list: NoteDocNode, depth: number, lines: string[]) {
  const ordered = list.type === 'orderedList';
  const start = typeof list.attrs?.start === 'number' ? list.attrs.start : 1;
  (list.content ?? []).forEach((item, index) => {
    const marker = ordered ? `${start + index}.` : '-';
    const text: string[] = [];
    const nested: NoteDocNode[] = [];
    for (const child of item.content ?? []) {
      if (child.type === 'bulletList' || child.type === 'orderedList') nested.push(child);
      else text.push(lineOf(child.content, ' '));
    }
    lines.push(`${'  '.repeat(depth)}${marker} ${text.join(' ').trim()}`);
    for (const child of nested) listLines(child, depth + 1, lines);
  });
}

/** The editor's TipTap document as note text. */
export function docToNote(doc: NoteDocNode): string {
  const lines: string[] = [];
  for (const block of doc.content ?? []) {
    if (block.type === 'bulletList' || block.type === 'orderedList') listLines(block, 0, lines);
    else lines.push(paragraphLine(block.content));
  }
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
  return lines.join('\n');
}

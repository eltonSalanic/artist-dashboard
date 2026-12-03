import {
  noteLinkAt,
  noteLinkMarkup,
  noteLinkUrl,
  parseNoteText,
} from './note-links';
import { noteReadableText } from './note-format';

const links = (text: string) =>
  parseNoteText(text)
    .filter((s) => s.kind === 'link')
    .map((s) => (s.kind === 'link' ? [s.text, s.url] : null));

describe('parseNoteText', () => {
  it('leaves text without links as one run', () => {
    expect(parseNoteText('Load in at 5, sound check at 6.')).toEqual([
      { kind: 'text', text: 'Load in at 5, sound check at 6.' },
    ]);
  });

  it('finds addresses with a scheme, www. or a bare domain', () => {
    expect(links('Rider: https://drive.google.com/file/d/abc?usp=sharing')).toEqual([
      ['https://drive.google.com/file/d/abc?usp=sharing', 'https://drive.google.com/file/d/abc?usp=sharing'],
    ]);
    expect(links('see www.barnine.com for parking')).toEqual([
      ['www.barnine.com', 'https://www.barnine.com/'],
    ]);
    expect(links('tickets at dice.fm/event/xyz')).toEqual([
      ['dice.fm/event/xyz', 'https://dice.fm/event/xyz'],
    ]);
  });

  it('keeps sentence marks out of the address', () => {
    expect(links('Check example.com.')).toEqual([['example.com', 'https://example.com/']]);
    expect(links('(see https://example.com/a)')).toEqual([
      ['https://example.com/a', 'https://example.com/a'],
    ]);
    expect(links('https://en.wikipedia.org/wiki/Foo_(band), ok')).toEqual([
      ['https://en.wikipedia.org/wiki/Foo_(band)', 'https://en.wikipedia.org/wiki/Foo_(band)'],
    ]);
  });

  it('skips file names, emails, versions and unsafe schemes', () => {
    expect(links('setlist.pdf and node.js')).toEqual([]);
    expect(links('mail joe@gmail.com')).toEqual([]);
    expect(links('version 1.2.3')).toEqual([]);
    expect(links('[click](javascript:alert(1))')).toEqual([]);
    expect(links('https://user:pw@example.com')).toEqual([]);
  });

  it('turns [words](url) into a link on the words', () => {
    expect(parseNoteText('Get the [stage plot](drive.google.com/x) first')).toEqual([
      { kind: 'text', text: 'Get the ' },
      { kind: 'link', text: 'stage plot', url: 'https://drive.google.com/x' },
      { kind: 'text', text: ' first' },
    ]);
  });

  it('reads the same as the text, with markup shown as its words', () => {
    expect(noteReadableText('a [b](https://x.com) c www.y.com')).toBe('a b c www.y.com');
  });
});

describe('noteLinkUrl', () => {
  it('adds https and refuses what is not a web address', () => {
    expect(noteLinkUrl('example.com')).toBe('https://example.com/');
    expect(noteLinkUrl('http://example.com/a')).toBe('http://example.com/a');
    expect(noteLinkUrl('ftp://example.com')).toBeNull();
    expect(noteLinkUrl('not a link')).toBeNull();
    expect(noteLinkUrl('hello')).toBeNull();
  });
});

describe('noteLinkMarkup and noteLinkAt', () => {
  it('writes markup the parser reads back', () => {
    const markup = noteLinkMarkup('the [plot]\nhere', 'https://x.com');
    expect(markup).toBe('[the plot here](https://x.com)');
    expect(links(markup)).toEqual([['the plot here', 'https://x.com/']]);
  });

  it('finds the link a selection or the cursor is in', () => {
    const text = 'Get the [stage plot](https://x.com) first';
    const at = text.indexOf('[');
    const end = text.indexOf(')') + 1;
    expect(noteLinkAt(text, at + 3, at + 3)).toEqual({
      start: at,
      end,
      words: 'stage plot',
      url: 'https://x.com',
    });
    expect(noteLinkAt(text, 0, 3)).toBeNull();
    expect(noteLinkAt(text, end, end)).toBeNull();
  });
});

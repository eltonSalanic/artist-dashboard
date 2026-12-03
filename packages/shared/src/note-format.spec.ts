import { docToNote, noteReadableText, noteToDoc, parseNote, parseNoteInlines } from './note-format';
import { noteMatches } from './dto/note.dto';

const styled = (line: string) =>
  parseNoteInlines(line).map((p) => [p.text, (p.bold ? 'b' : '') + (p.italic ? 'i' : '') + (p.url ? `@${p.url}` : '')]);

describe('parseNoteInlines', () => {
  it('reads bold and italic', () => {
    expect(styled('a **b** *c* _d_ ***e***')).toEqual([
      ['a ', ''],
      ['b', 'b'],
      [' ', ''],
      ['c', 'i'],
      [' ', ''],
      ['d', 'i'],
      [' ', ''],
      ['e', 'bi'],
    ]);
  });

  it('leaves stray marks as typed', () => {
    expect(styled('5 * 3 = 15')).toEqual([['5 * 3 = 15', '']]);
    expect(styled('snake_case_name')).toEqual([['snake_case_name', '']]);
    expect(styled('**not closed')).toEqual([['**not closed', '']]);
    expect(styled('\\*kept\\*')).toEqual([['*kept*', '']]);
    expect(styled('C:\\Users')).toEqual([['C:\\Users', '']]);
  });

  it('keeps links, with formatting around and inside them', () => {
    expect(styled('see **[the rider](https://x.com/r)** now')).toEqual([
      ['see ', ''],
      ['the rider', 'b@https://x.com/r'],
      [' now', ''],
    ]);
    expect(styled('*tickets at dice.fm/e*')).toEqual([
      ['tickets at ', 'i'],
      ['dice.fm/e', 'i@https://dice.fm/e'],
    ]);
  });
});

describe('parseNote', () => {
  it('reads bullets, numbers and nesting', () => {
    const blocks = parseNote('Gear\n- amp\n  - cable\n- drums\n1. intro\n2. verse\n\nend');
    expect(blocks.map((b) => (b.kind === 'item' ? `${b.list}${b.depth}#${b.number}` : 'p'))).toEqual([
      'p',
      'bullet0#0',
      'bullet1#0',
      'bullet0#0',
      'ordered0#1',
      'ordered0#2',
      'p',
      'p',
    ]);
  });

  it('numbers on from where a list starts', () => {
    const numbers = parseNote('3. a\n7. b').map((b) => (b.kind === 'item' ? b.number : -1));
    expect(numbers).toEqual([3, 4]);
  });

  it('drops blank lines at the end', () => {
    expect(parseNote('a\n\n\n')).toHaveLength(1);
  });
});

describe('noteReadableText', () => {
  it('drops marks and shows list markers', () => {
    expect(noteReadableText('**Load in** at [Bar Nine](https://bar9.com)\n- amp\n1. intro')).toBe(
      'Load in at Bar Nine\n• amp\n1. intro',
    );
  });
});

describe('noteMatches', () => {
  it('ignores marks and addresses', () => {
    const note = { title: 'Show', body: '**Load** in at [the club](https://secret.example.com)' };
    expect(noteMatches(note, 'load in')).toBe(true);
    expect(noteMatches(note, 'secret')).toBe(false);
  });
});

describe('round trip through the editor', () => {
  const samples = [
    'Plain old note\nwith two lines\n\nand a gap',
    '**Bold** and *italic* and ***both***',
    'Rider: [the pdf](https://x.com/rider.pdf) and www.barnine.com',
    '- amp\n  - cable\n    - spare\n- drums\n\n1. intro\n2. verse',
    '5 * 3 and snake_case and \\*stars\\*',
    '\\- not a bullet\n1\\. not a number',
    '**see [here](https://x.com/) now**',
  ];
  it.each(samples)('keeps %j', (body) => {
    const once = docToNote(noteToDoc(body));
    expect(docToNote(noteToDoc(once))).toBe(once);
    expect(noteReadableText(once)).toBe(noteReadableText(body));
  });

  it('writes what the editor makes', () => {
    expect(
      docToNote({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Load in ', marks: [{ type: 'bold' }] },
              { type: 'text', text: 'at 5', marks: [{ type: 'bold' }, { type: 'italic' }] },
              { type: 'text', text: ' sharp' },
            ],
          },
          { type: 'paragraph' },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      { type: 'text', text: 'rider', marks: [{ type: 'link', attrs: { href: 'https://x.com/a(b)' } }] },
                    ],
                  },
                  {
                    type: 'orderedList',
                    attrs: { start: 1 },
                    content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '2 * 2' }] }] }],
                  },
                ],
              },
            ],
          },
          { type: 'paragraph', content: [{ type: 'text', text: '- dash' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'https://x.com', marks: [{ type: 'link', attrs: { href: 'https://x.com' } }] }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'bad', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] },
        ],
      }),
    ).toBe(
      '**Load in** ***at 5*** sharp\n\n- [rider](https://x.com/a%28b%29)\n  1. 2 \\* 2\n\\- dash\nhttps://x.com\nbad',
    );
  });
});

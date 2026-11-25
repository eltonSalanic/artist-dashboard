import { createNoteSchema, noteMatches, noteParentSchema } from './dto/note.dto';

describe('noteMatches', () => {
  const note = { title: 'Setlist for Bar Nine', body: 'Open with Café Lights, close loud' };

  it('matches everything on an empty query', () => {
    expect(noteMatches(note, '')).toBe(true);
    expect(noteMatches(note, '   ')).toBe(true);
  });

  it('finds words in the title or the text, ignoring case and accents', () => {
    expect(noteMatches(note, 'bar nine')).toBe(true);
    expect(noteMatches(note, 'CAFE')).toBe(true);
    expect(noteMatches(note, 'setlist loud')).toBe(true);
  });

  it('needs every word to match', () => {
    expect(noteMatches(note, 'setlist rider')).toBe(false);
  });
});

describe('note parents', () => {
  it('takes a band note without a parent id', () => {
    expect(noteParentSchema.parse({ kind: 'BAND' })).toEqual({ kind: 'BAND' });
    expect(createNoteSchema.parse({ kind: 'BAND', title: ' Gear ' })).toEqual({
      kind: 'BAND',
      title: 'Gear',
      body: '',
    });
  });

  it('still needs a parent id on an item note', () => {
    expect(() => noteParentSchema.parse({ kind: 'TASK' })).toThrow();
  });
});

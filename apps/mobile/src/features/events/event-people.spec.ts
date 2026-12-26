import { confirmHref, personActions, shortName, statusWords } from './event-people';

const member = (userId: string, available: boolean | null = null) => ({
  userId,
  fillIn: false,
  name: 'Alex Rivera',
  available,
});
const fillIn = (available: boolean | null = null) => ({
  userId: null,
  fillIn: true,
  name: 'Pat',
  available,
});

describe('shortName', () => {
  it('is the first name and last initial', () => {
    expect(shortName('Alex Rivera')).toBe('Alex R');
    expect(shortName('  mia   de la cruz ')).toBe('mia C');
  });
  it('keeps a one-word name', () => {
    expect(shortName('Bo')).toBe('Bo');
    expect(shortName('')).toBe('');
  });
});

describe('statusWords', () => {
  it('says the status, not just a colour', () => {
    expect(statusWords(true)).toBe('can go');
    expect(statusWords(false)).toBe('can’t go');
    expect(statusWords(null)).toBe('hasn’t said');
  });
});

describe('personActions', () => {
  it('lets a member change only themselves', () => {
    expect(personActions(member('me'), 'me', false)).toEqual(['yes', 'no']);
    expect(personActions(member('me', true), 'me', false)).toEqual(['yes', 'no', 'clear']);
    expect(personActions(member('other'), 'me', false)).toEqual([]);
    expect(personActions(fillIn(), 'me', false)).toEqual([]);
  });
  it('lets an admin set anyone and remove fill-ins', () => {
    expect(personActions(member('other', false), 'me', true)).toEqual(['yes', 'no', 'clear']);
    expect(personActions(fillIn(), 'me', true)).toEqual(['yes', 'no', 'remove']);
  });
});

describe('confirmHref', () => {
  const event = {
    id: 'e1',
    type: 'REHEARSAL',
    title: 'Full run',
    startsAt: new Date(2027, 0, 9, 19, 10).toISOString(),
    endsAt: new Date(2027, 0, 9, 21, 40).toISOString(),
    location: 'Studio B',
    address: null,
  };
  it('opens the poll already asking', () => {
    expect(confirmHref('b1', event, 'p1')).toBe('/board/b1/poll/p1');
  });
  it('fills in the Confirm form from the event, times rounded out', () => {
    const href = confirmHref('b1', event, null);
    const params = new URLSearchParams(href.split('?')[1]);
    expect(href.startsWith('/board/b1/form/poll?')).toBe(true);
    expect(params.get('poll')).toBe('CONFIRM');
    expect(params.get('eventId')).toBe('e1');
    expect(params.get('day')).toBe('2027-01-09');
    expect(params.get('start')).toBe(String(19 * 60));
    expect(params.get('end')).toBe(String(22 * 60));
    expect(params.get('location')).toBe('Studio B');
    expect(params.has('address')).toBe(false);
  });
  it('leaves an end on another day blank', () => {
    const late = { ...event, endsAt: new Date(2027, 0, 10, 1, 0).toISOString() };
    expect(new URLSearchParams(confirmHref('b1', late, null).split('?')[1]).has('end')).toBe(false);
  });
});

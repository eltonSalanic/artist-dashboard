import {
  addDays,
  daySpan,
  fillInMessage,
  formatMinute,
  formatPollDay,
  heatColumn,
  inviteeLabel,
  mergeSlots,
  pollQuestion,
  pollTitle,
  recommendMeetTimes,
} from './availability';
import { createPollSchema, type PollInviteeDto } from './dto/poll.dto';

const person = (
  userId: string,
  days: PollInviteeDto['days'],
  answeredAt: string | null = '2026-12-05T20:00:00Z',
): PollInviteeDto => ({
  userId,
  fillIn: false,
  displayName: userId,
  avatarUrl: null,
  answeredAt,
  available: null,
  days,
});

const H = (h: number) => h * 60;

describe('wording', () => {
  it('formats minutes, with the end of the day as Midnight', () => {
    expect(formatMinute(0)).toBe('12 AM');
    expect(formatMinute(H(11))).toBe('11 AM');
    expect(formatMinute(H(19) + 30)).toBe('7:30 PM');
    expect(formatMinute(1440)).toBe('Midnight');
  });

  it('formats days without a zone moving them', () => {
    expect(formatPollDay('2026-12-10')).toBe('Dec 10');
    expect(formatPollDay('2026-12-10', { weekday: true })).toBe('Thu, Dec 10');
    expect(formatPollDay('2026-12-10', { long: true })).toBe('December 10');
  });

  it('asks the Confirm question with and without a time', () => {
    const base = { kind: 'CONFIRM' as const, days: ['2026-12-10'], endMinute: null };
    expect(pollQuestion({ ...base, startMinute: null })).toBe(
      'Are you available on December 10?',
    );
    expect(pollQuestion({ ...base, startMinute: H(19) })).toBe(
      'Are you available on December 10 at 7 PM?',
    );
  });

  it('asks the Find question over the span', () => {
    expect(
      pollQuestion({
        kind: 'FIND',
        days: ['2026-12-10', '2026-12-12', '2026-12-20'],
        startMinute: null,
        endMinute: null,
      }),
    ).toBe('Enter your availability for Dec 10 – Dec 20');
  });

  it('falls back to the event type for a title', () => {
    expect(pollTitle({ title: null, eventType: 'REHEARSAL' })).toBe('Rehearsal availability');
    expect(pollTitle({ title: ' Album shoot ', eventType: 'MEETING' })).toBe('Album shoot');
  });
});

describe('days', () => {
  it('spans months', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daySpan('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('merges overlapping slots', () => {
    expect(
      mergeSlots([
        { start: 600, end: 720 },
        { start: 660, end: 780 },
        { start: 780, end: 840 },
        { start: 1380, end: 1440 },
      ]),
    ).toEqual([
      { start: 600, end: 840 },
      { start: 1380, end: 1440 },
    ]);
  });
});

describe('createPollSchema', () => {
  const find = {
    kind: 'FIND',
    eventType: 'REHEARSAL',
    inviteeIds: [],
    findTime: true,
  };

  it('takes a Find span of 31 days and refuses 32', () => {
    const ok = daySpan('2026-12-01', '2026-12-31');
    expect(createPollSchema.safeParse({ ...find, days: ok }).success).toBe(true);
    const tooLong = ['2026-12-01', '2027-01-01'];
    expect(createPollSchema.safeParse({ ...find, days: tooLong }).success).toBe(false);
  });

  it('wants times in 30-minute steps', () => {
    const confirm = {
      kind: 'CONFIRM',
      eventType: 'SHOW',
      inviteeIds: [],
      day: '2026-12-10',
    };
    expect(createPollSchema.safeParse({ ...confirm, startMinute: 1170 }).success).toBe(true);
    expect(createPollSchema.safeParse({ ...confirm, startMinute: 1175 }).success).toBe(false);
    expect(
      createPollSchema.safeParse({ ...confirm, startMinute: 1200, endMinute: 1140 }).success,
    ).toBe(false);
  });
});

describe('recommendMeetTimes', () => {
  const poll = {
    kind: 'FIND' as const,
    findTime: true,
    days: ['2026-12-10', '2026-12-11'],
  };

  it('finds the stretch everyone shares', () => {
    const people = [
      person('a', [{ day: '2026-12-10', slots: [{ start: H(11), end: H(13) }, { start: H(19), end: H(20) }] }]),
      person('b', [{ day: '2026-12-10', slots: [{ start: H(12), end: H(15) }] }]),
    ];
    const result = recommendMeetTimes(poll, people);
    expect(result.free).toBe(2);
    expect(result.options).toEqual([
      { day: '2026-12-10', start: H(12), end: H(13), userIds: ['a', 'b'] },
    ]);
  });

  it('drops stretches shorter than the slider, then falls back to fewer people', () => {
    const people = [
      person('a', [{ day: '2026-12-10', slots: [{ start: H(11), end: H(13) }] }]),
      person('b', [{ day: '2026-12-10', slots: [{ start: H(12), end: H(15) }] }]),
    ];
    expect(recommendMeetTimes(poll, people, 60)).toMatchObject({ free: 2 });
    const twoHours = recommendMeetTimes(poll, people, 120);
    expect(twoHours.free).toBe(1);
    expect(twoHours.options.every((o) => o.userIds.length === 1)).toBe(true);
  });

  it('falls back to the most people when nothing fits everyone', () => {
    const people = [
      person('a', [{ day: '2026-12-10', slots: [{ start: H(10), end: H(12) }] }]),
      person('b', [{ day: '2026-12-10', slots: [{ start: H(10), end: H(12) }] }]),
      person('c', [{ day: '2026-12-11', slots: [{ start: H(18), end: H(20) }] }]),
    ];
    const result = recommendMeetTimes(poll, people);
    expect(result.free).toBe(2);
    expect(result.answered).toBe(3);
    expect(result.options).toEqual([
      { day: '2026-12-10', start: H(10), end: H(12), userIds: ['a', 'b'] },
    ]);
  });

  it('only counts people who answered', () => {
    const people = [
      person('a', [{ day: '2026-12-11', slots: [] }]),
      person('b', null, null),
    ];
    const result = recommendMeetTimes({ ...poll, findTime: false }, people);
    expect(result).toMatchObject({ answered: 1, invited: 2, free: 1 });
    expect(result.options.map((o) => o.day)).toEqual(['2026-12-11']);
  });

  it('runs to midnight', () => {
    const people = [person('a', [{ day: '2026-12-10', slots: [{ start: H(23), end: 1440 }] }])];
    expect(recommendMeetTimes(poll, people).options[0]).toMatchObject({ start: H(23), end: 1440 });
  });

  it('fills the heat map by who is free in each half hour', () => {
    const people = [
      person('a', [{ day: '2026-12-10', slots: [{ start: H(11), end: H(12) }] }]),
      person('b', [{ day: '2026-12-10', slots: [{ start: H(11) + 30, end: H(12) }] }]),
    ];
    const column = heatColumn(poll, people, '2026-12-10');
    expect(column[22]).toEqual(['a']);
    expect(column[23]).toEqual(['a', 'b']);
    expect(column[24]).toEqual([]);
  });
});

describe('fill-ins', () => {
  const at = { startMinute: null, endMinute: null };

  it('words the text an admin sends', () => {
    expect(
      fillInMessage({ kind: 'CONFIRM', days: ['2026-12-10'], startMinute: H(19), endMinute: null }, 'Neon Harbor'),
    ).toBe('Are you available on December 10 at 7 PM? Let Neon Harbor know here, no app needed:');
    expect(
      fillInMessage({ kind: 'FIND', days: ['2026-12-10', '2026-12-12'], ...at }, 'Neon Harbor'),
    ).toContain('When are you free, Dec 10 – Dec 12?');
  });

  it('marks them in a list of names', () => {
    expect(inviteeLabel({ displayName: 'Sam', fillIn: true })).toBe('Sam (fill-in)');
    expect(inviteeLabel({ displayName: 'Mo', fillIn: false })).toBe('Mo');
  });
});

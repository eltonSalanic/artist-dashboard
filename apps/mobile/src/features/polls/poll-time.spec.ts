import { dayOf, halfHours, pollDate } from './poll-time';

describe('poll-time', () => {
  it('turns a poll day and minute into a local date', () => {
    const date = pollDate('2026-12-10', 19 * 60 + 30);
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(11);
    expect(date.getDate()).toBe(10);
    expect(date.getHours()).toBe(19);
    expect(date.getMinutes()).toBe(30);
  });

  it('rolls midnight at the end over to the next day', () => {
    expect(dayOf(pollDate('2026-12-31', 1440))).toBe('2027-01-01');
  });

  it('lists the half hours', () => {
    expect(halfHours()).toHaveLength(48);
    expect(halfHours(true).at(-1)).toBe(1440);
  });
});

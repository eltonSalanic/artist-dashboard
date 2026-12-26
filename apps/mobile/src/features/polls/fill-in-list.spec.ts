import { POLL_MAX_FILL_INS } from '@artist/shared';
import { withPending } from './fill-in-list';

describe('withPending', () => {
  it('adds the name being typed, trimmed', () => {
    expect(withPending(['Sam'], ' Lee ')).toEqual(['Sam', 'Lee']);
  });

  it('skips a blank and a name already there', () => {
    expect(withPending(['Sam'], '  ')).toEqual(['Sam']);
    expect(withPending(['Sam'], 'sam')).toEqual(['Sam']);
  });

  it('stops at the most a poll takes', () => {
    const full = Array.from({ length: POLL_MAX_FILL_INS }, (_, i) => `P${i}`);
    expect(withPending(full, 'One more')).toEqual(full);
  });
});

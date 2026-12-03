import { fitRows } from './hub-lines-fit';

describe('fitRows', () => {
  it('shows every row when they all fit, with no footer', () => {
    expect(fitRows([25, 25, 25, 25, 25], 125, { footer: 20 })).toEqual({ count: 5, more: false });
  });

  it('keeps room for the footer when some are left over', () => {
    // 109pt holds four 25pt rows, but with a 20pt footer only three.
    expect(fitRows([25, 25, 25, 25, 25], 109, { footer: 20 })).toEqual({ count: 3, more: true });
  });

  it('never cuts a row in half', () => {
    expect(fitRows([36, 36, 36], 100)).toEqual({ count: 2, more: true });
  });

  it('counts the gap between rows', () => {
    expect(fitRows([20, 20, 20], 68, { gap: 4 })).toEqual({ count: 3, more: false });
    expect(fitRows([20, 20, 20], 67, { gap: 4 })).toEqual({ count: 2, more: true });
  });

  it('handles an empty list', () => {
    expect(fitRows([], 50, { footer: 20 })).toEqual({ count: 0, more: false });
  });
});

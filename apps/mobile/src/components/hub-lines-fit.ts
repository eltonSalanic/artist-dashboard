import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

/**
 * As many rows as fit the space left on a tall card, never a row cut in half.
 * The space is measured; each row's height is the caller's estimate, since a
 * row has to be chosen before it can be drawn.
 *
 * When they don't all fit, room is kept for a `footer` of that height (the
 * "Tap to see all" line) and `more` says to draw it.
 */
export function useFit<T>(
  rows: readonly T[],
  heightOf: (row: T) => number,
  { gap = 0, footer = 0 }: { gap?: number; footer?: number } = {},
) {
  const [space, setSpace] = useState<number | null>(null);
  const onLayout = (event: LayoutChangeEvent) => setSpace(event.nativeEvent.layout.height);
  if (space === null) return { onLayout, shown: [] as T[], more: false };

  const { count, more } = fitRows(rows.map(heightOf), space, { gap, footer });
  return { onLayout, shown: rows.slice(0, count), more };
}

/**
 * How many rows of these heights fit `space`, top first. If they can't all
 * fit, `footer` is kept free under them and `more` is true.
 */
export function fitRows(
  heights: readonly number[],
  space: number,
  { gap = 0, footer = 0 }: { gap?: number; footer?: number } = {},
): { count: number; more: boolean } {
  const fit = (room: number) => {
    let used = 0;
    let count = 0;
    for (const height of heights) {
      const need = height + (count > 0 ? gap : 0);
      if (used + need > room + 0.5) break;
      used += need;
      count += 1;
    }
    return count;
  };
  if (fit(space) === heights.length) return { count: heights.length, more: false };
  return { count: fit(space - footer), more: true };
}

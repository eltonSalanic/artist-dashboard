import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

/**
 * As many rows as fit the space left on a tall card, never a row cut in half.
 * The space is measured; each row's height is the caller's estimate, since a
 * row has to be chosen before it can be drawn.
 */
export function useFit<T>(rows: readonly T[], heightOf: (row: T) => number, gap = 0) {
  const [space, setSpace] = useState<number | null>(null);
  const onLayout = (event: LayoutChangeEvent) => setSpace(event.nativeEvent.layout.height);
  if (space === null) return { onLayout, shown: [] as T[] };
  let used = 0;
  let count = 0;
  for (const row of rows) {
    const need = heightOf(row) + (count > 0 ? gap : 0);
    if (used + need > space + 0.5) break;
    used += need;
    count += 1;
  }
  return { onLayout, shown: rows.slice(0, count) };
}

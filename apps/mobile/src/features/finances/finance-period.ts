import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { monthToDate, type FinanceSummaryQueryDto } from '@artist/shared';
import { reportError } from '@/lib/report-error';

/**
 * The range picked on the Finances page (this month, this year, all time),
 * remembered per band on this phone so the hub's Finance card can show the
 * same range the person last looked at.
 *
 * Kept on the phone in `AsyncStorage`, like the mascot: it's a view choice,
 * not band data. An in-memory copy with listeners keeps the page and the hub
 * card in step without waiting on storage.
 */
export type Period = 'month' | 'year' | 'all';

const DEFAULT: Period = 'month';
const key = (boardId: string) => `artist.financePeriod.${boardId}`;
const isPeriod = (value: string | null): value is Period =>
  value === 'month' || value === 'year' || value === 'all';

const periods = new Map<string, Period>();
const loading = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function load(boardId: string) {
  if (periods.has(boardId) || loading.has(boardId)) return;
  loading.add(boardId);
  AsyncStorage.getItem(key(boardId))
    .then((value) => {
      // A pick made while the read was in flight wins over the stored one.
      if (!periods.has(boardId) && isPeriod(value)) {
        periods.set(boardId, value);
        emit();
      }
    })
    .catch((error: unknown) => {
      // A failed read just means this month.
      reportError(error, { where: 'financePeriod' });
    })
    .finally(() => loading.delete(boardId));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFinancePeriod(boardId: string): [Period, (period: Period) => void] {
  useEffect(() => load(boardId), [boardId]);
  const period = useSyncExternalStore(subscribe, () => periods.get(boardId) ?? DEFAULT);
  const setPeriod = useCallback(
    (next: Period) => {
      periods.set(boardId, next);
      emit();
      void AsyncStorage.setItem(key(boardId), next).catch(() => {
        // The choice still applies until the app restarts; only the memory is lost.
      });
    },
    [boardId],
  );
  return [period, setPeriod];
}

/** The summary query for a period, in the phone's own days. */
export function periodRange(period: Period, now = new Date()): FinanceSummaryQueryDto {
  if (period === 'all') return {};
  const month = monthToDate(now);
  return period === 'year' ? { ...month, from: `${month.from.slice(0, 4)}-01-01` } : month;
}

/** "this month", "this year", "all time". */
export function periodLabel(period: Period): string {
  return period === 'month' ? 'this month' : period === 'year' ? 'this year' : 'all time';
}

/**
 * The range for a period, stable across renders (a fresh object each render
 * is a fresh query key). Recomputed when the period changes.
 */
export function usePeriodRange(period: Period): FinanceSummaryQueryDto {
  return useMemo(() => periodRange(period), [period]);
}

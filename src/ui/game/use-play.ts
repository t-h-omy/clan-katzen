import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Play } from './port.ts';

export const usePlayView = (play: Play) => useSyncExternalStore(play.subscribe, play.view);
export const useVitals = (play: Play) => useSyncExternalStore(play.subscribe, play.vitals);

/** Rises with every new value. As a key it lets the same words count as a new message. */
export function useTurn(value: unknown): number {
  const [last, setLast] = useState(value);
  const [turn, setTurn] = useState(0);
  if (value !== last) {
    setLast(value);
    setTurn(turn + 1);
  }
  return turn;
}

/**
 * Shows what comes in together one after another, so that there is time to read each of it.
 * An empty list takes back what has not been shown yet.
 */
export function useBriefs<T>(
  values: readonly T[] | undefined,
  ms: number,
  { hold = false } = {},
): T | undefined {
  const [last, setLast] = useState(values);
  const [waiting, setWaiting] = useState<readonly T[]>([]);
  if (values !== last) {
    setLast(values);
    setWaiting(values?.length === 0 ? [] : [...waiting, ...(values ?? [])]);
  }
  const [shown] = waiting;
  useEffect(() => {
    if (shown === undefined || hold) return;
    const timer = setTimeout(() => {
      setWaiting((all) => all.slice(1));
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  }, [shown, ms, hold]);
  return shown;
}

/**
 * Shows every new value for a moment. The first one only if asked. While it is held, the
 * moment has not begun.
 */
export function useBrief<T>(
  value: T | undefined,
  ms: number,
  { showFirst = false, hold = false } = {},
): T | undefined {
  const [last, setLast] = useState(value);
  const [shown, setShown] = useState(showFirst ? value : undefined);
  if (value !== last) {
    setLast(value);
    setShown(value);
  }
  useEffect(() => {
    if (shown === undefined || hold) return;
    const timer = setTimeout(() => {
      setShown(undefined);
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  }, [shown, ms, hold]);
  return shown;
}

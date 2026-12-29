import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Play } from './port.ts';

export const usePlayView = (play: Play) => useSyncExternalStore(play.subscribe, play.view);
export const useVitals = (play: Play) => useSyncExternalStore(play.subscribe, play.vitals);

/** Shows every new value for a moment. The first one only if asked. */
export function useBrief<T>(value: T | undefined, ms: number, showFirst = false): T | undefined {
  const [last, setLast] = useState(value);
  const [shown, setShown] = useState(showFirst ? value : undefined);
  if (value !== last) {
    setLast(value);
    setShown(value);
  }
  useEffect(() => {
    if (shown === undefined) return;
    const timer = setTimeout(() => {
      setShown(undefined);
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  }, [shown, ms]);
  return shown;
}

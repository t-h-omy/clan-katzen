import { useEffect, useState } from 'react';

/** The storage usually answers at once. Whoever waits longer learns that something happens. */
export const PATIENCE_MS = 1000;

/** True once this has lasted for so long without a break. */
export function useLasting(isOn: boolean, ms = PATIENCE_MS): boolean {
  const [isLate, setLate] = useState(false);
  if (isLate && !isOn) setLate(false);
  useEffect(() => {
    if (!isOn) return;
    const timer = setTimeout(() => {
      setLate(true);
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  }, [isOn, ms]);
  return isOn && isLate;
}

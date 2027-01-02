import { useEffect, useState } from 'react';
import { text } from '../game/content/de.ts';
import type { Rate } from './rate.ts';
import { createRate } from './rate.ts';

/** In a corner for whoever tests the game on a real phone. Nothing of it leaves the page. */
export function PictureRate({
  onFrame,
}: {
  onFrame: (listener: (nowMs: number) => void) => () => void;
}) {
  const [rate, setRate] = useState<Rate>();
  useEffect(() => {
    const tick = createRate();
    return onFrame((nowMs) => {
      const told = tick(nowMs);
      if (told) setRate(told);
    });
  }, [onFrame]);
  return (
    <output className="picture-rate">
      {rate && (
        <>
          <span>{text('rate.now', { count: rate.perSecond })}</span>
          <span>{text('rate.minute', { late: rate.late, ms: rate.longestMs })}</span>
        </>
      )}
    </output>
  );
}

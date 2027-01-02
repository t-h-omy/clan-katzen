import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { coversOf, LASTING } from './covers.ts';
import type { Play } from './port.ts';

/** These move others when they grow, although they cover nothing themselves. */
const MOVERS = '.hud-bottom';

/**
 * Tells the picture what the display hides of it, before the first picture of the world and
 * then whenever a part comes, goes or grows. Under a panel the buttons for the thumbs are gone,
 * but the world behind it stays where it is, also on the way back from the settings.
 */
export function useCovers(root: RefObject<HTMLElement | null>, play: Play, isCovered: boolean) {
  const watch = useRef<() => void>(undefined);
  useLayoutEffect(() => {
    const hud = root.current;
    if (!hud) return;
    const measure = () => {
      play.keepClear(coversOf(hud, LASTING), !isCovered);
    };
    measure();
    if (isCovered) return;
    const observer = new ResizeObserver(measure);
    observer.observe(hud);
    let parts: readonly Element[] = [];
    watch.current = () => {
      const now = [...hud.querySelectorAll(`${LASTING}, ${MOVERS}`)];
      for (const part of parts) if (!now.includes(part)) observer.unobserve(part);
      for (const part of now) if (!parts.includes(part)) observer.observe(part);
      parts = now;
    };
    return () => {
      observer.disconnect();
      watch.current = undefined;
    };
  }, [root, play, isCovered]);
  // Any change of the game may bring a part. One that goes tells that by itself.
  useLayoutEffect(() => {
    watch.current?.();
  });
}

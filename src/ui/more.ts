import type { RefObject } from 'react';
import { useLayoutEffect } from 'react';

/** So few pixels would hide nothing. */
const SPARE = 8;

/**
 * Marks a box while it goes on below its lower edge. The styles let it fade out there, because
 * many devices show no scroll bar before somebody scrolls.
 */
export function useMore(box: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const { current } = box;
    if (!current) return;
    const mark = () => {
      const { scrollHeight, scrollTop, clientHeight } = current;
      current.toggleAttribute('data-more', scrollHeight - scrollTop - clientHeight > SPARE);
    };
    // It also asks once at the beginning, before the next picture.
    const observer = new ResizeObserver(mark);
    observer.observe(current);
    for (const part of current.children) observer.observe(part);
    current.addEventListener('scroll', mark, { passive: true });
    return () => {
      observer.disconnect();
      current.removeEventListener('scroll', mark);
    };
  });
}

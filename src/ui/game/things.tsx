import { useEffect, useRef } from 'react';
import { text } from '../../game/content/de.ts';
import type { Herb, PreyKind } from '../../game/core/state.ts';
import { HERBS } from '../../game/core/state.ts';
import { useCatArt } from '../cat.tsx';

type Kind = PreyKind | Herb;

export const isHerb = (kind: Kind): kind is Herb => HERBS.some((herb) => herb === kind);
export const thingName = (kind: Kind): string =>
  isHerb(kind) ? text(`herb.${kind}`) : text(`prey.${kind}`);
export const portionText = (count: number): string =>
  count === 1 ? text('count.portion') : text('count.portions', { count });

/** The same picture as in the world. Decoration, the name stands next to it. */
export function ThingPicture({ kind, isOld = false }: { kind: Kind; isOld?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const art = useCatArt();
  useEffect(() => {
    if (ref.current) art.thing(ref.current, kind, isOld);
  }, [art, kind, isOld]);
  return (
    <span className="thing">
      <canvas ref={ref} aria-hidden="true" />
    </span>
  );
}

import { useContext, useEffect, useRef } from 'react';
import type { Appearance } from '../game/core/state.ts';
import type { CatArt, CatView } from './ports.ts';
import { CatArtContext } from './ports.ts';

export function useCatArt(): CatArt {
  const art = useContext(CatArtContext);
  if (!art) throw new Error('Missing cat art');
  return art;
}

interface PictureProps {
  look: Appearance;
  className?: string;
  /** Without a label the picture is decoration. */
  label?: string;
}
const described = (label: string | undefined) =>
  label ? ({ role: 'img', 'aria-label': label } as const) : ({ 'aria-hidden': true } as const);

export function Portrait({
  look,
  isYoung = false,
  className = 'portrait',
  label,
}: PictureProps & { isYoung?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const art = useCatArt();
  useEffect(() => {
    if (ref.current) art.portrait(ref.current, look, isYoung);
  }, [art, look, isYoung]);
  return <canvas ref={ref} className={className} {...described(label)} />;
}

const PAINT_MS = 70;

export function Cat({
  look,
  className = 'cat',
  label,
  pose = 'idle',
  direction = 'east',
  moving = false,
}: PictureProps & Partial<CatView> & { moving?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const art = useCatArt();
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const paint = (timeMs: number) => {
      art.cat(canvas, look, { pose, direction, timeMs, rim: art.outline });
    };
    paint(0);
    if (!moving || !art.animated) return;
    let start: number | undefined;
    let painted = 0;
    return art.onFrame((now) => {
      start ??= now;
      if (now - start - painted < PAINT_MS) return;
      painted = now - start;
      paint(painted);
    });
  }, [art, look, pose, direction, moving]);
  return <canvas ref={ref} className={className} {...described(label)} />;
}

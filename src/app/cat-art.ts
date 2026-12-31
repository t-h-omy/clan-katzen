import { EYES, FUR, TORTOISESHELL } from '../game/presentation/cat/palette.ts';
import { paintPortrait, paintPreview, paintThing } from '../game/presentation/cat/preview.ts';
import type { CatArt } from '../ui/ports.ts';

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** Passes on the frames of the canvas host, so pictures need no loop of their own. */
export function createFrames() {
  const listeners = new Set<(nowMs: number) => void>();
  return {
    emit: (nowMs: number) => {
      for (const listener of [...listeners]) listener(nowMs);
    },
    follow: (listener: (nowMs: number) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
export type Frames = ReturnType<typeof createFrames>;

export function createCatArt(
  frames: Frames,
  options: Pick<CatArt, 'animated' | 'outline'>,
): CatArt {
  return {
    cat: paintPreview,
    portrait: paintPortrait,
    thing: paintThing,
    fur(color) {
      if (color !== 'tortoiseshell') return css(FUR[color][2]);
      const [first, second] = TORTOISESHELL.map((part) => css(FUR[part][2]));
      return `repeating-linear-gradient(135deg, ${first} 0 25%, ${second} 25% 50%)`;
    },
    eye: (color) => css(EYES[color]),
    onFrame: frames.follow,
    ...options,
  };
}

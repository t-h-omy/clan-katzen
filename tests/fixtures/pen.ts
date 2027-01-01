import type { Pen } from '../../src/game/presentation/world/signs.ts';

export interface Stroke {
  name: keyof Pen;
  args: unknown[];
}
/** Everything that is drawn, in order. */
export function drawn(draw: (pen: Pen) => void): Stroke[] {
  const strokes: Stroke[] = [];
  const pen = new Proxy({} as Pen, {
    get:
      (_, name: keyof Pen) =>
      (...args: unknown[]) =>
        strokes.push({ name, args: structuredClone(args) }),
  });
  draw(pen);
  return strokes;
}
export const only = (strokes: readonly Stroke[], ...names: (keyof Pen)[]) =>
  strokes.filter(({ name }) => names.includes(name));
const STYLES: (keyof Pen)[] = ['fillStyle', 'lineStyle'];
/** Without the colors. */
export const marks = (strokes: readonly Stroke[]) =>
  strokes.filter(({ name }) => !STYLES.includes(name));

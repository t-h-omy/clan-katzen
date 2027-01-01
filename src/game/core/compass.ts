import { quantize } from './clock.ts';
import type { Vec2 } from './state.ts';

/** Length of a diagonal step to each side. Rounded down, so nothing turned gets longer than one. */
export const HALF = 0.707106;
/**
 * Unit vectors in the eight directions, north first and then clockwise. The wind of a
 * game is an index into them: the direction in which it carries every scent.
 */
export const COMPASS: readonly Vec2[] = [
  { x: 0, y: -1 },
  { x: HALF, y: -HALF },
  { x: 1, y: 0 },
  { x: HALF, y: HALF },
  { x: 0, y: 1 },
  { x: -HALF, y: HALF },
  { x: -1, y: 0 },
  { x: -HALF, y: -HALF },
];

/** Cosine and sine of an angle. */
export interface Turn {
  cos: number;
  sin: number;
}
/**
 * The turn by so many degrees, at most a right angle. A sum of powers, because the
 * trigonometric functions may differ between browsers and replays have to agree.
 */
export function turnBy(degrees: number): Turn {
  const angle = (degrees * Math.PI) / 180;
  let [cos, sin, power] = [0, 0, 1];
  for (let n = 0; n < 12; n += 1) {
    cos += n % 2 === 0 ? (n % 4 === 0 ? power : -power) : 0;
    sin += n % 2 === 1 ? (n % 4 === 1 ? power : -power) : 0;
    power *= angle / (n + 1);
  }
  return { cos: quantize(cos), sin: quantize(sin) };
}

import { quantize, STEP_MS } from '../core/clock.ts';
import type { FollowState, Vec2 } from '../core/state.ts';
import type { Grid } from '../world/grid.ts';

export const SECONDS = STEP_MS / 1000;
/** Length of a diagonal step to each side. Rounded down, so nothing turned gets longer than one. */
export const HALF = 0.707106;

export const between = (a: Vec2, b: Vec2): number => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  return Math.sqrt(dx * dx + dy * dy);
};
/** Unit vector from a to b. Points at the same place part along a fixed direction. */
export const toward = (a: Vec2, b: Vec2): Vec2 => {
  const distance = between(a, b);
  if (distance === 0) return { x: 1, y: 0 };
  return { x: quantize((b.x - a.x) / distance), y: quantize((b.y - a.y) / distance) };
};
export const scaled = ({ x, y }: Vec2, length: number): Vec2 => ({ x: x * length, y: y * length });
export const isDry = (grid: Grid) => (tile: number) => grid.thorns[tile] !== 1;

/** Nothing planned yet. */
export const NO_WAY: Readonly<FollowState> = {
  moving: false,
  path: [],
  goal: -1,
  repathAtStep: 0,
  farSteps: 0,
  stuckSteps: 0,
};

import { quantize } from '../core/clock.ts';
import type { Vec2 } from '../core/state.ts';
import type { Grid } from './grid.ts';
import { fits, isSolid } from './grid.ts';

/** Shorter than the smallest radius, so no step can skip a corner. */
const MAX_STRIDE = 0.16;
const PUSHES = 4;

/** Moves a circle out of the solid tile it overlaps most, a few times. */
function pushOut(grid: Grid, start: Vec2, radius: number): Vec2 {
  let { x, y } = start;
  for (let push = 0; push < PUSHES; push += 1) {
    let deepest = 0;
    let [moveX, moveY] = [0, 0];
    for (let row = Math.floor(y - radius); row <= Math.floor(y + radius); row += 1) {
      for (let column = Math.floor(x - radius); column <= Math.floor(x + radius); column += 1) {
        if (!isSolid(grid, column, row)) continue;
        const dx = x - Math.min(Math.max(x, column), column + 1);
        const dy = y - Math.min(Math.max(y, row), row + 1);
        const distance = Math.sqrt(dx * dx + dy * dy);
        const depth = radius - distance;
        if (distance === 0 || depth <= deepest) continue;
        deepest = depth;
        [moveX, moveY] = [(dx / distance) * depth, (dy / distance) * depth];
      }
    }
    if (deepest === 0) break;
    x += moveX;
    y += moveY;
  }
  return { x: quantize(x), y: quantize(y) };
}

/** Moves a circle by a vector. Obstacles turn the movement along their edge. */
export function slide(grid: Grid, from: Vec2, move: Vec2, radius: number): Vec2 {
  const length = Math.sqrt(move.x * move.x + move.y * move.y);
  const strides = Math.ceil(length / MAX_STRIDE);
  let at: Vec2 = { x: from.x, y: from.y };
  for (let stride = 0; stride < strides; stride += 1) {
    const target = { x: at.x + move.x / strides, y: at.y + move.y / strides };
    const next = pushOut(grid, target, radius);
    if (!fits(grid, next, radius)) break;
    at = next;
  }
  return at;
}

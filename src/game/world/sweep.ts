import type { Vec2 } from '../core/state.ts';
import type { Grid } from './grid.ts';
import { CONTACT, isSolid } from './grid.ts';

/** Distances at which a line enters and leaves a shape. */
type Span = readonly [from: number, to: number];

/** The part of a line that lies between two bounds along one axis. */
function between(start: number, direction: number, min: number, max: number): Span | undefined {
  if (direction === 0) return start > min && start < max ? [-Infinity, Infinity] : undefined;
  const [a, b] = [(min - start) / direction, (max - start) / direction];
  return a < b ? [a, b] : [b, a];
}

/**
 * The part of a line that lies within a circle, counted in lengths of its direction. A
 * rounded unit vector is not exactly one tile long, which matters at a corner some tiles on.
 */
export function throughCircle(
  from: Vec2,
  direction: Vec2,
  center: Vec2,
  radius: number,
): Span | undefined {
  const [dx, dy] = [center.x - from.x, center.y - from.y];
  const square = direction.x * direction.x + direction.y * direction.y;
  const along = (dx * direction.x + dy * direction.y) / square;
  const inside = radius * radius - (dx * dx + dy * dy - along * along * square);
  if (inside <= 0) return undefined;
  const half = Math.sqrt(inside / square);
  return [along - half, along + half];
}

/** Kept free in front of a wall, so that the rounded end of a way never lies inside. */
const CLEAR = 1e-5;

/**
 * How far a circle can move along a unit vector before it touches something solid,
 * at most `length`. Exact, so that nothing slips through a corner at any speed. A wall
 * that it touches at the start holds it only on the way into it.
 */
export function sweepCircle(
  grid: Grid,
  from: Vec2,
  direction: Vec2,
  length: number,
  radius: number,
): number {
  const core = radius - CONTACT;
  const reach = core + CLEAR;
  const to = { x: from.x + direction.x * length, y: from.y + direction.y * length };
  let free = length;
  /** The obstacle grown by so much. */
  const touch = (shape: (grown: number) => Span | undefined) => {
    const hit = shape(core);
    if (!hit || hit[0] >= hit[1] || hit[1] <= 0) return;
    free = Math.min(free, Math.max(0, shape(reach)?.[0] ?? hit[0]));
  };
  const lastRow = Math.floor(Math.max(from.y, to.y) + reach);
  const lastColumn = Math.floor(Math.max(from.x, to.x) + reach);
  for (let row = Math.floor(Math.min(from.y, to.y) - reach); row <= lastRow; row += 1) {
    for (
      let column = Math.floor(Math.min(from.x, to.x) - reach);
      column <= lastColumn;
      column += 1
    ) {
      if (!isSolid(grid, column, row)) continue;
      // A tile grown by the radius: two crossed boxes and a circle at each corner.
      const box = (growX: number, growY: number): Span | undefined => {
        const x = between(from.x, direction.x, column - growX, column + 1 + growX);
        const y = between(from.y, direction.y, row - growY, row + 1 + growY);
        return x && y && [Math.max(x[0], y[0]), Math.min(x[1], y[1])];
      };
      touch((grown) => box(grown, 0));
      touch((grown) => box(0, grown));
      for (const x of [column, column + 1]) {
        for (const y of [row, row + 1]) {
          touch((grown) => throughCircle(from, direction, { x, y }, grown));
        }
      }
    }
  }
  return free;
}

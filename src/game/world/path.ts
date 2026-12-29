import type { Vec2 } from '../core/state.ts';
import type { Grid } from './grid.ts';
import { centerOf, isInside, isSolid, tileAt } from './grid.ts';

/** Cost of a straight and a diagonal step onto dry, open ground. */
export const STRAIGHT = 10;
export const DIAGONAL = 14;

export interface PathOptions {
  /** Lets the path cross the land of another clan. */
  foreign?: boolean;
}
export interface Path {
  /** Corners after the start, ending at the goal's tile centre. */
  points: Vec2[];
  cost: number;
}

const STEPS = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const;

/** Shallow water slows to 0.65. Thorns are crossed only when nothing else is left. */
function stepCost(grid: Grid, tile: number, isDiagonal: boolean): number {
  if (grid.thorns[tile] === 1) return isDiagonal ? 840 : 600;
  if (grid.shallow[tile] === 1) return isDiagonal ? 22 : 15;
  return isDiagonal ? DIAGONAL : STRAIGHT;
}

/** Smallest estimate first, then smallest tile index. */
class Queue {
  private readonly entries: [estimate: number, tile: number][] = [];

  private isBefore(a: number, b: number): boolean {
    const [left, right] = [this.entries[a], this.entries[b]];
    if (!left || !right) return false;
    return left[0] < right[0] || (left[0] === right[0] && left[1] < right[1]);
  }
  private swap(a: number, b: number): void {
    const [left, right] = [this.entries[a], this.entries[b]];
    if (left && right) [this.entries[a], this.entries[b]] = [right, left];
  }
  push(estimate: number, tile: number): void {
    let at = this.entries.push([estimate, tile]) - 1;
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (!this.isBefore(at, parent)) break;
      this.swap(at, parent);
      at = parent;
    }
  }
  pop(): number | undefined {
    const first = this.entries[0];
    const last = this.entries.pop();
    if (!first || !last) return undefined;
    if (this.entries.length > 0) this.entries[0] = last;
    for (let at = 0; ;) {
      const left = at * 2 + 1;
      const child = this.isBefore(left + 1, left) ? left + 1 : left;
      if (!this.isBefore(child, at)) return first[1];
      this.swap(at, child);
      at = child;
    }
  }
}

const isBlocked = (grid: Grid, x: number, y: number, options: PathOptions) =>
  isSolid(grid, x, y) || (!options.foreign && grid.foreign[y * grid.width + x] === 1);

/**
 * Eight-neighbour search from a tile. Without a goal it fills the whole zone.
 * A tile centre always leaves room for a cat, and diagonals need both side tiles.
 */
function search(grid: Grid, start: number, goal: number | undefined, options: PathOptions) {
  const { width, height } = grid;
  const cost = new Float64Array(width * height).fill(Infinity);
  const parent = new Int32Array(width * height).fill(-1);
  const isDone = new Uint8Array(width * height);
  const estimate = (tile: number) => {
    if (goal === undefined) return 0;
    const dx = Math.abs((tile % width) - (goal % width));
    const dy = Math.abs(Math.floor(tile / width) - Math.floor(goal / width));
    return STRAIGHT * Math.max(dx, dy) + (DIAGONAL - STRAIGHT) * Math.min(dx, dy);
  };
  const queue = new Queue();
  cost[start] = 0;
  queue.push(estimate(start), start);
  for (let tile = queue.pop(); tile !== undefined; tile = queue.pop()) {
    if (isDone[tile] === 1) continue;
    isDone[tile] = 1;
    if (tile === goal) break;
    const x = tile % width;
    const y = Math.floor(tile / width);
    for (const [dx, dy] of STEPS) {
      if (isBlocked(grid, x + dx, y + dy, options)) continue;
      const isDiagonal = dx !== 0 && dy !== 0;
      if (isDiagonal && (isSolid(grid, x + dx, y) || isSolid(grid, x, y + dy))) continue;
      const next = tile + dy * width + dx;
      const total = (cost[tile] ?? Infinity) + stepCost(grid, next, isDiagonal);
      const known = cost[next] ?? Infinity;
      if (total < known) {
        cost[next] = total;
        parent[next] = tile;
        queue.push(total + estimate(next), next);
      } else if (total === known && tile < (parent[next] ?? -1)) {
        parent[next] = tile;
      }
    }
  }
  return { cost, parent };
}

/** Cost from a point to every tile. Infinity where no path leads. */
export function costsFrom(grid: Grid, from: Vec2, options: PathOptions = {}): Float64Array {
  return search(grid, tileAt(grid, from), undefined, options).cost;
}

/** True when a circle can move straight from a to b. Ignores rounded corners. */
export function isLineClear(
  grid: Grid,
  a: Vec2,
  b: Vec2,
  radius: number,
  isOpen: (tile: number) => boolean = () => true,
): boolean {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const lastRow = Math.floor(Math.max(a.y, b.y) + radius);
  for (let row = Math.floor(Math.min(a.y, b.y) - radius); row <= lastRow; row += 1) {
    // Part of the segment that comes within the radius of this row.
    let [from, to] = [0, 1];
    if (dy !== 0) {
      const enter = (row - radius - a.y) / dy;
      const leave = (row + 1 + radius - a.y) / dy;
      from = Math.max(0, Math.min(enter, leave));
      to = Math.min(1, Math.max(enter, leave));
    }
    if (from > to) continue;
    const [left, right] = [a.x + dx * from, a.x + dx * to];
    const lastColumn = Math.floor(Math.max(left, right) + radius);
    for (let x = Math.floor(Math.min(left, right) - radius); x <= lastColumn; x += 1) {
      if (isSolid(grid, x, row) || !isOpen(row * grid.width + x)) return false;
    }
  }
  return true;
}

/** Shortest path between two tiles, or undefined. Same input, same path. */
export function findPath(
  grid: Grid,
  from: Vec2,
  to: Vec2,
  radius: number,
  options: PathOptions = {},
): Path | undefined {
  if (!isInside(grid, from.x, from.y) || !isInside(grid, to.x, to.y)) return undefined;
  const [start, goal] = [tileAt(grid, from), tileAt(grid, to)];
  if (grid.solid[start] === 1) return undefined;
  if (isBlocked(grid, Math.floor(to.x), Math.floor(to.y), options)) return undefined;
  const { cost, parent } = search(grid, start, goal, options);
  const total = cost[goal] ?? Infinity;
  if (total === Infinity) return undefined;

  const tiles: number[] = [];
  for (let tile = goal; tile !== start; tile = parent[tile] ?? start) tiles.unshift(tile);
  const centers = tiles.map((tile) => centerOf(grid, tile));
  // Straightens over plain ground only, so detours around water and thorns stay.
  const isPlain = (tile: number) =>
    grid.shallow[tile] !== 1 &&
    grid.thorns[tile] !== 1 &&
    (options.foreign === true || grid.foreign[tile] !== 1);
  const points: Vec2[] = [];
  let last = from;
  centers.forEach((center, index) => {
    const next = centers[index + 1];
    if (next && isLineClear(grid, last, next, radius, isPlain)) return;
    points.push(center);
    last = center;
  });
  if (points.length === 0) points.push(centerOf(grid, goal));
  return { points, cost: total };
}

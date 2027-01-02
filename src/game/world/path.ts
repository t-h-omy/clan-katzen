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

/** The eight neighbours of a tile, row by row. */
const NEAR_X = [-1, 0, 1, -1, 1, -1, 0, 1] as const;
const NEAR_Y = [-1, -1, -1, 0, 0, 1, 1, 1] as const;

/** Shallow water slows to 0.65. Thorns are crossed only when nothing else is left. */
function stepCost(grid: Grid, tile: number, isDiagonal: boolean): number {
  if (grid.thorns[tile] === 1) return isDiagonal ? 840 : 600;
  if (grid.shallow[tile] === 1) return isDiagonal ? 22 : 15;
  return isDiagonal ? DIAGONAL : STRAIGHT;
}

/** More tiles than any zone has. */
const TILES = 2 ** 16;

/** Smallest estimate first, then smallest tile index. One number holds both, a pair is slower. */
class Queue {
  private readonly keys: number[] = [];

  push(estimate: number, tile: number): void {
    const { keys } = this;
    const key = estimate * TILES + tile;
    let at = keys.length;
    while (at > 0) {
      const parent = (at - 1) >> 1;
      const above = keys[parent] ?? 0;
      if (above <= key) break;
      keys[at] = above;
      at = parent;
    }
    keys[at] = key;
  }
  pop(): number | undefined {
    const { keys } = this;
    const first = keys[0];
    const last = keys.pop();
    if (first === undefined || last === undefined) return undefined;
    const size = keys.length;
    let at = 0;
    for (let child = 1; child < size; child = at * 2 + 1) {
      let least = keys[child] ?? Infinity;
      const other = keys[child + 1] ?? Infinity;
      if (other < least) {
        least = other;
        child += 1;
      }
      if (least >= last) break;
      keys[at] = least;
      at = child;
    }
    if (size > 0) keys[at] = last;
    return first % TILES;
  }
}

const isBlocked = (grid: Grid, x: number, y: number, foreign: boolean) =>
  isSolid(grid, x, y) || (!foreign && grid.foreign[y * grid.width + x] === 1);

/**
 * Eight-neighbour search from a tile. Without a goal it fills the whole zone.
 * A tile centre always leaves room for a cat, and diagonals need both side tiles.
 */
function search(grid: Grid, start: number, goal: number | undefined, foreign: boolean) {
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
    for (let near = 0; near < NEAR_X.length; near += 1) {
      const dx = NEAR_X[near] ?? 0;
      const dy = NEAR_Y[near] ?? 0;
      if (isBlocked(grid, x + dx, y + dy, foreign)) continue;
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
export function costsFrom(
  grid: Grid,
  from: Vec2,
  { foreign = false }: PathOptions = {},
): Float64Array {
  return search(grid, tileAt(grid, from), undefined, foreign).cost;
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
  { foreign = false }: PathOptions = {},
): Path | undefined {
  if (!isInside(grid, from.x, from.y) || !isInside(grid, to.x, to.y)) return undefined;
  const [start, goal] = [tileAt(grid, from), tileAt(grid, to)];
  if (grid.solid[start] === 1) return undefined;
  if (isBlocked(grid, Math.floor(to.x), Math.floor(to.y), foreign)) return undefined;
  const { cost, parent } = search(grid, start, goal, foreign);
  const total = cost[goal] ?? Infinity;
  if (total === Infinity) return undefined;

  const tiles: number[] = [];
  for (let tile = goal; tile !== start; tile = parent[tile] ?? start) tiles.unshift(tile);
  const centers = tiles.map((tile) => centerOf(grid, tile));
  // Straightens over plain ground only, so detours around water and thorns stay.
  const isPlain = (tile: number) =>
    grid.shallow[tile] !== 1 && grid.thorns[tile] !== 1 && (foreign || grid.foreign[tile] !== 1);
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

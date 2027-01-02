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

/** The eight neighbours of a tile, row by row. The corners are the diagonal ones. */
const NEAR_X = [-1, 0, 1, -1, 1, -1, 0, 1] as const;
const NEAR_Y = [-1, -1, -1, 0, 0, 1, 1, 1] as const;
/** One bit for each corner. */
const CORNERS = 0b10100101;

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

/** What every search asks of each tile again and again. */
interface Net {
  /** One bit for each neighbour that a cat can step to. Diagonals need both side tiles. */
  ways: Uint8Array;
  /** Cost of the step onto a tile. */
  straight: Uint16Array;
  diagonal: Uint16Array;
}
/** A map never changes, so this is worked out once, without and with foreign land. */
const nets = new WeakMap<Grid, [own?: Net, all?: Net]>();

function netOf(grid: Grid, foreign: boolean): Net {
  const known = nets.get(grid) ?? [];
  nets.set(grid, known);
  return (known[foreign ? 1 : 0] ??= weave(grid, foreign));
}
function weave(grid: Grid, foreign: boolean): Net {
  const { width, height } = grid;
  const size = width * height;
  const net = {
    ways: new Uint8Array(size),
    straight: Uint16Array.from({ length: size }, (_, tile) => stepCost(grid, tile, false)),
    diagonal: Uint16Array.from({ length: size }, (_, tile) => stepCost(grid, tile, true)),
  };
  for (let tile = 0; tile < size; tile += 1) {
    const [x, y] = [tile % width, Math.floor(tile / width)];
    NEAR_X.forEach((dx, near) => {
      const dy = NEAR_Y[near] ?? 0;
      if (isBlocked(grid, x + dx, y + dy, foreign)) return;
      const isDiagonal = dx !== 0 && dy !== 0;
      if (isDiagonal && (isSolid(grid, x + dx, y) || isSolid(grid, x, y + dy))) return;
      net.ways[tile] = (net.ways[tile] ?? 0) | (1 << near);
    });
  }
  return net;
}
/** Gets a map ready, so that the first search takes no longer than all others. */
export function prepareSearch(grid: Grid): void {
  netOf(grid, false);
  netOf(grid, true);
}

/**
 * Eight-neighbour search from a tile to another one. A tile centre always leaves room for a cat.
 */
function search(grid: Grid, start: number, goal: number, foreign: boolean) {
  const { width, height } = grid;
  const { ways, straight, diagonal } = netOf(grid, foreign);
  const cost = new Float64Array(width * height).fill(Infinity);
  const parent = new Int32Array(width * height).fill(-1);
  const isDone = new Uint8Array(width * height);
  const estimate = (tile: number) => {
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
    const open = ways[tile] ?? 0;
    const base = cost[tile] ?? Infinity;
    for (let near = 0; near < NEAR_X.length; near += 1) {
      if ((open & (1 << near)) === 0) continue;
      const dx = NEAR_X[near] ?? 0;
      const dy = NEAR_Y[near] ?? 0;
      const next = tile + dy * width + dx;
      const total = base + ((dx !== 0 && dy !== 0 ? diagonal : straight)[next] ?? 0);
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

/** More than the longest single step costs. */
const SPAN = 1024;
/** Tiles by their cost. Empty between two searches, so that nobody has to make it anew. */
const waiting = Array.from({ length: SPAN }, (): number[] => []);

/** Cost from a point to every tile. Infinity where no path leads. */
export const costsFrom = (grid: Grid, from: Vec2, options: PathOptions = {}): Float64Array =>
  flood(grid, from, options, false);
/** The other way around: cost from every tile to a point. Water and thorns make a difference. */
export const costsTo = (grid: Grid, to: Vec2, options: PathOptions = {}): Float64Array =>
  flood(grid, to, options, true);

/**
 * Only the costs matter here and not the way, so tiles of the same cost wait together instead of
 * in order.
 */
function flood(
  grid: Grid,
  from: Vec2,
  { foreign = false }: PathOptions,
  isBackwards: boolean,
): Float64Array {
  const { width, height } = grid;
  const { ways, straight, diagonal } = netOf(grid, foreign);
  const cost = new Float64Array(width * height).fill(Infinity);
  const steps = NEAR_X.map((dx, near) => (NEAR_Y[near] ?? 0) * width + dx);
  const start = tileAt(grid, from);
  cost[start] = 0;
  waiting[0]?.push(start);
  let left = 1;
  for (let base = 0; left > 0; base += 1) {
    const tiles = waiting[base % SPAN] ?? [];
    for (const tile of tiles) {
      left -= 1;
      // A shorter way has been found since.
      if (cost[tile] !== base) continue;
      const open = ways[tile] ?? 0;
      for (let near = 0; near < steps.length; near += 1) {
        if ((open & (1 << near)) === 0) continue;
        const next = tile + (steps[near] ?? 0);
        const onto = isBackwards ? tile : next;
        const total = base + (((CORNERS >> near) & 1 ? diagonal : straight)[onto] ?? 0);
        if (total >= (cost[next] ?? 0)) continue;
        cost[next] = total;
        waiting[total % SPAN]?.push(next);
        left += 1;
      }
    }
    tiles.length = 0;
  }
  return cost;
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

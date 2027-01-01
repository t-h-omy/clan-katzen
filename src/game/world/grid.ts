import type { ZoneDef } from '../core/content.ts';
import type { Vec2, ZoneId } from '../core/state.ts';
import { DETAIL_RULES, DETAILS, GROUNDS } from '../core/terrain.ts';

/** Prey fits through every gap that a cat fits through. */
export const PREY_RADIUS = 0.2;

/** Compiled layers of one zone. Tiles are numbered row by row. */
export interface Grid {
  zone: ZoneId;
  width: number;
  height: number;
  /** One byte per tile, 0 or 1. The edge of the map is solid outside. */
  solid: Uint8Array;
  shallow: Uint8Array;
  thorns: Uint8Array;
  foreign: Uint8Array;
  cover: Uint8Array;
  canopy: Uint8Array;
}

export function compileGrid({ id, width, height, map, foreign }: ZoneDef): Grid {
  const layer = (test: (tile: number) => boolean | undefined) =>
    Uint8Array.from({ length: width * height }, (_, tile) => (test(tile) ? 1 : 0));
  const groundAt = (tile: number) => GROUNDS[map.ground[tile] ?? 0];
  const detailAt = (tile: number) => DETAILS[map.detail[tile] ?? 0] ?? 'none';
  const ruleAt = (tile: number) => DETAIL_RULES[detailAt(tile)];
  return {
    zone: id,
    width,
    height,
    solid: layer((tile) => ruleAt(tile).solid ?? groundAt(tile) === 'deep'),
    shallow: layer((tile) => groundAt(tile) === 'shallow'),
    thorns: layer((tile) => detailAt(tile) === 'thorns'),
    foreign: layer((tile) => {
      if (!foreign) return false;
      const [x, y] = [(tile % width) - foreign.x, Math.floor(tile / width) - foreign.y];
      return x >= 0 && y >= 0 && x < foreign.width && y < foreign.height;
    }),
    cover: layer((tile) => ruleAt(tile).cover),
    canopy: layer((tile) => ruleAt(tile).canopy),
  };
}

export function isInside({ width, height }: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < width && y < height;
}
/** Tile below a point that lies inside the map. */
export function tileAt({ width }: Grid, { x, y }: Vec2): number {
  return Math.floor(y) * width + Math.floor(x);
}
export function centerOf({ width }: Grid, tile: number): Vec2 {
  return { x: (tile % width) + 0.5, y: Math.floor(tile / width) + 0.5 };
}
export function isSolid(grid: Grid, x: number, y: number): boolean {
  return !isInside(grid, x, y) || grid.solid[y * grid.width + x] === 1;
}

/** The nearest shallow water around this point, apart from the tile with the point itself. */
export function waterNear(grid: Grid, from: Vec2, within: number): Vec2 | undefined {
  let nearest: { pos: Vec2; distance: number } | undefined;
  for (let y = Math.floor(from.y - within); y <= from.y + within; y += 1) {
    for (let x = Math.floor(from.x - within); x <= from.x + within; x += 1) {
      const tile = y * grid.width + x;
      if (!isInside(grid, x, y) || grid.shallow[tile] !== 1 || tile === tileAt(grid, from)) {
        continue;
      }
      const pos = centerOf(grid, tile);
      const distance = (pos.x - from.x) ** 2 + (pos.y - from.y) ** 2;
      if (distance < (nearest?.distance ?? within * within)) nearest = { pos, distance };
    }
  }
  return nearest?.pos;
}

/** Contact is allowed, overlap is not. Covers the rounding of saved positions. */
export const CONTACT = 1e-4;

/** True when a circle at this point touches no solid tile. */
export function fits(grid: Grid, { x, y }: Vec2, radius: number): boolean {
  if (!isInside(grid, x, y)) return false;
  const reach = Math.max(0, radius - CONTACT);
  for (let row = Math.floor(y - reach); row <= Math.floor(y + reach); row += 1) {
    for (let column = Math.floor(x - reach); column <= Math.floor(x + reach); column += 1) {
      if (!isSolid(grid, column, row)) continue;
      const dx = x - Math.min(Math.max(x, column), column + 1);
      const dy = y - Math.min(Math.max(y, row), row + 1);
      if (dx * dx + dy * dy < reach * reach) return false;
      if (dx === 0 && dy === 0) return false;
    }
  }
  return true;
}

/** FNV-1a over all layers that affect movement. */
export function navHash({ width, height, solid, shallow, thorns, foreign }: Grid): string {
  let hash = 0x811c9dc5;
  const add = (byte: number) => {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  };
  add(width);
  add(height);
  for (const layer of [solid, shallow, thorns, foreign]) layer.forEach(add);
  return hash.toString(16).padStart(8, '0');
}

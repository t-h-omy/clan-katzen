import type { MarkerDef } from '../core/content.ts';
import type { GameState, Position, Vec2 } from '../core/state.ts';
import type { Grid } from './grid.ts';
import { centerOf, fits, tileAt } from './grid.ts';
import type { World } from './world.ts';
import { clone } from '../core/clone.ts';

/** Room to stand, and a way out of there. */
export function isLegal(world: World, pos: Position, radius: number): boolean {
  const grid = world.grids[pos.zone];
  return fits(grid, pos, radius) && world.reachable(pos.zone)[tileAt(grid, pos)] === 1;
}

/** Nearest open tile by rings of steps, smallest index first. Never foreign land or thorns. */
export function nearestLegal(world: World, pos: Position): Vec2 | undefined {
  const grid: Grid = world.grids[pos.zone];
  const reachable = world.reachable(pos.zone);
  const { width, height } = grid;
  const start = tileAt(grid, pos);
  const seen = new Set([start]);
  let ring = [start];
  while (ring.length > 0) {
    const legal = ring.filter(
      (tile) => reachable[tile] === 1 && grid.foreign[tile] !== 1 && grid.thorns[tile] !== 1,
    );
    if (legal.length > 0) return centerOf(grid, Math.min(...legal));
    const next: number[] = [];
    for (const tile of ring) {
      const x = tile % width;
      const neighbours = [
        tile >= width ? tile - width : -1,
        x > 0 ? tile - 1 : -1,
        x < width - 1 ? tile + 1 : -1,
        tile < width * (height - 1) ? tile + width : -1,
      ];
      for (const neighbour of neighbours) {
        if (neighbour < 0 || seen.has(neighbour)) continue;
        seen.add(neighbour);
        next.push(neighbour);
      }
    }
    ring = next;
  }
  return undefined;
}

export interface Recovery {
  state: GameState;
  /** One line per moved thing. */
  corrections: string[];
  /** Things without any legal point. */
  problems: string[];
}

/**
 * Checks every position against the current maps. Returns a changed copy when
 * something stands inside an obstacle, for example after a map update.
 */
export function recoverPositions(
  original: GameState,
  world: World,
  markers: readonly MarkerDef[],
  radius: number,
): Recovery {
  const state = clone(original);
  const corrections: string[] = [];
  const problems: string[] = [];
  const place = (path: string, pos: Position, target: Vec2) => {
    corrections.push(`${path}: ${pos.zone} ${pos.x},${pos.y} -> ${target.x},${target.y}`);
    pos.x = target.x;
    pos.y = target.y;
  };
  const settle = (path: string, pos: Position) => {
    if (isLegal(world, pos, radius)) return;
    const target = nearestLegal(world, pos);
    if (target) place(path, pos, target);
    else problems.push(`${path}: no legal point in ${pos.zone}`);
  };

  settle('player.pos', state.player.pos);
  for (const [id, { pos }] of Object.entries(state.npcs)) settle(`npcs.${id}.pos`, pos);
  for (const [zone, { ground }] of Object.entries(state.world.zones)) {
    ground.forEach(({ pos }, index) => {
      settle(`world.zones.${zone}.ground.${index}.pos`, pos);
    });
  }
  // Markers stand where the catalog puts them.
  for (const [id, { pos }] of Object.entries(state.markers)) {
    const def = markers.find((marker) => marker.id === id);
    if (def?.zone !== pos.zone) problems.push(`markers.${id}.pos: wrong zone`);
    else if (def.x !== pos.x || def.y !== pos.y) place(`markers.${id}.pos`, pos, def);
  }
  return { state, corrections, problems };
}

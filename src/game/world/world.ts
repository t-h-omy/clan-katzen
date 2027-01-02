import type { ContentPack, PortalDef } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import type { Position, ZoneId } from '../core/state.ts';
import type { Grid } from './grid.ts';
import { compileGrid, tileAt } from './grid.ts';
import { costsFrom, prepareSearch, STRAIGHT } from './path.ts';
import { exitOf, seatsOf } from './portals.ts';

export interface World {
  grids: Readonly<Record<ZoneId, Grid>>;
  portals: readonly PortalDef[];
  /** Tiles a cat can walk to from the zone's entrances, one byte per tile. */
  reachable(zone: ZoneId): Uint8Array;
  /** Shortest route through the portals, or undefined. */
  route(from: Position, to: Position): Route | undefined;
  /** Works out the costs from all portals at once. Otherwise `route` does so when it needs them. */
  prepare(): void;
}
export interface Route {
  /** Portals to walk into, in order. Empty within one zone. */
  portals: Id[];
  /** Length in tiles of open ground, slower ground counted longer. */
  tiles: number;
}

/** Fixed for the whole session. Holds no game state. */
export function createWorld({ zones, portals }: Pick<ContentPack, 'zones' | 'portals'>): World {
  const grids = Object.fromEntries(zones.map((zone) => [zone.id, compileGrid(zone)])) as Record<
    ZoneId,
    Grid
  >;
  const fields = new Map<Id, Float64Array>();
  /** Costs from where a cat arrives through this portal. */
  const arrival = (portal: PortalDef) => {
    const grid = grids[portal.zone];
    const field = fields.get(portal.id) ?? costsFrom(grid, seatsOf(portal, grid)[0]);
    fields.set(portal.id, field);
    return field;
  };
  let last: { zone: ZoneId; tile: number; costs: Float64Array } | undefined;
  /** Costs from here. Kept, because the way to a place is asked for each spot beside it. */
  const departure = (from: Position) => {
    const { zone } = from;
    const grid = grids[zone];
    const tile = tileAt(grid, from);
    if (last?.zone !== zone || last.tile !== tile) {
      // Whoever already stands on foreign land has to cross it to get out.
      const foreign = grid.foreign[tile] === 1;
      // Right after a passage the costs are known, and much else has to be done there.
      const passage = portals.find(
        (portal) => portal.zone === zone && tileAt(grid, seatsOf(portal, grid)[0]) === tile,
      );
      const costs = passage && !foreign ? arrival(passage) : costsFrom(grid, from, { foreign });
      last = { zone, tile, costs };
    }
    return last.costs;
  };
  const reachableTiles = new Map<ZoneId, Uint8Array>();

  return {
    grids,
    portals,

    reachable(zone) {
      const known = reachableTiles.get(zone);
      if (known) return known;
      const grid = grids[zone];
      const result = new Uint8Array(grid.width * grid.height);
      const entrance = portals.find((portal) => portal.zone === zone);
      if (entrance) {
        const costs = costsFrom(grid, seatsOf(entrance, grid)[0], { foreign: true });
        costs.forEach((cost, tile) => (result[tile] = cost < Infinity ? 1 : 0));
      }
      reachableTiles.set(zone, result);
      return result;
    },

    prepare() {
      Object.values(grids).forEach(prepareSearch);
      portals.forEach(arrival);
    },

    route(from, to) {
      const goal = tileAt(grids[to.zone], to);
      const start = departure(from);
      let best = {
        cost: from.zone === to.zone ? (start[goal] ?? Infinity) : Infinity,
        portals: [] as Id[],
      };
      // Dijkstra over portal exits. A list is enough for 28 of them.
      const open = new Map<Id, { cost: number; portals: Id[] }>();
      const done = new Set<Id>();
      const relax = (zone: ZoneId, costs: Float64Array, base: number, trail: Id[]) => {
        for (const portal of portals) {
          if (portal.zone !== zone || done.has(portal.id)) continue;
          const grid = grids[zone];
          const cost = base + (costs[tileAt(grid, exitOf(portal, grid))] ?? Infinity);
          if (cost < (open.get(portal.id)?.cost ?? Infinity)) {
            open.set(portal.id, { cost, portals: [...trail, portal.id] });
          }
        }
      };
      relax(from.zone, start, 0, []);
      while (open.size > 0) {
        const [id, step] = [...open].reduce((a, b) =>
          b[1].cost < a[1].cost || (b[1].cost === a[1].cost && b[0] < a[0]) ? b : a,
        );
        open.delete(id);
        done.add(id);
        if (step.cost >= best.cost) break;
        const landing = portals.find((portal) => portal.to === id);
        if (!landing) continue;
        const costs = arrival(landing);
        if (landing.zone === to.zone) {
          const cost = step.cost + (costs[goal] ?? Infinity);
          if (cost < best.cost) best = { cost, portals: step.portals };
        }
        relax(landing.zone, costs, step.cost, step.portals);
      }
      return best.cost < Infinity
        ? { portals: best.portals, tiles: best.cost / STRAIGHT }
        : undefined;
    },
  };
}

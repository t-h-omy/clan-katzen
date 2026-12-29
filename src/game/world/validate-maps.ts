import type { ContentPack, Place, PortalDef } from '../core/content.ts';
import { SIDES } from '../core/content.ts';
import type { Vec2 } from '../core/state.ts';
import type { Grid } from './grid.ts';
import { centerOf, fits, navHash, tileAt } from './grid.ts';
import { costsFrom } from './path.ts';
import { seatsOf } from './portals.ts';
import { canSpawn } from './visibility.ts';
import type { World } from './world.ts';

type Maps = Pick<
  ContentPack,
  'zones' | 'portals' | 'pois' | 'sockets' | 'markers' | 'herbSpots' | 'spawns'
>;
export interface MapLimits {
  /** Radius of a cat. */
  radius: number;
  /** How far a cat reaches. */
  reach: number;
}
/** GDD §3.1. */
const FOREIGN_DEPTH = 6;
const MIN_WIDTH = 3;

const lengthOf = ({ side }: PortalDef, { width, height }: Grid) =>
  side === 'north' || side === 'south' ? width : height;

/** Reachable tile centres from which a cat touches the point. */
export function standsAt(world: World, { zone, x, y }: Place, reach: number): Vec2[] {
  const grid = world.grids[zone];
  const result: Vec2[] = [];
  world.reachable(zone).forEach((isReachable, tile) => {
    if (isReachable !== 1) return;
    const center = centerOf(grid, tile);
    if ((center.x - x) ** 2 + (center.y - y) ** 2 <= reach ** 2) result.push(center);
  });
  return result;
}

/** Lists everything on the maps that would strand a cat or break a rule of the world. */
export function validateMaps(pack: Maps, world: World, { radius, reach }: MapLimits): string[] {
  const problems: string[] = [];
  const report = (path: string, message: string) => problems.push(`${path}: ${message}`);
  const canStand = (zone: Place['zone'], at: Vec2) =>
    fits(world.grids[zone], at, radius) &&
    world.reachable(zone)[tileAt(world.grids[zone], at)] === 1;

  for (const portal of pack.portals) {
    const { id, zone, to, side, offset, width } = portal;
    const path = `portal:${id}`;
    const grid = world.grids[zone];
    const target = pack.portals.find((other) => other.id === to);
    if (width < MIN_WIDTH) report(path, `only ${width} tiles wide`);
    if (offset < 0 || offset + width > lengthOf(portal, grid)) {
      report(path, 'reaches past its side');
      continue;
    }
    if (target) {
      if (target.side !== SIDES[(SIDES.indexOf(side) + 2) % 4]) report(path, 'does not face back');
      if (target.width !== width) report(path, 'differs in width');
      if (!pack.zones.find((def) => def.id === zone)?.edges.includes(target.zone)) {
        report(path, `no edge to ${target.zone}`);
      }
    }
    for (const other of pack.portals) {
      if (other.id <= id || other.zone !== zone || other.side !== side) continue;
      if (offset < other.offset + other.width && other.offset < offset + width) {
        report(path, `overlaps ${other.id}`);
      }
    }
    seatsOf(portal, grid).forEach((seat, index) => {
      if (!canStand(zone, seat)) report(path, `seat ${index} is blocked`);
    });
  }

  for (const zone of pack.zones) {
    const path = `zone:${zone.id}`;
    const grid = world.grids[zone.id];
    const size = grid.width * grid.height;
    if (zone.map.ground.length !== size || zone.map.detail.length !== size) {
      report(path, 'layers differ from its size');
    }
    const hash = navHash(grid);
    if (hash !== zone.navHash) report(path, `nav hash is ${hash}, not ${zone.navHash || 'set'}`);

    for (const edge of zone.edges) {
      const isLinked = pack.portals.some(
        (portal) =>
          portal.zone === zone.id &&
          pack.portals.find((other) => other.id === portal.to)?.zone === edge,
      );
      if (!isLinked) report(path, `no portal to ${edge}`);
    }

    // Thorns hurt, so there is always a way around them.
    const entrance = pack.portals.find((portal) => portal.zone === zone.id);
    if (entrance) {
      const solid = grid.solid.map((value, tile) => (grid.thorns[tile] === 1 ? 1 : value));
      const around = costsFrom({ ...grid, solid }, seatsOf(entrance, grid)[0], { foreign: true });
      const isTrapped = world
        .reachable(zone.id)
        .some((value, tile) => value === 1 && grid.thorns[tile] !== 1 && around[tile] === Infinity);
      if (isTrapped) report(path, 'thorns without a way around');
    }

    const spawns = pack.spawns.filter((spawn) => spawn.zone === zone.id);
    if (zone.foreign) {
      const { clan, width, height } = zone.foreign;
      if (Math.min(width, height) > FOREIGN_DEPTH) report(path, 'foreign land is too deep');
      if (!spawns.some((spawn) => spawn.clan === clan && spawn.tags.includes('patrol'))) {
        report(path, `no patrol spawn of ${clan}`);
      }
    }
    // Wherever the player stands, prey can appear out of sight.
    if (zone.preyCap > 0) {
      const species = new Set(
        spawns.flatMap(({ tags }) =>
          tags.filter((tag) => !['patrol', 'fox', 'badger'].includes(tag)),
        ),
      );
      if (species.size === 0) report(path, 'no prey spawns');
      for (const kind of species) {
        const points = spawns.filter(({ tags }) => tags.includes(kind));
        const exposed = world
          .reachable(zone.id)
          .findIndex(
            (value, tile) =>
              value === 1 && !points.some((point) => canSpawn(grid, centerOf(grid, tile), point)),
          );
        if (exposed >= 0) {
          const { x, y } = centerOf(grid, exposed);
          report(path, `no unseen spawn for ${kind} from ${x},${y}`);
        }
      }
    }
  }

  for (const family of ['pois', 'sockets', 'markers', 'herbSpots', 'spawns'] as const) {
    for (const place of pack[family]) {
      if (standsAt(world, place, reach).length === 0)
        report(`${family}:${place.id}`, 'unreachable');
    }
  }
  // POIs may be a rock or a trunk. On everything else a cat has to stand.
  for (const family of ['sockets', 'markers', 'herbSpots', 'spawns'] as const) {
    for (const place of pack[family]) {
      if (!canStand(place.zone, place)) report(`${family}:${place.id}`, 'blocked');
    }
  }
  const taken = new Set<string>();
  for (const { id, zone, x, y } of pack.herbSpots) {
    const grid = world.grids[zone];
    const tile = tileAt(grid, { x, y });
    if (taken.has(`${zone}/${tile}`)) report(`herbSpots:${id}`, 'shares its tile');
    taken.add(`${zone}/${tile}`);
    if (grid.shallow[tile] === 1) report(`herbSpots:${id}`, 'stands in water');
    if (grid.foreign[tile] === 1) report(`herbSpots:${id}`, 'stands on foreign land');
  }
  for (const { id, zone, x, y, clan } of pack.spawns) {
    const grid = world.grids[zone];
    const owner = pack.zones.find((def) => def.id === zone)?.foreign?.clan;
    const expected = grid.foreign[tileAt(grid, { x, y })] === 1 ? owner : 'thunder';
    if (clan !== expected) report(`spawns:${id}`, `stands on land of ${expected}`);
  }
  for (const { id, zone, x, y, clan } of pack.markers) {
    const def = pack.zones.find((candidate) => candidate.id === zone);
    const grid = world.grids[zone];
    if (def?.foreign?.clan !== clan) report(`markers:${id}`, `no border with ${clan}`);
    if (grid.foreign[tileAt(grid, { x, y })] === 1) report(`markers:${id}`, 'on foreign land');
  }
  return problems;
}

import { describe, expect, it, vi } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import type { ZoneDef } from '../../src/game/core/content.ts';
import type { PlayerAction, Position, Vec2, ZoneId } from '../../src/game/core/state.ts';
import { DETAILS, GROUNDS } from '../../src/game/core/terrain.ts';
import type { Detail, Ground } from '../../src/game/core/terrain.ts';
import type { Grid } from '../../src/game/world/grid.ts';
import {
  centerOf,
  compileGrid,
  fits,
  isSolid,
  tileAt,
  waterNear,
} from '../../src/game/world/grid.ts';
import { costsFrom, costsTo, findPath, isLineClear } from '../../src/game/world/path.ts';
import { exitOf, isInTrigger, isLeaving, NORMALS, seatsOf } from '../../src/game/world/portals.ts';
import { recoverPositions } from '../../src/game/world/recover.ts';
import { sweepCircle } from '../../src/game/world/sweep.ts';
import { standsAt, validateMaps } from '../../src/game/world/validate-maps.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { sliceGame } from '../fixtures/game.ts';
import { mouseAt, pointOf } from '../fixtures/hunt.ts';

const { radius, interactionRange: reach, walk, sprint } = balance.movement;
const world = createWorld(content);
const start: Position = { ...sliceGame().player.pos };
const distance = (a: Vec2, b: Vec2) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
const socket = (id: string) => {
  const found = [...content.pois, ...content.sockets].find((place) => place.id === id);
  if (!found) throw new Error(`no socket ${id}`);
  return found;
};
/** Seconds at walking speed. Water is part of the length. */
const seconds = (to: Position) => (world.route(start, to)?.tiles ?? Infinity) / walk;

/** `#` rock, `~` shallow, `t` thorns. */
function sketchZone(...rows: string[]): ZoneDef {
  const width = rows[0]?.length ?? 0;
  const tiles = rows.join('');
  const ground = (name: Ground) => GROUNDS.indexOf(name);
  const detail = (name: Detail) => DETAILS.indexOf(name);
  return {
    id: 'camp',
    labelKey: '',
    width,
    height: rows.length,
    preyCap: 0,
    edges: [],
    packId: '',
    navHash: '',
    map: {
      ground: Uint8Array.from(tiles, (tile) => ground(tile === '~' ? 'shallow' : 'grass')),
      detail: Uint8Array.from(tiles, (tile) =>
        detail(tile === '#' ? 'rock' : tile === 't' ? 'thorns' : 'none'),
      ),
    },
  };
}
const sketch = (...rows: string[]) => compileGrid(sketchZone(...rows));

interface Spot {
  tile: number;
  cost: number;
  estimate: number;
  parent: Spot | undefined;
}
/**
 * The search as the architecture describes it, with a plain list: the smallest estimate comes next,
 * of equal ones the smallest tile. Without a goal it looks at the whole zone.
 */
function searchByHand(grid: Grid, start: number, foreign: boolean, goal?: number) {
  const spots = new Map<number, Spot>();
  const open = new Set<Spot>();
  const toGoal = (tile: number) => {
    if (goal === undefined) return 0;
    const [from, to] = [centerOf(grid, tile), centerOf(grid, goal)];
    const [dx, dy] = [Math.abs(from.x - to.x), Math.abs(from.y - to.y)];
    return 10 * Math.max(dx, dy) + 4 * Math.min(dx, dy);
  };
  const stepOnto = (tile: number, isDiagonal: boolean) => {
    if (grid.thorns[tile] === 1) return isDiagonal ? 840 : 600;
    if (grid.shallow[tile] === 1) return isDiagonal ? 22 : 15;
    return isDiagonal ? 14 : 10;
  };
  const reached = (tile: number, cost: number, parent?: Spot) => {
    const known = spots.get(tile);
    if (!known || cost < known.cost) {
      const spot = { tile, cost, estimate: cost + toGoal(tile), parent };
      if (known) open.delete(known);
      spots.set(tile, spot);
      open.add(spot);
    } else if (cost === known.cost && parent && known.parent && parent.tile < known.parent.tile) {
      known.parent = parent;
    }
  };
  const comesNext = () => {
    let first: Spot | undefined;
    for (const spot of open) {
      const order = first ? spot.estimate - first.estimate || spot.tile - first.tile : -1;
      if (order < 0) first = spot;
    }
    return first;
  };
  reached(start, 0);
  for (let spot = comesNext(); spot && spot.tile !== goal; spot = comesNext()) {
    open.delete(spot);
    const [x, y] = [spot.tile % grid.width, Math.floor(spot.tile / grid.width)];
    for (const dy of [-1, 0, 1]) {
      for (const dx of [-1, 0, 1]) {
        const corners = [
          [x + dx, y + dy],
          [x + dx, y],
          [x, y + dy],
        ] as const;
        const tile = spot.tile + dy * grid.width + dx;
        if (corners.some(([column, row]) => isSolid(grid, column, row))) continue;
        if (!foreign && grid.foreign[tile] === 1) continue;
        reached(tile, spot.cost + stepOnto(tile, dx !== 0 && dy !== 0), spot);
      }
    }
  }
  const way: number[] = [];
  for (let at = spots.get(goal ?? -1); at?.parent; at = at.parent) way.unshift(at.tile);
  return { way, costs: Array.from(grid.solid, (_, tile) => spots.get(tile)?.cost ?? Infinity) };
}

describe('grid and paths', () => {
  it('never cuts a corner', () => {
    const grid = sketch('.#.', '...', '...');
    const path = findPath(grid, { x: 0.5, y: 0.5 }, { x: 2.5, y: 0.5 }, radius);
    expect(path?.cost).toBe(40);
    expect(findPath(sketch('.#', '#.'), { x: 0.5, y: 0.5 }, { x: 1.5, y: 1.5 }, radius)).toBe(
      undefined,
    );
  });

  it('prefers a detour over thorns and crosses them only when nothing else is left', () => {
    const from = { x: 0.5, y: 0.5 };
    const to = { x: 4.5, y: 0.5 };
    expect(findPath(sketch('..t..', '.....', '.....'), from, to, radius)?.cost).toBeLessThan(100);
    expect(findPath(sketch('..t..'), from, to, radius)?.cost).toBe(630);
  });

  it('crosses foreign land only from within', () => {
    const foreign = { clan: 'wind', x: 1, y: 0, width: 3, height: 2 } as const;
    const zones = [{ ...sketchZone('.....', '.....', '.....'), foreign }];
    const field = createWorld({ zones, portals: [] });
    const to: Position = { zone: 'camp', x: 4.5, y: 0.5 };
    expect(field.route({ ...to, x: 0.5 }, to)?.tiles).toBeGreaterThan(5);
    expect(field.route({ ...to, x: 1.5 }, to)?.tiles).toBe(3);
    const costs = [undefined, { foreign: false }, { foreign: true }].map(
      (options) => findPath(field.grids.camp, { x: 0.5, y: 0.5 }, to, radius, options)?.cost,
    );
    expect(costs).toEqual([68, 68, 40]);
  });

  it('takes the shortest way on every map, of equal ones always the same', () => {
    for (const [zone, grid] of Object.entries(world.grids)) {
      const [portal] = content.portals.filter((entry) => entry.zone === zone);
      if (!portal) throw new Error(`no way into ${zone}`);
      const [from] = seatsOf(portal, grid);
      const tile = tileAt(grid, from);
      for (const foreign of [false, true]) {
        const options = foreign ? { foreign } : undefined;
        const { costs } = searchByHand(grid, tile, foreign);
        expect([...costsFrom(grid, from, options)], zone).toEqual(costs);
        for (let goal = 250; goal < costs.length; goal += 499) {
          // For such a wide cat no way can be straightened, so every tile of it shows.
          const found = findPath(grid, from, centerOf(grid, goal), grid.width, options);
          const tiles = found?.points.map((point) => tileAt(grid, point)) ?? [];
          const { way } = searchByHand(grid, tile, foreign, goal);
          expect(tiles, `${zone} ${String(goal)}`).toEqual(way);
        }
      }
    }
  });

  it('knows what it costs to get somewhere from everywhere, also through water and thorns', () => {
    const steps = { dry: 0, slow: 0 };
    for (const [zone, grid] of Object.entries(world.grids)) {
      const portal = content.portals.find((entry) => entry.zone === zone);
      if (!portal) throw new Error(`no way into ${zone}`);
      const to = exitOf(portal, grid);
      const costs = costsTo(grid, to);
      for (let tile = 0; tile < costs.length; tile += 1) {
        const isSlow = grid.shallow[tile] === 1 || grid.thorns[tile] === 1;
        if (tile % (isSlow ? 31 : 263) !== 0) continue;
        if (grid.solid[tile] === 1 || grid.foreign[tile] === 1) continue;
        const there = costsFrom(grid, centerOf(grid, tile))[tileAt(grid, to)];
        expect(costs[tile], `${zone} ${String(tile)}`).toBe(there);
        steps[isSlow ? 'slow' : 'dry'] += 1;
      }
    }
    expect(steps.dry).toBeGreaterThan(100);
    expect(steps.slow).toBeGreaterThan(5);
  });

  it('lets a circle touch a wall but not overlap it', () => {
    const grid = sketch('.#', '..');
    expect(fits(grid, { x: 1 - radius, y: 0.5 }, radius)).toBe(true);
    expect(fits(grid, { x: 1 - radius + 0.01, y: 0.5 }, radius)).toBe(false);
    expect(fits(grid, { x: 0.1, y: 0.5 }, radius)).toBe(false);
  });
});

describe('MAP-02 authored maps', () => {
  it('passes every map rule', () => {
    expect(validateMaps(content, world, { radius, reach })).toEqual([]);
  });

  it('reports a wall across a portal, a lost herb and a changed map', () => {
    const zones = structuredClone(content.zones);
    const sand = zones.find(({ id }) => id === 'sand');
    if (!sand) throw new Error('no sand');
    for (let y = 0; y < sand.height; y += 1) {
      sand.map.detail[y * sand.width + 60] = DETAILS.indexOf('rock');
    }
    const herbSpots = [{ id: 'lost', herb: 'yarrow' as const, zone: 'sand' as const, x: 8, y: 41 }];
    const pack = { ...content, zones, herbSpots };
    const problems = validateMaps(pack, createWorld(pack), { radius, reach }).join('\n');
    expect(problems).toContain('portal:sand-camp: seat 0 is blocked');
    expect(problems).toContain('herbSpots:lost: unreachable');
    expect(problems).toContain('zone:sand: nav hash');
  });

  it('leads from the camp to every place with room for the whole cat', () => {
    const places = [
      ...content.pois,
      ...content.sockets,
      ...content.markers,
      ...content.herbSpots,
      ...content.spawns.filter(({ clan }) => clan === 'thunder'),
    ];
    for (const place of places) {
      const stands = standsAt(world, place, reach).filter((point) => {
        const grid = world.grids[place.zone];
        return grid.foreign[tileAt(grid, point)] !== 1;
      });
      const best = stands.find((point) => world.route(start, { zone: place.zone, ...point }));
      expect(best, place.id).toBeDefined();
      if (!best) continue;
      const route = world.route(start, { zone: place.zone, ...best });
      // Walks the route zone by zone and checks each straight piece.
      let at = start;
      for (const id of [...(route?.portals ?? []), undefined]) {
        const portal = content.portals.find((candidate) => candidate.id === id);
        const grid = world.grids[at.zone];
        const goal = portal ? exitOf(portal, grid) : best;
        const path = findPath(grid, at, goal, radius);
        expect(path, `${place.id} in ${at.zone}`).toBeDefined();
        let last: Vec2 = at;
        for (const point of path?.points ?? []) {
          expect(isLineClear(grid, last, point, radius), `${place.id} in ${at.zone}`).toBe(true);
          last = point;
        }
        const landing = content.portals.find((candidate) => candidate.id === portal?.to);
        if (landing) {
          at = { zone: landing.zone, ...seatsOf(landing, world.grids[landing.zone])[0] };
        }
      }
    }
  });

  it('leads home from every depth of foreign land', () => {
    const home = { ...start };
    for (const { id: zone, foreign } of content.zones) {
      if (!foreign) continue;
      const grid = world.grids[zone];
      const deep: Position[] = [];
      world.reachable(zone).forEach((isReachable, tile) => {
        const at = { x: (tile % grid.width) + 0.5, y: Math.floor(tile / grid.width) + 0.5 };
        // Every seventh tile, which leaves out no row and no column of the strip.
        if (isReachable === 1 && grid.foreign[tile] === 1 && tile % 7 === 0)
          deep.push({ zone, ...at });
      });
      expect(deep.length, zone).toBeGreaterThan(20);
      const lost = deep.filter((from) => !world.route(from, home));
      expect(lost, zone).toEqual([]);
    }
  });

  it('answers for each start on its own, however often it is asked', () => {
    const goal = socket('highRock');
    const [stand] = standsAt(world, goal, reach);
    if (!stand) throw new Error('no place to stand');
    const to = { zone: goal.zone, ...stand };
    // The first two share the number of their tile in different zones.
    const starts: Position[] = [
      { zone: 'camp', x: 24.5, y: 20.5 },
      { zone: 'sand', x: 24.5, y: 15.5 },
      { zone: 'camp', x: 30.5, y: 20.5 },
      { zone: 'camp', x: 24.5, y: 20.5 },
    ];
    const [first, second] = starts.map(({ zone, ...at }) => tileAt(world.grids[zone], at));
    expect(first).toBe(second);
    const answers = starts.map((from) => createWorld(content).route(from, to));
    expect(new Set(answers.map((route) => route?.tiles)).size).toBe(3);
    expect(starts.map((from) => world.route(from, to))).toEqual(answers);
  });

  it('only has to look around the start once it is prepared, be it piece by piece', () => {
    const fresh = createWorld(content);
    let pieces = 1;
    while (fresh.prepareNext()) pieces += 1;
    expect(pieces).toBe(content.zones.length + 2 * content.portals.length);
    expect(fresh.prepareNext()).toBe(false);
    fresh.prepare();
    const searches = vi.spyOn(Float64Array.prototype, 'fill');
    const answers = content.sockets.map(({ zone, x, y }) => fresh.route(start, { zone, x, y }));
    expect(searches).toHaveBeenCalledTimes(1);
    // Hunters far away go home without any search.
    for (const { zone, x, y } of content.sockets) {
      if (zone !== start.zone) fresh.route({ zone, x, y }, start);
    }
    expect(searches).toHaveBeenCalledTimes(1);
    searches.mockRestore();
    expect(answers).toEqual(
      content.sockets.map(({ zone, x, y }) => world.route(start, { zone, x, y })),
    );
  });

  it('keeps the first hunt within 20 s and the farthest border within 65 s', () => {
    const arrivals = content.portals.filter(({ to }) => to.startsWith('camp-'));
    expect(arrivals.map(({ zone }) => zone).sort()).toEqual(['creek', 'oak', 'sand']);
    for (const portal of arrivals) {
      const [seat] = seatsOf(portal, world.grids[portal.zone]);
      expect(seconds({ zone: portal.zone, ...seat }), portal.id).toBeLessThanOrEqual(20);
    }
    for (const { id, zone, x, y } of content.markers) {
      expect(seconds({ zone, x, y }), id).toBeLessThanOrEqual(65);
    }
  });

  it('puts thorns with a way around into four zones', () => {
    const thorny = content.zones.filter(({ id }) => world.grids[id].thorns.includes(1));
    expect(thorny.map(({ id }) => id).sort()).toEqual(['oak', 'pine', 'shadow', 'wind']);
  });

  it('gives the first mouse five tiles of approach and a clear flight of six', () => {
    const grid = world.grids.sand;
    const [from, mouse, , end] = [
      'lessonStart',
      'lessonMouse1',
      'lessonMouse2',
      'lessonMouse3',
    ].map(socket);
    if (!from || !mouse || !end) throw new Error('lesson');
    expect(distance(from, mouse)).toBe(5);
    expect(distance(mouse, end)).toBe(6);
    expect(isLineClear(grid, from, end, radius)).toBe(true);
  });

  it('lures the badger over points four to seven tiles apart', () => {
    const lures = ['lure1', 'lure2', 'lure3'].map(socket);
    lures.slice(1).forEach((to, index) => {
      const from = lures[index];
      if (!from) return;
      expect(distance(from, to)).toBeGreaterThanOrEqual(4);
      expect(distance(from, to)).toBeLessThanOrEqual(7);
      expect(findPath(world.grids.pine, from, to, radius)?.cost).toBeLessThanOrEqual(90);
    });
  });

  it('leaves the fox den faster than the fox', () => {
    const den = content.spawns.find(({ zone, tags }) => zone === 'pine' && tags.length === 1);
    if (!den) throw new Error('no den');
    const grid = world.grids.pine;
    const warned = standsAt(world, den, 4);
    const costs = costsFrom(grid, den);
    const away = Math.max(...warned.map((point) => costs[tileAt(grid, point)] ?? Infinity));
    expect(away).toBeLessThan(Infinity);
    // From everywhere inside the warning circle an open way leads out.
    for (const point of warned) {
      const exits = standsAt(world, den, 9).filter((exit) => distance(exit, den) > 8);
      const path = exits
        .map((exit) => findPath(grid, point, exit, radius)?.cost ?? Infinity)
        .reduce((a, b) => Math.min(a, b));
      expect(path / 10 / sprint).toBeLessThanOrEqual(3);
    }
  });
});

describe('portals', () => {
  it('fires only when a cat walks out, never on arrival', () => {
    for (const portal of content.portals) {
      const grid = world.grids[portal.zone];
      const exit = exitOf(portal, grid);
      const outward = NORMALS[portal.side];
      const inward = { x: -outward.x, y: -outward.y };
      const [seat, ...followers] = seatsOf(portal, grid);
      for (const point of [seat, ...followers])
        expect(isInTrigger(portal, grid, point)).toBe(false);
      expect(isLeaving(portal, grid, seat, outward), portal.id).toBe(false);
      expect(isLeaving(portal, grid, exit, outward), portal.id).toBe(true);
      expect(isLeaving(portal, grid, exit, inward), portal.id).toBe(false);
      expect(isLineClear(grid, seat, exit, radius), portal.id).toBe(true);
    }
  });
});

describe('the nearest water', () => {
  const { creek, camp } = world.grids;
  const isWater = (grid: typeof creek, { x, y }: Vec2) =>
    grid.shallow[tileAt(grid, { x, y })] === 1;

  it('is the closest shallow tile, but never the one with the paws in it', () => {
    for (const [grid, id] of [
      [creek, 'crossing'],
      [camp, 'water'],
    ] as const) {
      const place = content.pois.find((poi) => poi.id === id);
      if (!place) throw new Error(`no place ${id}`);
      for (const from of standsAt(world, place, 1.25)) {
        const found = waterNear(grid, from, 4);
        if (!found) throw new Error(`no water at ${id}`);
        expect(isWater(grid, found), id).toBe(true);
        expect(tileAt(grid, found)).not.toBe(tileAt(grid, from));
        // Nothing nearer has been overlooked.
        const others = [...grid.shallow.keys()].filter(
          (tile) => grid.shallow[tile] === 1 && tile !== tileAt(grid, from),
        );
        const nearest = Math.min(...others.map((tile) => distance(centerOf(grid, tile), from)));
        expect(distance(found, from)).toBeCloseTo(nearest, 9);
      }
    }
  });

  it('is nothing if it is too far away', () => {
    expect(waterNear(world.grids.sand, { x: 36.5, y: 28.5 }, 4)).toBeUndefined();
    expect(waterNear(creek, { x: 38.5, y: 34.5 }, 0.5)).toBeUndefined();
  });
});

describe('recovery after a map change', () => {
  const recover = (change: (state: ReturnType<typeof sliceGame>) => void) => {
    const state = sliceGame();
    change(state);
    return recoverPositions(state, world, content.markers, radius);
  };

  it('leaves a legal game alone', () => {
    const expected = { state: sliceGame(), corrections: [], problems: [] };
    expect(recover(() => undefined)).toEqual(expected);
  });

  it('moves a cat to the same open tile every time', () => {
    const inside = (state: ReturnType<typeof sliceGame>) =>
      Object.assign(state.player.pos, { zone: 'camp' satisfies ZoneId, x: 24.5, y: 8.5 });
    const [first, second] = [recover(inside), recover(inside)];
    expect(first.corrections).toHaveLength(1);
    expect(first.corrections).toEqual(second.corrections);
    const moved = first.state.player.pos;
    expect(isSolid(world.grids.camp, Math.floor(moved.x), Math.floor(moved.y))).toBe(false);
    expect(distance(moved, { x: 24.5, y: 8.5 })).toBeLessThan(4);
  });

  describe('of prey', () => {
    const [open, rock] = [pointOf('lessonMouse1'), { zone: 'sand' as const, x: 44.5, y: 17.5 }];
    const settled = (changes: Parameters<typeof mouseAt>[1], at: Vec2 = open) => {
      const { state, corrections, problems } = recover(({ world: { zones } }) => {
        zones.sand.prey = [mouseAt(at, changes)];
      });
      expect(problems).toEqual([]);
      return { corrections, prey: state.world.zones.sand.prey };
    };
    const [near, far] = [
      { x: open.x - 1, y: open.y },
      { x: open.x - 3, y: open.y },
    ];

    it('leaves an animal on its way alone', () => {
      const { corrections, prey } = settled({ mode: 'wander', path: [near, far] });
      expect(corrections).toEqual([]);
      expect(prey[0]?.path).toEqual([near, far]);
    });

    it('takes it out of a rock and makes it forget its way', () => {
      expect(isSolid(world.grids.sand, 44, 17)).toBe(true);
      const { corrections, prey } = settled({ mode: 'wander', path: [near] }, rock);
      expect(corrections).toHaveLength(1);
      expect(prey[0]).toMatchObject({ id: 'animal/1', path: [] });
      const { x, y } = prey[0]?.pos ?? rock;
      expect(isSolid(world.grids.sand, Math.floor(x), Math.floor(y))).toBe(false);
      expect(distance({ x, y }, rock)).toBeLessThan(6);
    });

    it('lets it stay where it is if only its way leads into a rock', () => {
      const { corrections, prey } = settled({ mode: 'flee', path: [near, rock] });
      expect(corrections).toHaveLength(1);
      expect(prey[0]).toMatchObject({ pos: { x: open.x, y: open.y }, path: [] });
    });
  });

  describe('in the middle of a jump', () => {
    /** East of the first mouse, with open sand all around. */
    const from = { x: 36.5, y: 28.5 };
    const jump = (changes: Partial<Extract<PlayerAction, { kind: 'pounce' }>> = {}) => {
      const action: PlayerAction = {
        kind: 'pounce',
        id: 'attack/1',
        startStep: 0,
        from,
        direction: { x: -1, y: 0 },
        length: 2.5,
        ...changes,
      };
      const { state, corrections, problems } = recover(({ player }) => {
        player.pos = { zone: 'sand', ...(changes.from ?? from) };
        player.action = action;
      });
      expect(problems).toEqual([]);
      const isKept = state.player.action !== undefined;
      if (isKept) expect(state.player.action).toEqual(action);
      return { isKept, corrections };
    };

    it('lets it go on if the whole way is free', () => {
      expect(jump()).toEqual({ isKept: true, corrections: [] });
      expect(jump({ direction: { x: -0.707107, y: 0.707107 } }).isKept).toBe(true);
      // Exactly as far as a wall allows. The cliff begins at 44.
      const beside = { from: { x: 42.5, y: 17.5 }, direction: { x: 1, y: 0 } };
      const length = sweepCircle(world.grids.sand, beside.from, beside.direction, 2.5, radius);
      expect(length).toBeLessThan(1.2);
      expect(jump({ ...beside, length }).isKept).toBe(true);
    });

    it('ends it where it would lead through a wall or comes out of nowhere', () => {
      const beside = { from: { x: 42.5, y: 17.5 }, direction: { x: 1, y: 0 } };
      for (const [name, changes] of [
        ['through the cliff', { ...beside, length: 2.5 }],
        ['twice as fast', { direction: { x: -2, y: 0 } }],
        ['in no direction', { direction: { x: 0, y: 0 } }],
      ] as const) {
        const { isKept, corrections } = jump(changes);
        expect(isKept, name).toBe(false);
        expect(corrections, name).toEqual(['player.action: no room for this jump']);
      }
      // The cat itself stands well, but the jump began inside the rock, or in a hollow without
      // a way out, where it would also end.
      for (const from of [
        { x: 44.5, y: 17.5 },
        { x: 8.5, y: 39.5 },
      ]) {
        const { state } = recover(({ player }) => {
          player.pos = { zone: 'sand', x: 42.5, y: 17.5 };
          const jump = { id: 'attack/1', startStep: 0, direction: { x: -1, y: 0 }, length: 2 };
          player.action = { kind: 'pounce', from, ...jump };
        });
        expect(state.player, String(from.x)).not.toHaveProperty('action');
      }
    });
  });

  it('ends a jump or a drink only if the cat had to be moved', () => {
    const drinking = (x: number, y: number) =>
      recover(({ player }) => {
        Object.assign(player.pos, { zone: 'camp' satisfies ZoneId, x, y });
        player.action = { kind: 'drink', startStep: 0 };
      }).state.player.action;
    expect(drinking(24.5, 8.5)).toBeUndefined();
    const { x, y } = sliceGame().player.pos;
    expect(drinking(x, y)).toEqual({ kind: 'drink', startStep: 0 });
  });
});

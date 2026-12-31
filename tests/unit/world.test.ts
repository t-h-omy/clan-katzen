import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import type { ZoneDef } from '../../src/game/core/content.ts';
import type { Position, Vec2, ZoneId } from '../../src/game/core/state.ts';
import { DETAILS, GROUNDS } from '../../src/game/core/terrain.ts';
import type { Detail, Ground } from '../../src/game/core/terrain.ts';
import { compileGrid, fits, isSolid, tileAt } from '../../src/game/world/grid.ts';
import { costsFrom, findPath, isLineClear } from '../../src/game/world/path.ts';
import { exitOf, isInTrigger, isLeaving, seatsOf } from '../../src/game/world/portals.ts';
import { recoverPositions } from '../../src/game/world/recover.ts';
import { standsAt, validateMaps } from '../../src/game/world/validate-maps.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { sliceGame } from '../fixtures/game.ts';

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
      const [seat, ...followers] = seatsOf(portal, grid);
      for (const point of [seat, ...followers])
        expect(isInTrigger(portal, grid, point)).toBe(false);
      expect(isLeaving(portal, grid, seat, exit), portal.id).toBe(true);
      expect(isLeaving(portal, grid, exit, seat), portal.id).toBe(false);
      expect(isLineClear(grid, seat, exit, radius), portal.id).toBe(true);
    }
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
});

import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { quantize } from '../../src/game/core/clock.ts';
import { COMPASS, turnBy } from '../../src/game/core/compass.ts';
import { sample, seedStreams } from '../../src/game/core/rng.ts';
import type { Vec2 } from '../../src/game/core/state.ts';
import { compileGrid, CONTACT, fits, isSolid } from '../../src/game/world/grid.ts';
import { exitOf, shortOf } from '../../src/game/world/portals.ts';
import { sweepCircle, throughCircle } from '../../src/game/world/sweep.ts';

const sand = content.zones.find(({ id }) => id === 'sand');
if (!sand) throw new Error('no sand');
const grid = compileGrid(sand);
const RADIUS = 0.32;
const towards = (degrees: number): Vec2 => ({
  x: Math.cos((degrees * Math.PI) / 180),
  y: Math.sin((degrees * Math.PI) / 180),
});

describe('directions without trigonometric functions', () => {
  it('turn by the same angle in every browser', () => {
    for (const degrees of [0, 15, 25, 35, 90]) {
      const { cos, sin } = turnBy(degrees);
      expect(cos).toBeCloseTo(Math.cos((degrees * Math.PI) / 180), 5);
      expect(sin).toBeCloseTo(Math.sin((degrees * Math.PI) / 180), 5);
    }
  });

  it('go clockwise from north and are never longer than one', () => {
    COMPASS.forEach(({ x, y }, index) => {
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(1);
      const angle = (Math.atan2(x, -y) * 180) / Math.PI;
      expect((angle + 360) % 360).toBeCloseTo(index * 45, 3);
    });
  });
});

describe('a line through a circle', () => {
  it('tells where it enters and leaves', () => {
    const span = throughCircle({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 3, y: 0 }, 0.5);
    expect(span).toEqual([2.5, 3.5]);
    // A touch is not a hit, neither is one beside it.
    expect(throughCircle({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 3, y: 0.5 }, 0.5)).toBeUndefined();
    expect(throughCircle({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 3, y: 2 }, 0.5)).toBeUndefined();
    // Counted in lengths of the direction, however long that is.
    expect(throughCircle({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }, 0.5)).toEqual([
      1.25, 1.75,
    ]);
  });
});

describe('a jump toward a passage', () => {
  const portal = content.portals.find(({ zone, side }) => zone === 'sand' && side === 'east');
  if (!portal) throw new Error('no passage');
  const { x, y } = exitOf(portal, grid);

  it('ends in front of its mouth, but whoever stands in it can go on', () => {
    // The mouth is the last tile, its middle the exit.
    const east = { x: 1, y: 0 };
    expect(shortOf(portal, grid, { x: x - 1, y }, east, 1.5)).toBeCloseTo(0.49, 6);
    expect(shortOf(portal, grid, { x: x - 1, y }, east, 0.4)).toBe(0.4);
    expect(shortOf(portal, grid, { x: x - 1, y }, { x: -1, y: 0 }, 1.5)).toBe(1.5);
    expect(shortOf(portal, grid, { x, y }, east, 0.4)).toBe(0.4);
  });
});

describe('a jump up to a wall', () => {
  it('ends where the body touches the rock in front', () => {
    // The cliff begins with column 44.
    const from = { x: 42.5, y: 17.5 };
    expect(isSolid(grid, 44, 17)).toBe(true);
    const free = sweepCircle(grid, from, { x: 1, y: 0 }, 2.5, RADIUS);
    expect(free).toBeCloseTo(44 - 42.5 - RADIUS, 3);
    expect(sweepCircle(grid, from, { x: 1, y: 0 }, 1, RADIUS)).toBe(1);
    expect(sweepCircle(grid, from, { x: -1, y: 0 }, 2.5, RADIUS)).toBe(2.5);
  });

  it('never ends in anything solid and never stops without a reason, at any angle', () => {
    let stops = 0;
    for (const from of [
      { x: 42.5, y: 17.5 },
      { x: 45.6, y: 17.4 },
      { x: 23.4, y: 15.6 },
      { x: 2.5, y: 21.5 },
      // Right at the corner of a rock that lies in the south east.
      { x: 7.76, y: 15.76 },
    ]) {
      expect(fits(grid, from, RADIUS)).toBe(true);
      for (let degrees = 0; degrees < 360; degrees += 3) {
        const way = towards(degrees);
        const free = sweepCircle(grid, from, way, 2.5, RADIUS);
        const at = (distance: number) => ({
          x: from.x + way.x * distance,
          y: from.y + way.y * distance,
        });
        for (let distance = 0; distance <= free; distance += 0.05) {
          expect(fits(grid, at(distance), RADIUS - 1e-6)).toBe(true);
        }
        if (free === 2.5) continue;
        stops += 1;
        expect(fits(grid, at(free + 0.01), RADIUS)).toBe(false);
      }
    }
    expect(stops).toBeGreaterThan(50);
  });

  it('goes on from a wall that the body already touches', () => {
    const touching = { x: 44 - RADIUS, y: 17.5 };
    expect(sweepCircle(grid, touching, { x: -1, y: 0 }, 2.5, RADIUS)).toBe(2.5);
    expect(sweepCircle(grid, touching, { x: 0, y: 1 }, 0.4, RADIUS)).toBe(0.4);
    expect(sweepCircle(grid, touching, { x: 1, y: 0 }, 2.5, RADIUS)).toBeLessThan(0.001);
    // Along a straight fence nothing stops it where the next post begins, however it touches.
    expect([39, 40, 41].every((row) => isSolid(grid, 4, row) && !isSolid(grid, 3, row))).toBe(true);
    for (const inside of [0, 0.00009, 0.000099]) {
      const beside = { x: 4 - RADIUS + inside, y: 39.5 };
      expect(sweepCircle(grid, beside, { x: 0, y: 1 }, 2, RADIUS)).toBe(2);
    }
  });

  it('ends where the body may stand, as a saved game keeps the spot, and can leave it again', () => {
    const rng = seedStreams(7);
    const random = () => sample(rng, 'world');
    const jump = (from: Vec2, way: Vec2) => {
      const free = quantize(sweepCircle(grid, from, way, 2.5, RADIUS));
      const to = { x: quantize(from.x + way.x * free), y: quantize(from.y + way.y * free) };
      return { free, to };
    };
    let stops = 0;
    for (let tries = 0; tries < 20_000 && stops < 2_000; tries += 1) {
      const from = { x: quantize(random() * grid.width), y: quantize(random() * grid.height) };
      const angle = random() * 360;
      const way = { x: quantize(towards(angle).x), y: quantize(towards(angle).y) };
      if (!fits(grid, from, RADIUS)) continue;
      const { free, to } = jump(from, way);
      if (free === 2.5) continue;
      stops += 1;
      expect(fits(grid, to, RADIUS), `${String(to.x)},${String(to.y)}`).toBe(true);
      const back = jump(to, { x: -way.x, y: -way.y });
      expect(back.free, `back from ${String(to.x)},${String(to.y)}`).toBeGreaterThanOrEqual(
        Math.min(2.5, free) - 0.001,
      );
    }
    expect(stops).toBe(2_000);
  });

  it('ends in front of a corner that it only grazes, however far away that is', () => {
    const rng = seedStreams(7);
    const random = () => sample(rng, 'world');
    let grazes = 0;
    for (let tries = 0; tries < 200_000 && grazes < 2_000; tries += 1) {
      const corner = {
        x: 1 + Math.floor(random() * (grid.width - 1)),
        y: 1 + Math.floor(random() * (grid.height - 1)),
      };
      const angle = random() * 360;
      const way = { x: quantize(towards(angle).x), y: quantize(towards(angle).y) };
      // So far in front of the corner, and a hair too close to pass it.
      const before = 2 + random();
      const beside = RADIUS - CONTACT - random() * 2e-5;
      const from = {
        x: quantize(corner.x - way.x * before - way.y * beside),
        y: quantize(corner.y - way.y * before + way.x * beside),
      };
      if (!fits(grid, from, RADIUS)) continue;
      const free = quantize(sweepCircle(grid, from, way, 3, RADIUS));
      if (free < before - 0.1 || free === 3) continue;
      grazes += 1;
      const to = { x: quantize(from.x + way.x * free), y: quantize(from.y + way.y * free) };
      expect(fits(grid, to, RADIUS), `${String(to.x)},${String(to.y)}`).toBe(true);
    }
    expect(grazes).toBe(2_000);
  });
});

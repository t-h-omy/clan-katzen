import { describe, expect, it } from 'vitest';
import { pastimeAfter } from '../../src/app/cast.ts';
import { MATERIALS } from '../../src/game/core/sound.ts';
import type { SceneEffect } from '../../src/game/core/stage.ts';
import { giveOf } from '../../src/game/presentation/world/body.ts';
import type { Print } from '../../src/game/presentation/world/footfall.ts';
import { drawPrint, isOver } from '../../src/game/presentation/world/footfall.ts';
import {
  drawBeams,
  drawFallingLeaves,
  drawFireflies,
} from '../../src/game/presentation/world/glow.ts';
import { TILE } from '../../src/game/presentation/world/ground.ts';
import { EFFECT_MS } from '../../src/game/presentation/world/signs.ts';
import { drawn, marks, only } from '../fixtures/pen.ts';

const WHITE = 0xffffff;
const NIGHT = 0x404880;
const east = { x: 1, y: 0 };
const WAYS = [east, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }] as const;
const colorsOf = (strokes: ReturnType<typeof drawn>, name: 'fillStyle' | 'lineStyle') =>
  only(strokes, name).map(({ args }) => Number(args[name === 'fillStyle' ? 0 : 1]));
const brightness = (color: number) => Math.max(color >> 16, (color >> 8) & 255, color & 255);

describe('the body of the cat', () => {
  const effect = (kind: SceneEffect['kind'], startMs = 0): SceneEffect => ({
    id: 1,
    kind,
    startMs,
    pos: { x: 1, y: 1 },
  });
  const still = { shift: { x: 0, y: 0 }, scale: { x: 1, y: 1 } };
  const during = (kind: 'missed' | 'caught', parts = 20) =>
    Array.from({ length: parts }, (_, at) =>
      giveOf([effect(kind)], east, (at / parts) * EFFECT_MS[kind]),
    );

  it('slips forward a little after a miss and comes back', () => {
    const way = during('missed').map(({ shift }) => shift.x);
    expect(Math.max(...way)).toBeGreaterThan(3);
    // Less than a quarter of a tile, so the picture still shows where the cat is.
    expect(Math.max(...way)).toBeLessThan(TILE / 4);
    expect(way[0]).toBe(0);
    expect(way.at(-1)).toBeLessThan(1);
    for (const { scale } of during('missed')) expect(scale).toEqual(still.scale);
    // Wherever it has looked.
    for (const facing of WAYS) {
      const { shift } = giveOf([effect('missed')], facing, EFFECT_MS.missed / 2);
      expect(shift.x * facing.x + shift.y * facing.y).toBeGreaterThan(2);
      expect(Math.abs(shift.x * facing.y) + Math.abs(shift.y * facing.x)).toBe(0);
    }
  });

  it('is pressed together by a catch, then stretches and rests', () => {
    const heights = during('caught').map(({ scale }) => scale.y);
    expect(heights[0]).toBeLessThan(0.9);
    expect(Math.max(...heights)).toBeGreaterThan(1.03);
    expect(heights.at(-1)).toBeCloseTo(1, 1);
    // What it loses in height it gains in width.
    for (const { scale } of during('caught')) expect(scale.x + scale.y).toBeCloseTo(2, 9);
  });

  it('rests without an effect, before it begins and after it is over', () => {
    expect(giveOf([], east, 0)).toEqual(still);
    expect(giveOf([effect('delivered'), effect('bond')], east, 100)).toEqual(still);
    for (const kind of ['missed', 'caught'] as const) {
      expect(giveOf([effect(kind, 50)], east, 20)).toEqual(still);
      expect(giveOf([effect(kind)], east, EFFECT_MS[kind])).toEqual(still);
    }
  });
});

describe('the ground below the paws', () => {
  const print = (changes: Partial<Print>): Print => ({
    pos: { x: 10, y: 10 },
    facing: east,
    material: 'soil',
    tread: 'walk',
    startMs: 0,
    index: 1,
    ...changes,
  });
  const look = (changes: Partial<Print>, nowMs = 120, light = WHITE) =>
    drawn((pen) => {
      drawPrint(pen, print(changes), nowMs, light);
    });

  it('shows what it is made of, and stone shows nothing', () => {
    expect(only(look({}), 'fillCircle')).toHaveLength(6);
    expect(only(look({ material: 'grass' }), 'lineBetween')).toHaveLength(3);
    expect(only(look({ material: 'water' }), 'strokeEllipse')).toHaveLength(1);
    expect(look({ material: 'stone' })).toEqual([]);
  });

  it('raises more dust for a runner and none for a cat that sneaks', () => {
    const sizeOf = (tread: Print['tread']) =>
      Math.max(
        0,
        ...only(look({ tread }), 'fillCircle').map(({ args: [, , size] }) => Number(size)),
      );
    expect(sizeOf('sprint')).toBeGreaterThan(sizeOf('walk'));
    expect(sizeOf('crouch')).toBe(0);
    // Grass bends below every cat.
    expect(look({ material: 'grass', tread: 'crouch' })).not.toEqual([]);
  });

  it('forgets every step within about half a second, and keeps close to the paws', () => {
    for (const material of MATERIALS) {
      expect(isOver(print({ material }), 600)).toBe(true);
      expect(look({ material }, 600)).toEqual([]);
      expect(look({ material }, -1)).toEqual([]);
    }
    expect(isOver(print({}), 100)).toBe(false);
    for (let nowMs = 0; nowMs < 360; nowMs += 20) {
      for (const { args } of marks(look({ tread: 'sprint' }, nowMs))) {
        const [x, y] = args as [number, number];
        expect(Math.hypot(x / TILE - 10, y / TILE - 10)).toBeLessThan(0.8);
      }
    }
  });

  it('stays behind the cat, and the grass stands up again', () => {
    for (const facing of WAYS) {
      for (const { args } of only(look({ facing }, 200), 'fillCircle')) {
        const [x = 0, y = 0] = (args as number[]).map((at) => at / TILE - 10);
        // A puff is a little higher than the ground that it comes from.
        expect(x * facing.x + y * facing.y).toBeLessThan(facing.y < 0 ? 0.1 : 0);
      }
    }
    const tips = [20, 440].map((nowMs) =>
      only(look({ material: 'grass' }, nowMs), 'lineBetween').map(({ args }) => {
        const [footX = 0, footY = 0, tipX = 0, tipY = 0] = args as number[];
        expect(tipY).toBeLessThan(footY);
        return Math.abs(tipX - footX);
      }),
    );
    const lean = (at: number) => Math.max(...(tips[at] ?? []));
    expect(lean(0)).toBeGreaterThan(4);
    expect(lean(1)).toBeLessThan(lean(0) / 2);
  });

  it('can be seen, and takes the light of the hour', () => {
    const [ring] = only(look({ material: 'water' }, 0), 'lineStyle');
    expect(Number(ring?.args[2])).toBeGreaterThan(0.5);
    for (const [material, style] of [
      ['water', 'lineStyle'],
      ['grass', 'lineStyle'],
      ['soil', 'fillStyle'],
    ] as const) {
      const [day, night] = [WHITE, NIGHT].map((light) =>
        colorsOf(look({ material }, 50, light), style).map(brightness),
      ) as [number[], number[]];
      expect(day.length, material).toBeGreaterThan(0);
      for (const [at, color] of day.entries()) expect(night[at]).toBeLessThan(color * 0.6);
    }
  });

  it('falls beside the way, left and right in turn', () => {
    const [left, right] = [1, 2].map((index) => {
      const [ring] = only(look({ material: 'water', index }), 'strokeEllipse');
      return Number(ring?.args[1]) / TILE;
    }) as [number, number];
    expect(Math.sign(left - 10)).toBe(-Math.sign(right - 10));
  });
});

describe('light that moves', () => {
  const calm = { nowMs: 900, motion: false };
  const rock = { x: 24, y: 9 };
  const view = { x: 24, y: 20, width: 24, height: 13.5, map: { width: 48, height: 40 } };
  const fireflies = (changes: Partial<typeof view> = {}, nowMs = 900, motion = true) =>
    drawn((pen) => {
      drawFireflies(pen, { ...view, ...changes }, { nowMs, motion, strength: 1 });
    });

  it('stands still for those who want no motion, and then no leaves hang in the air', () => {
    const beams = (nowMs: number, motion: boolean) =>
      drawn((pen) => {
        drawBeams(pen, rock, { nowMs, motion, strength: 1 });
      });
    const leaves = (nowMs: number, motion: boolean) =>
      drawn((pen) => {
        drawFallingLeaves(pen, rock, { nowMs, motion });
      });
    expect(beams(100, false)).toEqual(beams(2100, false));
    expect(beams(100, true)).not.toEqual(beams(2100, true));
    expect(fireflies({}, 100, false)).toEqual(fireflies({}, 2100, false));
    expect(fireflies({}, 100)).not.toEqual(fireflies({}, 2100));
    expect(leaves(calm.nowMs, calm.motion)).toEqual([]);
    expect(leaves(900, true)).not.toEqual([]);
  });

  it('falls around the rock and fades toward the ground', () => {
    const strokes = drawn((pen) => {
      drawBeams(pen, rock, { ...calm, strength: 1 });
    });
    const points = only(strokes, 'fillPoints').flatMap(
      ({ args: [corners] }) => corners as { x: number; y: number }[],
    );
    for (const { x, y } of points) {
      expect(Math.abs(x / TILE - rock.x)).toBeLessThan(9);
      expect(y / TILE).toBeGreaterThan(rock.y - 8);
      expect(y / TILE).toBeLessThan(rock.y + 3);
    }
    const alphas = only(strokes, 'fillStyle').map(({ args: [, alpha] }) => Number(alpha));
    expect(alphas[0]).toBeGreaterThan((alphas[6] ?? 1) * 3);
    expect(Math.max(...alphas)).toBeLessThan(0.25);
  });

  it('is bright, and as strong as the hour and the feast want it', () => {
    const strokesOf = (strength: number) => ({
      beams: drawn((pen) => {
        drawBeams(pen, rock, { ...calm, strength });
      }),
      fireflies: drawn((pen) => {
        drawFireflies(pen, view, { nowMs: 900, motion: true, strength });
      }),
    });
    const [full, half] = [strokesOf(1), strokesOf(0.5)];
    for (const name of ['beams', 'fireflies'] as const) {
      const alphas = (strokes: typeof full) =>
        only(strokes[name], 'fillStyle').map(({ args }) => Number(args[1]));
      expect(Math.max(...alphas(full)), name).toBeCloseTo(2 * Math.max(...alphas(half)), 5);
      for (const color of colorsOf(full[name], 'fillStyle')) {
        expect(brightness(color), name).toBeGreaterThan(200);
      }
    }
  });

  it('lets leaves sink slowly, and fireflies drift', () => {
    type Draw = (nowMs: number) => ReturnType<typeof drawn>;
    const cornerOf = ({ args: [points] }: { args: unknown[] }) =>
      (points as { x: number; y: number }[])[0] ?? { x: 0, y: 0 };
    const falling: Draw = (nowMs) =>
      drawn((pen) => {
        drawFallingLeaves(pen, rock, { nowMs, motion: true });
      });
    const [above, below] = [1000, 1100].map((nowMs) => only(falling(nowMs), 'fillPoints'));
    expect(above).toHaveLength(below?.length ?? 0);
    for (const [at, leaf] of (above ?? []).entries()) {
      const next = below?.[at];
      // In tiles a second.
      const speed = next ? ((cornerOf(next).y - cornerOf(leaf).y) / TILE) * 10 : 0;
      expect(speed).toBeGreaterThan(0.4);
      expect(speed).toBeLessThan(3);
    }
    const [before, after] = [1000, 1100].map((nowMs) =>
      only(fireflies({}, nowMs), 'fillCircle').map(({ args }) => args as [number, number]),
    );
    const ways = (before ?? [])
      .map(([x, y]) => Math.min(...(after ?? []).map(([a, b]) => Math.hypot(a - x, b - y))))
      .sort((a, b) => a - b);
    // Some go out or light up in the meantime.
    expect((ways[Math.floor(ways.length / 2)] ?? Infinity) / TILE).toBeLessThan(0.15);
  });

  it('stays within the map and the budget of the art, whatever the screen shows', () => {
    const wide = { x: 24, y: 2, width: 60, height: 40 };
    let most = 0;
    for (let nowMs = 0; nowMs < 20_000; nowMs += 1000) {
      const places = new Set<string>();
      for (const { args } of only(fireflies(wide, nowMs), 'fillCircle')) {
        const [x, y] = args as [number, number];
        places.add([x, y].join());
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(view.map.width * TILE);
        expect(y).toBeGreaterThanOrEqual(-TILE / 2);
        expect(y).toBeLessThanOrEqual(view.map.height * TILE);
      }
      most = Math.max(most, places.size);
    }
    expect(most).toBeGreaterThan(3);
    expect(most).toBeLessThanOrEqual(60);
  });
});

it('a cat that is left alone sits down, washes and turns its ears, again and again', () => {
  const at = (...seconds: number[]) => seconds.map((second) => pastimeAfter(second * 1000));
  expect(at(0, 4, 7.9)).toEqual([undefined, undefined, undefined]);
  expect(at(8, 9.1)).toEqual(['sit', 'sit']);
  expect(at(9.3, 13.3)).toEqual(['groom', 'groom']);
  expect(at(13.5, 15.7)).toEqual(['sit', 'sit']);
  expect(at(15.9, 17.7)).toEqual(['listen', 'listen']);
  expect(at(17.9, 20.9)).toEqual(['sit', 'sit']);
  expect(at(21.1, 22.3, 600)[1]).toBe('groom');
  // However long nobody comes.
  const hour = at(...Array.from({ length: 200 }, (_, index) => 3600 + index / 10));
  expect(new Set(hour)).toEqual(new Set(['sit', 'groom', 'listen']));
});

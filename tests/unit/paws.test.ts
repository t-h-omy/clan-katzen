import { expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import type { Tread } from '../../src/game/core/sound.ts';
import { TREADS } from '../../src/game/core/sound.ts';
import { GROUNDS } from '../../src/game/core/terrain.ts';
import { POSE_FRAMES } from '../../src/game/presentation/cat/pose.ts';
import { materialAt, Paws, STRIDE } from '../../src/game/presentation/world/paws.ts';

const walk = (paws: Paws, tread: Tread | undefined, from: number, to: number, parts = 40) =>
  Array.from({ length: parts }, (_, at) =>
    paws.touch(tread, from + ((to - from) * (at + 1)) / parts),
  ).filter(Boolean).length;

it('two paws touch the ground in every round of the picture', () => {
  for (const tread of TREADS) {
    const paws = new Paws();
    paws.touch(tread, 0);
    expect(walk(paws, tread, 0, 3 * STRIDE[tread] + 0.01)).toBe(6);
  }
  // The pictures show both contacts, so there must be one in each half.
  for (const pose of ['walk', 'run', 'crouch'] as const) expect(POSE_FRAMES[pose] % 2).toBe(0);
});

it('a cat that stands, jumps or only changes its gait makes no step', () => {
  const paws = new Paws();
  expect(walk(paws, undefined, 0, 9)).toBe(0);
  expect(paws.touch('walk', 9)).toBeUndefined();
  expect(paws.touch('sprint', 9)).toBeUndefined();
  expect(paws.touch('crouch', 9)).toBeUndefined();
  expect(walk(paws, 'crouch', 9, 9.8)).toBeGreaterThan(0);
});

it('a jump ends with all paws at once, unless the game has been left in the air', () => {
  const paws = new Paws();
  const phases = ['coil', 'air', 'air', 'land', 'land', undefined] as const;
  const jump = (until: number) =>
    phases.slice(0, until).map((phase, at) => paws.touch('walk', at, phase));
  expect(jump(6)).toEqual([undefined, undefined, undefined, 'sprint', undefined, undefined]);
  jump(3);
  // Another game shows a cat that stands.
  expect(paws.touch(undefined, 3)).toBeUndefined();
});

it('every ground sounds like what it is', () => {
  const [sand, camp] = (['sand', 'camp'] as const).map((id) => {
    const zone = content.zones.find((one) => one.id === id);
    if (!zone) throw new Error(`no zone ${id}`);
    return zone;
  }) as [(typeof content.zones)[number], (typeof content.zones)[number]];
  const heardOn = (zone: typeof sand) => {
    const heard = new Map<string, string>();
    for (const [at, ground] of zone.map.ground.entries()) {
      const pos = { x: (at % zone.width) + 0.5, y: Math.floor(at / zone.width) + 0.5 };
      heard.set(GROUNDS[ground] ?? '', materialAt(zone, pos));
    }
    return Object.fromEntries(heard);
  };
  expect({ ...heardOn(camp), ...heardOn(sand) }).toMatchObject({
    grass: 'grass',
    sand: 'soil',
    path: 'soil',
  });
  // Every kind of ground, in the order of the maps.
  const ground = Uint8Array.from(GROUNDS, (_, at) => at);
  const strip = { width: GROUNDS.length, map: { ...sand.map, ground } };
  expect(
    Object.fromEntries(
      GROUNDS.map((name, at) => [name, materialAt(strip, { x: at + 0.5, y: 0.5 })]),
    ),
  ).toEqual({
    grass: 'grass',
    meadow: 'grass',
    leaves: 'grass',
    needles: 'soil',
    sand: 'soil',
    path: 'soil',
    gravel: 'stone',
    mud: 'soil',
    den: 'soil',
    shallow: 'water',
    deep: 'water',
  });
});

it('paws patter as fast as paws do, at every speed of the rules', () => {
  const { walk: strolling, sprint, crouch } = balance.movement;
  const aSecond = (tread: Tread, speed: number) => (speed / STRIDE[tread]) * 2;
  // A cat walks with seven or eight contacts a second, runs hardly faster and sneaks slowly.
  expect(aSecond('walk', strolling)).toBeGreaterThan(6);
  expect(aSecond('walk', strolling)).toBeLessThan(9);
  expect(aSecond('sprint', sprint)).toBeGreaterThan(6);
  expect(aSecond('sprint', sprint)).toBeLessThan(9);
  expect(aSecond('crouch', crouch)).toBeGreaterThan(4);
  expect(aSecond('crouch', crouch)).toBeLessThan(aSecond('walk', strolling));
});

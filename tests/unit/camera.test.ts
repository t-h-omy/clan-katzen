import { describe, expect, test } from 'vitest';
import type { CameraFrame } from '../../src/game/presentation/world/camera.ts';
import { Camera, tileSize } from '../../src/game/presentation/world/camera.ts';
import { content } from '../../src/game/content/index.ts';
import { propsOf } from '../../src/game/presentation/world/props.ts';

const base: CameraFrame = {
  zone: 'camp',
  map: { width: 100, height: 100 },
  screen: { width: 960, height: 540 },
  zoom: 1,
  player: { x: 50, y: 50 },
  heading: undefined,
  nowMs: 0,
  motion: true,
};
const east = { x: 1, y: 0 };

describe('tile size', () => {
  test('a 16:9 screen shows 24 by 13.5 tiles', () => {
    expect(tileSize({ width: 1920, height: 1080 }, 1)).toBe(80);
    expect(tileSize({ width: 960, height: 540 }, 1)).toBe(40);
  });
  test('no screen shows more than 30 tiles per side', () => {
    for (const [width, height] of [
      [390, 844],
      [3440, 1440],
      [320, 568],
      [844, 390],
    ] as const)
      for (const zoom of [0.85, 1, 1.2])
        expect(Math.max(width, height) / tileSize({ width, height }, zoom)).toBeLessThanOrEqual(30);
  });
});

describe('camera', () => {
  test('starts on the player, then looks ahead by at most 1.5 tiles', () => {
    const camera = new Camera();
    expect(camera.update(base)).toMatchObject({ x: 50, y: 50 });
    let view = camera.update({ ...base, heading: east, nowMs: 16 });
    for (let frame = 2; frame < 120; frame += 1) {
      view = camera.update({ ...base, heading: east, nowMs: frame * 16 });
      expect(view.x).toBeLessThanOrEqual(51.5);
    }
    expect(view.x).toBeCloseTo(51.5, 1);
  });
  test('stays within three tiles of a fast player', () => {
    const camera = new Camera();
    for (let frame = 0; frame < 60; frame += 1) {
      const player = { x: 30 + frame * 0.6, y: 50 };
      const view = camera.update({ ...base, player, heading: east, nowMs: frame * 16 });
      expect(Math.abs(view.x - player.x)).toBeLessThanOrEqual(3.02);
    }
  });
  test('jumps with the player and into another zone', () => {
    const camera = new Camera();
    for (let frame = 0; frame < 50; frame += 1)
      camera.update({ ...base, heading: east, nowMs: frame * 16 });
    const far = { ...base, player: { x: 60, y: 40 }, nowMs: 900 };
    expect(camera.update(far)).toMatchObject({ x: 60, y: 40 });
    camera.update({ ...far, heading: east, nowMs: 950 });
    expect(camera.update({ ...far, zone: 'sand', nowMs: 960 })).toMatchObject({ x: 60, y: 40 });
  });
  test('reduced motion neither glides nor looks ahead', () => {
    const camera = new Camera();
    camera.update(base);
    const view = camera.update({ ...base, heading: east, nowMs: 500, motion: false });
    expect(view).toMatchObject({ x: 50, y: 50 });
  });
  test('ends at the map and centers a map smaller than the screen', () => {
    const corner = { ...base, player: { x: 1, y: 99 } };
    expect(new Camera().update(corner)).toMatchObject({ x: 12, y: 93.25 });
    const small = { ...corner, map: { width: 10, height: 10 }, player: { x: 1, y: 9 } };
    expect(new Camera().update(small)).toMatchObject({ x: 5, y: 5 });
  });
});

test('every detail of every map has one picture near its tile', () => {
  for (const zone of content.zones) {
    const props = propsOf(zone);
    const indices = [...zone.map.detail.entries()].filter(([, detail]) => detail !== 0);
    expect(props).toHaveLength(indices.length);
    props.forEach(({ x, y }, order) => {
      const index = indices[order]?.[0] ?? 0;
      expect(Math.abs(x / 32 - ((index % zone.width) + 0.5))).toBeLessThanOrEqual(0.25);
      expect(Math.abs(y / 32 - (Math.floor(index / zone.width) + 1))).toBeLessThanOrEqual(0.25);
    });
  }
});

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
  test('keeps the player below the words on a small screen, whether it moves or not', () => {
    for (const [width, height] of [
      [640, 360],
      [360, 640],
      [844, 390],
    ] as const) {
      const screen = { width, height };
      const camera = new Camera();
      const down = ({ y, tile }: ReturnType<Camera['update']>) => Math.round((50 - y) * tile);
      expect(down(camera.update({ ...base, screen, motion: false }))).toBe(40);
      expect(down(camera.update({ ...base, screen, nowMs: 16 }))).toBe(40);
      let view = camera.update({ ...base, screen, nowMs: 32 });
      const heading = { x: 0, y: -1 };
      for (let frame = 3; frame < 120; frame += 1)
        view = camera.update({ ...base, screen, heading, nowMs: frame * 16 });
      // Looking ahead still counts, and the limit for the spawn rules holds.
      expect(down(view)).toBeGreaterThan(75);
      expect(50 - view.y).toBeLessThanOrEqual(3);
    }
    expect(new Camera().update({ ...base, screen: { width: 800, height: 600 } }).y).toBe(50);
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
  describe('while somebody speaks', () => {
    const far = { x: 58, y: 46 };
    const talk = { ...base, focus: { cats: [base.player, far], room: 0.6 } };
    // From the ears of the upper one to the paws of the lower one it is 44.75 to 50.35. Their
    // middle lies in the middle of the upper 8.1 of 13.5 tiles.
    const goal = { x: 54, y: 50.25 };

    test('shows both of them above the words on every screen', () => {
      const rooms = [
        [640, 360, 0.36],
        [360, 640, 0.35],
        [1280, 720, 0.6],
      ] as const;
      for (const [width, height, room] of rooms) {
        const screen = { width, height };
        const cats = [base.player, { x: 51, y: 49.2 }];
        const { x, y, tile } = new Camera().update({ ...base, screen, focus: { cats, room } });
        const top = (49.2 - 1.25 - y) * tile + height / 2;
        const bottom = (50 + 0.35 - y) * tile + height / 2;
        expect(x).toBeCloseTo(50.5, 1);
        expect(top).toBeGreaterThanOrEqual(0);
        expect(bottom).toBeLessThanOrEqual(room * height);
        expect(Math.abs(top - (room * height - bottom))).toBeLessThanOrEqual(2);
      }
    });
    test('leaves the map only where the words hide it, and glides back', () => {
      const screen = { width: 640, height: 360 };
      const player = { x: 50, y: 97 };
      const frame = { ...base, screen, player };
      const camera = new Camera();
      const resting = camera.update(frame);
      expect(resting.y).toBeCloseTo(100 - 360 / 27 / 2, 1);
      const room = 0.45;
      const cats = [player, { x: 51, y: 97 }];
      let view = resting;
      /** Point of the screen, from its top, where the map ends. */
      const edge = () => (100 - view.y) * 27 + 180;
      for (let step = 1; step < 120; step += 1) {
        view = camera.update({ ...frame, focus: { cats, room }, nowMs: step * 16 });
        expect(edge()).toBeGreaterThanOrEqual(room * 360);
      }
      expect((97.35 - view.y) * 27 + 180).toBeLessThanOrEqual(room * 360 + 1);
      for (let step = 120; step < 240; step += 1) {
        const next = camera.update({ ...frame, nowMs: step * 16 });
        expect(Math.abs(next.y - view.y)).toBeLessThan(0.3);
        view = next;
      }
      expect(view).toEqual(resting);
      // With enough room it stays where it always ends.
      const wide = { cats, room: 0.8 };
      expect(new Camera().update({ ...frame, focus: wide }).y).toBeCloseTo(resting.y, 1);
    });
    test('glides there and back without haste', () => {
      const camera = new Camera();
      camera.update(base);
      const first = camera.update({ ...talk, nowMs: 16 });
      expect(first.x).toBeGreaterThan(50);
      expect(first.x).toBeLessThan(51);
      let view = first;
      for (let frame = 2; frame < 80; frame += 1) {
        const next = camera.update({ ...talk, nowMs: frame * 16 });
        expect(next.x).toBeGreaterThanOrEqual(view.x);
        view = next;
      }
      expect(view.x).toBeCloseTo(goal.x, 1);
      expect(view.y).toBeCloseTo(goal.y, 1);
      let last = view.x;
      for (let frame = 80; frame < 170; frame += 1) {
        view = camera.update({ ...base, nowMs: frame * 16 });
        // It never gets farther away, although it begins beyond the usual limit.
        expect(view.x).toBeLessThanOrEqual(last);
        expect(view.x).toBeGreaterThan(last - 0.25);
        last = view.x;
      }
      expect(view).toMatchObject({ x: 50, y: 50 });
    });
    test('cuts with reduced motion and on arrival', () => {
      const still = new Camera();
      still.update({ ...base, motion: false });
      expect(still.update({ ...talk, nowMs: 16, motion: false })).toMatchObject(goal);
      expect(still.update({ ...base, nowMs: 32, motion: false })).toMatchObject({ x: 50, y: 50 });
      expect(new Camera().update(talk)).toMatchObject(goal);
      const low = { ...talk, player: { x: 50, y: 99 }, motion: false };
      const camera = new Camera();
      const past = camera.update({ ...low, focus: { cats: [low.player], room: 0.3 } });
      expect(past.y).toBeGreaterThan(100 - 13.5 / 2);
      expect(camera.update({ ...low, focus: undefined, nowMs: 16 }).y).toBe(93.25);
    });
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

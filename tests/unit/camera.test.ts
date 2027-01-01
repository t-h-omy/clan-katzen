import { describe, expect, test } from 'vitest';
import type { Cover } from '../../src/game/core/stage.ts';
import type { CameraFrame } from '../../src/game/presentation/world/camera.ts';
import { Camera, tileSize } from '../../src/game/presentation/world/camera.ts';
import { content } from '../../src/game/content/index.ts';
import {
  ALONE,
  AROUND,
  DOTS,
  paintGround,
  TILE,
} from '../../src/game/presentation/world/ground.ts';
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
      // On a high screen it leaves it farther than the ground goes on.
      const tall = { ...frame, screen: { width: 360, height: 640 }, player: { x: 50, y: 99.5 } };
      const talk = { cats: [tall.player], room: 0.3 };
      const { y, tile } = new Camera().update({ ...tall, focus: talk });
      expect(y + 640 / tile / 2).toBeGreaterThan(100 + AROUND.below);
      expect((99.85 - y) * tile + 320).toBeLessThanOrEqual(0.3 * 640 + 1);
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
  describe('below the display', () => {
    /** Words over the middle that end so far down, with one line of 40 pixels below them. */
    const over = (end: number): Cover => {
      return { from: 'top', reach: end - 40, spare: 40, start: 0, end: 2000 };
    };
    /** The values in the upper left corner. */
    const values = (reach: number): Cover => {
      return { from: 'top', reach, spare: 0, start: 8, end: 248 };
    };
    /** Where the paws are on the screen, in pixels from the left and from the top. */
    const pawsOf = (frame: CameraFrame, { x, y, tile }: ReturnType<Camera['update']>) => ({
      x: (frame.player.x - x) * tile + frame.screen.width / 2,
      y: (frame.player.y - y) * tile + frame.screen.height / 2,
    });
    const settledAt = (frame: CameraFrame) =>
      pawsOf(frame, new Camera().update({ ...frame, motion: false }));
    /** Upright with large words, where they reach past the middle. */
    const phone = { ...base, screen: { width: 360, height: 640 }, covers: [over(373)] };
    const small = {
      ...base,
      screen: { width: 800, height: 600 },
      covers: [over(226), values(372)],
    };

    test('the cat stays in sight, also where the map ends above it', () => {
      for (const y of [50, 12, 6, 2, 0.5]) {
        const ears = settledAt({ ...phone, player: { x: 50, y } }).y - 1.25 * 27;
        expect(ears, String(y)).toBeGreaterThanOrEqual(372);
        expect(ears, String(y)).toBeLessThanOrEqual(375);
      }
      // Without large words nothing changes in the middle of the map.
      const plain = { ...phone, covers: [over(260)] };
      expect(settledAt(plain)).toEqual(settledAt({ ...plain, covers: undefined }));
      expect(settledAt({ ...plain, player: { x: 50, y: 2 } }).y).toBeGreaterThan(290);
    });

    test('it gives way to the values at the left edge without a jump', () => {
      const camera = new Camera();
      const frameAt = (step: number): CameraFrame => ({
        ...small,
        covers: [values(372)],
        player: { x: 20 - step * 0.08, y: 30 },
        heading: { x: -1, y: 0 },
        nowMs: step * 16,
      });
      let last = camera.update(frameAt(0));
      for (let step = 1; step < 220; step += 1) {
        const view = camera.update(frameAt(step));
        const where = String(frameAt(step).player.x);
        const paws = pawsOf(frameAt(step), view);
        // Half of the cat may still be beside the values.
        if (paws.x < 248 + 0.75 * 38) {
          expect(paws.y - 1.25 * 38, where).toBeGreaterThanOrEqual(370);
        }
        expect(Math.abs(view.y - last.y), where).toBeLessThan(0.15);
        last = view;
      }
      expect(pawsOf(frameAt(219), last).x).toBeLessThan(248);
    });

    test('prey beside the values can be seen six tiles away', () => {
      const { x, y } = settledAt(small);
      expect((x - 248) / 38).toBeGreaterThanOrEqual(5.98);
      expect(y).toBe(300);
      // That is so already where there is more room, or where the values end above its ears.
      const wide = { ...small, screen: { width: 1280, height: 720 } };
      expect(settledAt(wide).x).toBe(640);
      const ears = 300 - 1.25 * 38;
      expect(settledAt({ ...small, covers: [values(ears - 1)] }).x).toBe(400);
      expect(settledAt({ ...small, covers: [values(ears + 1)] }).x).toBeGreaterThan(470);
      // At the right edge nothing hides what it hunts.
      const right = { ...values(372), start: 552, end: 792 };
      expect(settledAt({ ...small, covers: [right] }).x).toBe(400);
    });

    describe('on a low screen', () => {
      /** The task at the left, the stick below it, and buttons at the right. */
      const parts: Cover[] = [
        { from: 'left', reach: 296, spare: 0, start: 0, end: 360 },
        { from: 'top', reach: 112, spare: 0, start: 448, end: 632 },
        { from: 'bottom', reach: 120, spare: 0, start: 8, end: 120 },
        { from: 'bottom', reach: 124, spare: 0, start: 456, end: 632 },
      ];
      const low = { ...base, screen: { width: 640, height: 360 }, covers: parts };
      const [left, right] = [296 + 0.75 * 27, 448 - 0.75 * 27];

      test('nothing covers it wherever it walks, and the wood goes on far enough', () => {
        const all = Array.from({ length: 100 }, (_, at) => at + 0.5);
        // Every spot near an edge, and one of the many in the middle.
        const spots = all.filter((at) => at < 20 || at > 80 || at === 50.5);
        for (const x of spots) {
          for (const y of spots) {
            const frame = { ...low, player: { x, y }, motion: false };
            const view = new Camera().update(frame);
            const paws = pawsOf(frame, view);
            const at = `${String(x)} ${String(y)}`;
            expect(paws.x, at).toBeGreaterThanOrEqual(left - 1);
            expect(paws.x, at).toBeLessThanOrEqual(640);
            expect(paws.y - 1.25 * 27, at).toBeGreaterThanOrEqual(paws.x > right ? 111 : -1);
            expect(paws.y + 0.35 * 27, at).toBeLessThanOrEqual(paws.x > right ? 237 : 360);
            const first = { x: view.x - 320 / 27, y: view.y - 180 / 27 };
            expect(first.x, at).toBeGreaterThanOrEqual(-AROUND.left);
            expect(first.y, at).toBeGreaterThanOrEqual(-AROUND.above);
            expect(first.y + 360 / 27, at).toBeLessThanOrEqual(100 + AROUND.below);
          }
        }
      });

      test('on the way along every edge it never jumps', () => {
        const ways = [
          { from: { x: 30, y: 50 }, to: { x: 0.5, y: 50 } },
          { from: { x: 70, y: 99.5 }, to: { x: 99.5, y: 99.5 } },
          { from: { x: 70, y: 0.5 }, to: { x: 99.5, y: 0.5 } },
          { from: { x: 99, y: 80 }, to: { x: 99, y: 99.5 } },
        ];
        for (const { from, to } of ways) {
          const camera = new Camera();
          const [dx, dy] = [to.x - from.x, to.y - from.y];
          const steps = Math.hypot(dx, dy) / 0.08;
          const heading = { x: Math.sign(dx), y: Math.sign(dy) };
          let last: ReturnType<Camera['update']> | undefined;
          for (let step = 0; step < steps; step += 1) {
            const player = { x: from.x + (dx * step) / steps, y: from.y + (dy * step) / steps };
            const view = camera.update({ ...low, player, heading, nowMs: step * 16 });
            const moved = last && Math.hypot(view.x - last.x, view.y - last.y);
            expect(moved ?? 0, `${JSON.stringify(to)} ${String(step)}`).toBeLessThan(0.25);
            last = view;
          }
        }
      });
    });

    describe('where a corner leaves it no room', () => {
      const corner = (from: 'top' | 'bottom', reach: number, start: number, end: number) => {
        return { from, reach, spare: 0, start, end } as const;
      };
      const stick = corner('bottom', 120, 8, 120);
      /** An own mark above the buttons at the right, with large letters. */
      const marked = {
        ...base,
        screen: { width: 640, height: 360 },
        covers: [
          { from: 'left', reach: 296, spare: 0, start: 0, end: 360 },
          ...[corner('top', 218, 344, 632), stick, corner('bottom', 124, 456, 632)],
        ] satisfies Cover[],
      };
      /** The values reach far down a wide and low window. */
      const wide = {
        ...base,
        screen: { width: 1280, height: 481 },
        covers: [corner('top', 320, 8, 248), corner('top', 189, 1015, 1272), stick],
      };
      const coveredBy = (frame: CameraFrame) => {
        const [paws, tile] = [settledAt(frame), tileSize(frame.screen, frame.zoom)];
        return frame.covers?.filter(({ from, reach, start, end }) => {
          if (from === 'left') return paws.x - tile / 2 < reach;
          const isOver = paws.x + tile / 2 > start && paws.x - tile / 2 < end;
          const isBelow = paws.y - 1.25 * tile >= reach - 1;
          const isAbove = paws.y + 0.35 * tile <= frame.screen.height - reach + 1;
          return isOver && !(from === 'top' ? isBelow : isAbove);
        });
      };

      test.each([
        ['an own mark above the buttons', marked],
        ['the values of a low window', wide],
      ])('it stays beside %s', (_, frame) => {
        const all = Array.from({ length: 100 }, (_, at) => at + 0.5);
        const spots = all.filter((at) => at < 20 || at > 80 || at === 50.5);
        for (const x of spots) {
          for (const y of spots) {
            const here = { ...frame, player: { x, y }, motion: false };
            expect(coveredBy(here), `${String(x)} ${String(y)}`).toEqual([]);
            const view = new Camera().update(here);
            const half = frame.screen.width / view.tile / 2;
            expect(view.x - half).toBeGreaterThanOrEqual(-AROUND.left);
            expect(view.x + half).toBeLessThanOrEqual(100 + AROUND.right);
          }
        }
        // In the middle of the map nothing changes, for there the corners are far enough away.
        const { x, y } = settledAt({ ...frame, player: { x: 50, y: 50 } });
        expect(x).toBe(Math.max(frame.screen.width / 2, frame === marked ? 316.5 : 0));
        expect(y).toBeLessThan(0.75 * frame.screen.height);
      });

      test('on the way along that edge it never jumps', () => {
        const ways = [
          { frame: marked, from: { x: 70, y: 50 }, to: { x: 99.5, y: 50 } },
          { frame: marked, from: { x: 99.5, y: 70 }, to: { x: 99.5, y: 99.5 } },
          { frame: marked, from: { x: 99.5, y: 30 }, to: { x: 99.5, y: 0.5 } },
          { frame: wide, from: { x: 30, y: 50 }, to: { x: 0.5, y: 50 } },
          { frame: wide, from: { x: 0.5, y: 70 }, to: { x: 0.5, y: 99.5 } },
        ];
        for (const { frame, from, to } of ways) {
          const camera = new Camera();
          const [dx, dy] = [to.x - from.x, to.y - from.y];
          const steps = Math.hypot(dx, dy) / 0.08;
          const heading = { x: Math.sign(dx), y: Math.sign(dy) };
          let last: ReturnType<Camera['update']> | undefined;
          for (let step = 0; step < steps; step += 1) {
            const player = { x: from.x + (dx * step) / steps, y: from.y + (dy * step) / steps };
            const view = camera.update({ ...frame, player, heading, nowMs: step * 16 });
            const moved = last && Math.hypot(view.x - last.x, view.y - last.y);
            expect(moved ?? 0, `${JSON.stringify(to)} ${String(step)}`).toBeLessThan(0.25);
            last = view;
          }
        }
      });

      test('with room between both it walks there, and a narrow way counts as none', () => {
        const atEdge = (covers: Cover[]) =>
          settledAt({ ...marked, player: { x: 99.5, y: 50 }, covers });
        const buttons = corner('bottom', 124, 456, 632);
        // 1.6 tiles of 27 pixels are needed above the buttons, which begin at 236.
        expect(atEdge([corner('top', 192, 344, 632), buttons]).x).toBeGreaterThan(600);
        expect(atEdge([corner('top', 194, 344, 632), buttons]).x).toBeCloseTo(456 - 0.75 * 27, 0);
        // Between them it would need one and a half tiles.
        expect(atEdge([corner('top', 218, 340, 415), buttons]).x).toBeGreaterThan(600);
        expect(atEdge([corner('top', 218, 340, 416), buttons]).x).toBeCloseTo(456 - 0.75 * 27, 0);
      });

      test('it gives way to what stands where it steps aside to', () => {
        const covers = [
          { from: 'left', reach: 300, spare: 0, start: 0, end: 360 },
          corner('top', 150, 330, 632),
        ] satisfies Cover[];
        const paws = settledAt({ ...marked, player: { x: 0.5, y: 0.5 }, covers });
        expect(paws.x).toBeCloseTo(300 + 0.75 * 27, 0);
        expect(paws.y).toBeCloseTo(150 + 1.25 * 27, 0);
      });

      test('with no room between both sides it stays clear of the left one', () => {
        const { x } = settledAt({
          ...marked,
          player: { x: 95.5, y: 50 },
          covers: [...marked.covers, corner('top', 300, 322, 632)],
        });
        expect(x).toBeCloseTo(296 + 0.75 * 27, 0);
      });
    });

    test('a stick close below the values becomes a side as well', () => {
      const stick: Cover = { from: 'bottom', reach: 120, spare: 0, start: 8, end: 120 };
      const at = (...covers: Cover[]) =>
        settledAt({
          ...base,
          screen: { width: 1024, height: 500 },
          player: { x: 0.5, y: 99.5 },
          covers,
        });
      // 1.6 tiles of 40 pixels are needed above the stick, which begins at 380.
      expect(at(values(315), stick).x).toBe(20);
      const beside = at(values(320), stick);
      expect(beside.x).toBe(120 + 0.75 * 40);
      // There it stands as low as without the stick.
      expect(beside.y).toBe(at(values(320)).y);
    });

    describe('with the largest letters on small real screens', () => {
      const camp = content.zones.find(({ id }) => id === 'camp') ?? base.map;
      const top = (reach: number, spare: number, start: number, end: number) => {
        return { from: 'top', reach, spare, start, end } as const;
      };
      const bottom = (reach: number, start: number, end: number) => {
        return { from: 'bottom', reach, spare: 0, start, end } as const;
      };
      const side = (reach: number, end: number) => {
        return { from: 'left', reach, spare: 0, start: 0, end } as const;
      };
      /** What stands on them, and the place at each edge that needs the widest border. */
      const screens = {
        left: {
          screen: { width: 960, height: 480 },
          player: { x: 0.5, y: 22.5 },
          covers: [
            ...[top(47, 50, 0, 960), top(82, 0, 8, 327.7), top(107, 0, 596, 764)],
            ...[top(107, 0, 768, 952), side(456, 480)],
          ],
        },
        right: {
          screen: { width: 640, height: 320 },
          player: { x: 47.5, y: 18.5 },
          covers: [
            ...[top(52, 60, 0, 640), top(146.8, 0, 8, 253.3), top(112, 60, 0, 640)],
            ...[top(112, 0, 448, 632), side(296, 320), top(218, 0, 344, 632)],
          ],
        },
        above: {
          screen: { width: 320, height: 568 },
          player: { x: 28.5, y: 0.5 },
          covers: [top(209.6, 60, 0, 320), top(334, 60, 0, 320)],
        },
        below: {
          screen: { width: 320, height: 568 },
          player: { x: 5.5, y: 37.5 },
          covers: [
            ...[top(80, 50, 0, 320), top(161, 0, 8, 130.3), top(281, 50, 0, 320)],
            ...[bottom(262, 8, 318.3), bottom(120, 8, 120), bottom(124, 142.3, 318.3)],
          ],
        },
      };

      test.each(['left', 'right', 'above', 'below'] as const)(
        'the wood goes on far enough %s the map, and no farther',
        (edge) => {
          const { covers, ...rest } = screens[edge];
          const frame = { ...base, ...rest, covers, map: camp, zoom: 0.85, motion: false };
          const view = new Camera().update(frame);
          const { tile } = view;
          const paws = pawsOf(frame, view);
          // What is painted of the cat, from its ears to its paws.
          const [from, to] = [paws.x - tile / 3, paws.x + tile / 3];
          const hidden = covers.filter((cover) => {
            if (cover.from === 'left') return from < cover.reach;
            if (to <= cover.start || from >= cover.end) return false;
            return cover.from === 'top'
              ? paws.y - 1.1 * tile < cover.reach - 1
              : paws.y > frame.screen.height - cover.reach + 1;
          });
          expect(hidden).toEqual([]);
          const half = {
            x: frame.screen.width / tile / 2,
            y: frame.screen.height / tile / 2,
          };
          const beyond = {
            left: half.x - view.x,
            right: view.x + half.x - camp.width,
            above: half.y - view.y,
            below: view.y + half.y - camp.height,
          };
          expect(beyond[edge]).toBeLessThanOrEqual(AROUND[edge]);
          // Every tile more would only cost memory.
          expect(beyond[edge]).toBeGreaterThan(AROUND[edge] - 1);
        },
      );
    });

    test('a thumb over the middle lifts it, but never into the words', () => {
      const hint = (reach: number): Cover => {
        return { from: 'bottom', reach, spare: 0, start: 8, end: 352 };
      };
      const { y } = settledAt({ ...phone, covers: [over(240), hint(270)] });
      expect(y + 0.35 * 27).toBeLessThanOrEqual(640 - 269);
      expect(y - 1.25 * 27).toBeGreaterThanOrEqual(240);
      // The line below the words may be given up, the words themselves stay readable.
      const ears = (room: number) =>
        settledAt({ ...phone, covers: [over(340), hint(640 - 340 - room)] }).y - 1.25 * 27;
      expect(ears(30)).toBeLessThan(340);
      expect(ears(0)).toBeGreaterThanOrEqual(299);
      expect(ears(-100)).toBeGreaterThanOrEqual(299);
    });

    test('new words move it gently, and a talk needs the room elsewhere', () => {
      const camera = new Camera();
      const before = camera.update({ ...phone, covers: [over(330)] });
      const first = camera.update({ ...phone, nowMs: 16 });
      expect(before.y - first.y).toBeGreaterThan(0);
      expect(before.y - first.y).toBeLessThan(0.6);
      let view = first;
      for (let step = 2; step < 80; step += 1) view = camera.update({ ...phone, nowMs: step * 16 });
      expect(pawsOf(phone, view)).toEqual(settledAt(phone));

      const talk = { ...phone, focus: { cats: [phone.player, { x: 51, y: 49 }], room: 0.4 } };
      expect(settledAt(talk)).toEqual(settledAt({ ...talk, covers: undefined }));
      for (let step = 80; step < 240; step += 1) {
        const next = camera.update({ ...talk, nowMs: step * 16 });
        expect(Math.abs(next.y - view.y)).toBeLessThan(0.5);
        view = next;
      }
      expect(pawsOf(talk, view).y).toBeCloseTo(settledAt(talk).y, 0);
      for (let step = 240; step < 400; step += 1) {
        const next = camera.update({ ...phone, nowMs: step * 16 });
        expect(Math.abs(next.y - view.y)).toBeLessThan(0.55);
        view = next;
      }
      expect(pawsOf(phone, view)).toEqual(settledAt(phone));
    });

    test('whatever comes or goes moves it gently to every side, or at once with less motion', () => {
      const states: (readonly Cover[])[] = [
        [over(373)],
        [{ from: 'left', reach: 250, spare: 0, start: 0, end: 640 }],
        [{ from: 'bottom', reach: 360, spare: 0, start: 8, end: 352 }],
        [],
      ];
      const camera = new Camera();
      let [view, step] = [camera.update({ ...phone, covers: [] }), 0];
      for (const covers of states) {
        const goal = settledAt({ ...phone, covers });
        for (let left = 90; left > 0; left -= 1) {
          step += 1;
          const next = camera.update({ ...phone, covers, nowMs: step * 16 });
          expect(Math.hypot(next.x - view.x, next.y - view.y)).toBeLessThan(1.3);
          view = next;
        }
        expect(pawsOf(phone, view)).toEqual(goal);
        const still = new Camera();
        still.update({ ...phone, covers: [], motion: false });
        const at = still.update({ ...phone, covers, nowMs: 16, motion: false });
        expect(pawsOf(phone, at)).toEqual(goal);
      }
    });

    test('words never push it out of the picture, and the view keeps its limit', () => {
      const screens = [
        [360, 480],
        [320, 568],
        [360, 1600],
        [844, 390],
      ] as const;
      for (const [width, height] of screens) {
        const frame = { ...phone, screen: { width, height }, covers: [over(height)] };
        const { y } = settledAt(frame);
        expect(y).toBeLessThanOrEqual(0.75 * height + 1);
        expect(y / tileSize(frame.screen, 1)).toBeLessThanOrEqual(18.05);
      }
    });
  });
  test('ends at the map and centers a map smaller than the screen', () => {
    const corner = { ...base, player: { x: 1, y: 99 } };
    expect(new Camera().update(corner)).toMatchObject({ x: 12, y: 93.25 });
    const small = { ...corner, map: { width: 10, height: 10 }, player: { x: 1, y: 9 } };
    expect(new Camera().update(small)).toMatchObject({ x: 5, y: 5 });
  });
});

describe('beside a map', () => {
  const at = ({ x, y }: { x: number; y: number }) => ({
    x: Math.floor(x / TILE),
    y: Math.round(y / TILE) - 1,
  });

  test('the wood goes on, and no way ends there', () => {
    for (const zone of content.zones) {
      const { width, height, map } = zone;
      const all = propsOf(zone, AROUND);
      const isInside = ({ x, y }: { x: number; y: number }) =>
        x >= 0 && x < width && y >= 0 && y < height;
      expect(all.filter((prop) => isInside(at(prop)))).toEqual(propsOf(zone));
      const places = new Set(all.map(at).map(({ x, y }) => `${String(x)} ${String(y)}`));
      for (let y = -AROUND.above; y < height + AROUND.below; y += 1) {
        for (let x = -AROUND.left; x < width + AROUND.right; x += 1) {
          if (isInside({ x, y })) continue;
          // What stands at the edge of the map stands here too.
          const [inX, inY] = [Math.min(Math.max(x, 0), width - 1), Math.max(y, 0)];
          const edge = { x: inX, y: Math.min(inY, height - 1) };
          const isGrown = map.detail[edge.y * width + edge.x] !== 0;
          expect(
            places.has(`${String(x)} ${String(y)}`),
            `${zone.id} ${String(x)} ${String(y)}`,
          ).toBe(isGrown);
        }
      }
    }
  });

  test('the ground goes on, and the map itself stays the same', () => {
    const around = { left: 3, right: 6, above: 4, below: 5 };
    for (const zone of content.zones) {
      const [plain, wide] = [paintGround(zone, ALONE), paintGround(zone, around)];
      expect([wide.width, wide.height]).toEqual([
        (3 + zone.width + 6) * DOTS,
        (4 + zone.height + 5) * DOTS,
      ]);
      const pixelAt = (raster: typeof plain, x: number, y: number) =>
        Buffer.from(raster.data.buffer).readUInt32LE((y * raster.width + x) * 4);
      const rowOf = ({ data, width }: typeof plain, x: number, y: number, length: number) =>
        Buffer.from(data.buffer, (y * width + x) * 4, length * 4);
      for (let y = 0; y < plain.height; y += 1) {
        const [mine, same] = [
          rowOf(wide, 3 * DOTS, 4 * DOTS + y, plain.width),
          rowOf(plain, 0, y, plain.width),
        ];
        if (!mine.equals(same)) throw new Error(`${zone.id} differs in row ${String(y)}`);
      }
      // Nothing stays empty, and under the trees the edge of the map continues without a seam.
      for (let y = 0; y < wide.height; y += DOTS / 2) {
        for (let x = 0; x < wide.width; x += DOTS / 2) expect(pixelAt(wide, x, y)).not.toBe(0);
      }
      const [first, last] = [4 * DOTS, 4 * DOTS + plain.height];
      const end = (3 + zone.width) * DOTS;
      expect(pixelAt(wide, end - 1, first - 1)).toBe(pixelAt(wide, end - 1, first));
      expect(pixelAt(wide, end - 1, last)).toBe(pixelAt(wide, end - 1, last - 1));
      // A corner of the map is wood, also to the sides.
      expect(pixelAt(wide, 3 * DOTS - 1, first)).toBe(pixelAt(wide, 3 * DOTS, first));
      expect(pixelAt(wide, end, first)).toBe(pixelAt(wide, end - 1, first));
      // After two tiles it turns back, again without a seam.
      const turn = first - 2 * DOTS;
      const [near, far] = [rowOf(wide, end - 32, turn, 32), rowOf(wide, end - 32, turn - 1, 32)];
      expect(near.equals(far), zone.id).toBe(true);
      const beside = end + 2 * DOTS;
      expect(pixelAt(wide, beside, first), zone.id).toBe(pixelAt(wide, beside - 1, first));
    }
  });

  test('a way keeps its own ground all along, without a pattern that repeats', () => {
    let count = 0;
    for (const zone of content.zones) {
      const { width, height, map } = zone;
      const wide = paintGround(zone, AROUND);
      const pixels = new Uint32Array(wide.data.buffer);
      const piece = (x: number, y: number) =>
        Array.from({ length: DOTS }, (_, row) => {
          const start = ((AROUND.above + y) * DOTS + row) * wide.width + (AROUND.left + x) * DOTS;
          return pixels.subarray(start, start + DOTS).join();
        }).join('\n');
      const edges = [
        ...Array.from({ length: width }, (_, x) => [
          { x, y: 0, dx: 0, dy: -1, far: AROUND.above },
          { x, y: height - 1, dx: 0, dy: 1, far: AROUND.below },
        ]),
        ...Array.from({ length: height }, (_, y) => [
          { x: 0, y, dx: -1, dy: 0, far: AROUND.left },
          { x: width - 1, y, dx: 1, dy: 0, far: AROUND.right },
        ]),
      ].flat();
      const ways = edges.filter(({ x, y }) => map.detail[y * width + x] === 0);
      count += ways.length;
      for (const { x, y, dx, dy, far } of ways) {
        const pieces = Array.from({ length: far + 1 }, (_, step) =>
          piece(x + dx * step, y + dy * step),
        );
        // Copies would come again after four tiles, and those turned over in between.
        const turned = pieces.map((one) =>
          dx
            ? one
                .split('\n')
                .map((row) => row.split(',').reverse().join())
                .join('\n')
            : one.split('\n').reverse().join('\n'),
        );
        const where = `${zone.id} ${String(x)} ${String(y)}`;
        expect(new Set([...pieces, ...turned]).size, where).toBe(2 * pieces.length);
      }
    }
    expect(count).toBeGreaterThan(100);
  });

  test('a way to the south or to the east looks as if the map went on there', () => {
    let count = 0;
    for (const zone of content.zones) {
      for (const [right, below] of [
        [0, 2],
        [2, 0],
      ] as const) {
        const [width, height] = [zone.width + right, zone.height + below];
        const [ground, detail] = [zone.map.ground, zone.map.detail].map((tiles) =>
          Array.from({ length: width * height }, (_, at) => {
            const x = Math.min(at % width, zone.width - 1);
            return tiles[Math.min(Math.floor(at / width), zone.height - 1) * zone.width + x] ?? 0;
          }),
        );
        if (!ground || !detail) throw new Error('no tiles');
        const longer = { width, height, map: { ground, detail } };
        const [wide, expected] = [
          new Uint32Array(paintGround(zone, { ...ALONE, right, below }).data.buffer),
          new Uint32Array(paintGround(longer as unknown as typeof zone).data.buffer),
        ];
        for (let tile = 0; tile < detail.length; tile += 1) {
          const [x, y] = [tile % width, Math.floor(tile / width)];
          const isAtEnd = right > 0 ? x >= zone.width - 1 : y >= zone.height - 1;
          // The corners belong to the wood.
          const isCorner = right > 0 && (y === 0 || y === height - 1);
          if (!isAtEnd || isCorner || detail[tile] !== 0) continue;
          count += 1;
          for (let row = y * DOTS; row < (y + 1) * DOTS; row += 1) {
            const start = (row * width + x) * DOTS;
            const [mine, same] = [wide, expected].map((all) =>
              all.subarray(start, start + DOTS).join(),
            );
            expect(mine, `${zone.id} ${String(x)} ${String(y)} row ${String(row)}`).toBe(same);
          }
        }
      }
    }
    expect(count).toBeGreaterThan(100);
  });

  test('however much covers the screen, no more than that comes into sight', () => {
    const map = { width: 48, height: 40 };
    const screen = { width: 360, height: 640 };
    const seen = (from: Cover['from'], player: { x: number; y: number }) => {
      const covers = [{ from, reach: 5000, spare: 0, start: 0, end: 5000 }];
      const { x, y, tile } = new Camera().update({ ...base, map, screen, player, covers });
      return {
        left: x - screen.width / tile / 2,
        right: x + screen.width / tile / 2,
        top: y - screen.height / tile / 2,
        bottom: y + screen.height / tile / 2,
      };
    };
    expect(seen('left', { x: 0.5, y: 20 }).left).toBeCloseTo(-AROUND.left, 1);
    expect(seen('right', { x: 47.5, y: 20 }).right).toBeCloseTo(48 + AROUND.right, 1);
    // The cat never stands in the lowest quarter for it, so there it ends a little earlier.
    const { top } = seen('top', { x: 20, y: 0.5 });
    expect(top).toBeGreaterThanOrEqual(-AROUND.above);
    expect(top).toBeLessThan(1 - AROUND.above);
    expect(seen('bottom', { x: 20, y: 39.5 }).bottom).toBeCloseTo(40 + AROUND.below, 1);
  });
});

test('no two props share a depth, or the way of the cat would decide which is in front', () => {
  for (const zone of content.zones) {
    const props = propsOf(zone, AROUND);
    expect(new Set(props.map(({ depth }) => depth)).size).toBe(props.length);
    // Whatever stands nearer still lies in front.
    const standing = props.filter(({ depth }) => depth > -1).sort((a, b) => a.depth - b.depth);
    expect(standing.map(({ y }) => y)).toEqual(standing.map(({ y }) => y).sort((a, b) => a - b));
  }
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

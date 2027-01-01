import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import type { Footfall } from '../../src/game/core/sound.ts';
import type { SceneCat, SceneEffect, SceneFrame } from '../../src/game/core/stage.ts';
import type { Vec2 } from '../../src/game/core/state.ts';
import { APPEARANCE_OPTIONS } from '../../src/game/core/state.ts';
import { Camera } from '../../src/game/presentation/world/camera.ts';
import { AROUND, DOT, DOTS, TILE } from '../../src/game/presentation/world/ground.ts';
import { lightAt } from '../../src/game/presentation/world/light.ts';
import { EFFECT_MS } from '../../src/game/presentation/world/signs.ts';
import { CAT_FRAMES, WorldScene } from '../../src/game/presentation/world/world-scene.ts';
import { sliceGame } from '../fixtures/game.ts';
import { only } from '../fixtures/pen.ts';
import type { FakeObject, FakeScene } from '../fixtures/phaser.ts';
import { phaser } from '../fixtures/phaser.ts';

vi.mock('phaser', async () => ({ default: (await import('../fixtures/phaser.ts')).phaser }));

const WHITE = 0xffffff;
const NIGHT = lightAt(0, 'newleaf');
const camp = zoneOf('camp');
const rock = content.pois.find(({ id }) => id === 'highRock');
const place = { x: 24.5, y: 20.5 };
const { appearance } = sliceGame().player;

function zoneOf(id: string) {
  const zone = content.zones.find((one) => one.id === id);
  if (!zone) throw new Error(`no zone ${id}`);
  return zone;
}
const cat = (changes: Partial<SceneCat> = {}): SceneCat => ({
  ...{ id: 'player', look: appearance, pos: place, facing: { x: 1, y: 0 } },
  ...{ gait: 'idle', moving: false },
  ...changes,
});
const calm: SceneFrame = {
  ...{ nowMs: 0, zone: camp, minuteOfDay: 720, season: 'newleaf', isResting: false },
  ...{ feast: undefined, cats: [cat()], things: [], prey: [], aim: undefined },
  ...{ smells: undefined, wind: undefined, effects: [], zoom: 1, motion: true, outline: false },
  ...{ target: undefined, waypoint: undefined, focus: undefined, covers: undefined },
};
const effect = (kind: SceneEffect['kind'], changes: Partial<SceneEffect> = {}): SceneEffect => ({
  ...{ id: 1, kind, startMs: 0, pos: { x: place.x + 1, y: place.y } },
  ...changes,
});

let steps: Footfall[];
let scene: WorldScene;
let made: FakeObject[];
/** A new scene, as Phaser would start it. */
function open(renderer = phaser.WEBGL) {
  phaser.Scene.renderer = renderer;
  steps = [];
  scene = new WorldScene((step) => steps.push(step));
  made = (scene as unknown as FakeScene).all;
  scene.create();
}
/** The next picture. */
const show = (changes: Partial<SceneFrame> = {}) => {
  scene.show({ ...calm, ...changes });
  scene.update();
};
const there = () => made.filter(({ isGone }) => !isGone);
const images = (texture: string) => there().filter((one) => one.texture === texture);
/** The cats wear pictures of their own, each with a name made from its look. */
const dressed = () =>
  there().filter(
    ({ kind, texture }) => kind === 'image' && !['ground', 'props', ''].includes(texture),
  );
const isMoon = ({ texture }: FakeObject) => texture.endsWith('/moon');
const cats = () => dressed().filter((one) => !isMoon(one));
const moons = () => dressed().filter((one) => isMoon(one) && one.isVisible);
/** The layers from below: marks on the ground, light, air and the signs over heads. */
const layer = (name: 'marks' | 'glow' | 'air' | 'badge') => {
  const layers = made.filter(({ kind }) => kind === 'graphics').sort((a, b) => a.depth - b.depth);
  return layers[['marks', 'glow', 'air', 'badge'].indexOf(name)]?.commandBuffer ?? [];
};

beforeEach(() => {
  vi.stubGlobal('ImageData', Object);
  open();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('ground and wood go on beside the map, each in its place', () => {
  show();
  const [ground] = images('ground');
  const place = { x: -AROUND.left * TILE, y: -AROUND.above * TILE };
  expect(ground).toMatchObject({ ...place, scale: { x: DOT, y: DOT } });
  const { pictures } = scene as unknown as FakeScene;
  expect(pictures.get('ground')).toEqual({
    width: (AROUND.left + camp.width + AROUND.right) * DOTS,
    height: (AROUND.above + camp.height + AROUND.below) * DOTS,
  });
  const scenery = images('props');
  expect(scenery.some(({ x }) => x < -TILE)).toBe(true);
  expect(scenery.some(({ x }) => x > camp.width * TILE)).toBe(true);
  expect(scenery.some(({ y }) => y < -3 * TILE)).toBe(true);
  expect(scenery.some(({ y }) => y > camp.height * TILE)).toBe(true);
});

it('another zone brings its own ground and wood, and nothing of the last one stays', () => {
  const sand = zoneOf('sand');
  const { pictures } = scene as unknown as FakeScene;
  const there = { cats: [cat({ pos: { x: 42.5, y: 28.5 } })], zone: sand };
  show(there);
  const [grounds, wood] = [images('ground'), images('props').length];
  const size = pictures.get('ground');
  expect(grounds).toHaveLength(1);
  open();
  show();
  const before = [...images('ground'), ...images('props')];
  show({ ...there, nowMs: 16 });
  expect(before.every(({ isGone }) => isGone)).toBe(true);
  expect(images('ground')).toHaveLength(1);
  expect(images('props')).toHaveLength(wood);
  expect((scene as unknown as FakeScene).pictures.get('ground')).toEqual(size);
  expect(size?.width).toBe((AROUND.left + sand.width + AROUND.right) * DOTS);
});

it('the picture gives way to the display, and a press finds the same place in it', () => {
  const pos = { x: 0.5, y: 2.5 };
  const covers = [
    { from: 'left', reach: 300, spare: 0, start: 0, end: 540 },
    { from: 'top', reach: 200, spare: 40, start: 0, end: 960 },
  ] as const;
  const { main } = (scene as unknown as FakeScene).cameras;
  const atOf = (shown: SceneFrame['covers']) => {
    open();
    const { cameras, scale } = scene as unknown as FakeScene;
    show({ cats: [cat({ pos })], covers: shown });
    const view = new Camera().update({
      ...{ zone: 'camp', map: camp, screen: scale, zoom: 1, player: pos },
      ...{ heading: undefined, covers: shown, nowMs: 0, motion: true },
    });
    const { x, y, zoom } = cameras.main;
    expect({ x, y, zoom }).toEqual({
      ...{ x: view.x * TILE, y: view.y * TILE, zoom: view.tile / TILE },
    });
    // Where the paws are on the screen, in pixels.
    const paws = {
      x: (pos.x - view.x) * view.tile + scale.width / 2,
      y: (pos.y - view.y) * view.tile + scale.height / 2,
    };
    const found = scene.toWorld(paws.x, paws.y);
    expect(found?.x).toBeCloseTo(pos.x, 5);
    expect(found?.y).toBeCloseTo(pos.y, 5);
    return paws;
  };
  expect(main).toMatchObject({ x: 0, y: 0 });
  const [free, covered] = [atOf(undefined), atOf(covers)];
  expect(free.x).toBeLessThan(300);
  expect(free.y).toBeLessThan(200);
  expect(covered.x).toBeGreaterThan(300);
  expect(covered.y).toBeGreaterThan(200);
});

describe('the light of the hour', () => {
  it('lies on the ground, on the scenery and on all that lives', () => {
    const things = [{ id: 'mouse1', kind: 'mouse', pos: place, isOld: false }] as const;
    const prey = [...[{ id: 'animal1', kind: 'mouse', pos: place, facing: { x: 1, y: 0 } }]].map(
      (one) => ({ ...one, gait: 'still', notice: 0 }) as const,
    );
    const tintsOf = (minuteOfDay: number, nowMs: number) => {
      show({ things, prey, minuteOfDay, nowMs } as Partial<SceneFrame>);
      return {
        ground: images('ground').map(({ tint }) => tint),
        scenery: new Set(
          images('props')
            .filter(({ depth }) => depth > 0)
            .map(({ tint }) => tint),
        ),
        things: images('props')
          .filter(({ frame }) => frame.startsWith('thing/'))
          .map(({ tint }) => tint),
        cat: cats().map(({ tint }) => tint),
      };
    };
    expect(tintsOf(720, 0)).toEqual({
      ...{ ground: [WHITE], scenery: new Set([WHITE]), things: [WHITE], cat: [WHITE] },
    });
    // The evening comes while the cat stands in the same place.
    expect(tintsOf(0, 16)).toEqual({
      ground: [NIGHT.land],
      // The mouse stands between the trees.
      scenery: new Set([NIGHT.land, NIGHT.life]),
      things: [NIGHT.things],
      cat: [NIGHT.life],
    });
  });

  it('lays moonlight on the own cat alone, in the same picture and place', () => {
    const friend = cat({ id: 'birch', pos: { x: place.x + 1, y: place.y } });
    show({ cats: [cat(), friend] });
    expect(moons()).toEqual([]);
    const walk = { gait: 'walk', moving: true } as const;
    for (let step = 1; step < 20; step += 1) {
      const pos = { x: place.x + step * 0.1, y: place.y };
      show({ cats: [cat({ pos, ...walk }), friend], minuteOfDay: 0, nowMs: step * 16 });
      const [own] = cats();
      const [moon, ...others] = moons();
      if (!own || !moon) throw new Error('no moonlight');
      expect(others).toEqual([]);
      expect(moon).toMatchObject({ texture: `${own.texture}/moon`, x: own.x, y: own.y, alpha: 1 });
      // Right behind it and in front of everything that it hides.
      expect(own.depth - moon.depth).toBeGreaterThan(0);
      expect(own.depth - moon.depth).toBeLessThan(0.001);
    }
    // It comes with the dark and goes with it, and the outline of the settings replaces it.
    const late = lightAt(19 * 60 + 35, 'newleaf').dark;
    show({ minuteOfDay: 19 * 60 + 35, nowMs: 400 });
    expect(late).toBeGreaterThan(0.3);
    expect(late).toBeLessThan(0.7);
    expect(moons().map(({ alpha }) => alpha)).toEqual([late]);
    show({ minuteOfDay: 0, nowMs: 416, outline: true });
    expect(moons()).toEqual([]);
    show({ minuteOfDay: 720, nowMs: 432 });
    expect(moons()).toEqual([]);
    // It goes with its cat as well, if another game begins.
    show({ minuteOfDay: 0, nowMs: 448 });
    show({ cats: [cat({ id: 'somebody' })], minuteOfDay: 0, nowMs: 464 });
    expect(moons()).toHaveLength(1);
  });

  it('needs a veil only where no picture can be colored', () => {
    const veils = () => there().filter(({ kind, depth }) => kind === 'rectangle' && depth === 1e6);
    show({ minuteOfDay: 0 });
    expect(veils()).toEqual([]);
    open(phaser.CANVAS);
    show();
    expect(veils().map(({ isVisible }) => isVisible)).toEqual([false]);
    show({ minuteOfDay: 0, nowMs: 16 });
    expect(veils().map(({ isVisible, alpha }) => [isVisible, alpha])).toEqual([[true, 0.4]]);
  });

  it('brings fireflies in warm nights alone', () => {
    const glows = (changes: Partial<SceneFrame>) => {
      open();
      show(changes);
      return layer('glow').length > 0;
    };
    expect(glows({ minuteOfDay: 0 })).toBe(true);
    expect(glows({ minuteOfDay: 0, season: 'greenleaf' })).toBe(true);
    expect(glows({ minuteOfDay: 0, season: 'leafbare' })).toBe(false);
    expect(glows({ minuteOfDay: 720 })).toBe(false);
  });

  it('falls onto the high rock while the clan celebrates, and leaves fall there', () => {
    if (!rock) throw new Error('no high rock');
    const leaves = () => only(layer('air'), 'fillPoints').length;
    show();
    expect([layer('glow').length, leaves()]).toEqual([0, 0]);
    show({ feast: { x: rock.x, y: rock.y }, nowMs: 16 });
    show({ feast: { x: rock.x, y: rock.y }, nowMs: 3000 });
    expect(layer('glow').length).toBeGreaterThan(0);
    expect(leaves()).toBeGreaterThan(0);
    // The sun goes on for a moment, then it is an ordinary day again.
    show({ nowMs: 3016 });
    expect([layer('glow').length > 0, leaves()]).toEqual([true, 0]);
    show({ nowMs: 9000 });
    expect(layer('glow')).toEqual([]);
  });
});

describe('the own cat', () => {
  const walk = (at: number, changes: Partial<SceneFrame> = {}) => {
    const pos = { x: place.x + at * 0.07, y: place.y };
    show({ cats: [cat({ pos, gait: 'walk', moving: true })], nowMs: at * 16, ...changes });
  };

  it('tells of every step and leaves something behind it', () => {
    for (let at = 0; at < 60; at += 1) walk(at);
    // Four tiles are almost four rounds of the paws.
    expect(steps.length).toBeGreaterThanOrEqual(7);
    expect(steps.length).toBeLessThanOrEqual(8);
    expect(new Set(steps.map(({ tread }) => tread))).toEqual(new Set(['walk']));
    expect(layer('marks').length).toBeGreaterThan(0);
    // Nothing of it stays.
    show({ cats: [cat({ pos: { x: place.x + 4.13, y: place.y } })], nowMs: 5000 });
    expect(layer('marks')).toEqual([]);
  });

  it('is heard without motion as well, but then leaves nothing behind it', () => {
    for (let at = 0; at < 60; at += 1) {
      walk(at, { motion: false });
      expect(layer('marks')).toEqual([]);
    }
    expect(steps.length).toBeGreaterThanOrEqual(7);
  });

  it('is drawn with all near it, while those far away cost nothing', () => {
    const [near, far] = [
      cat({ id: 'birch', pos: { x: place.x + 3, y: place.y } }),
      cat({ id: 'leader', pos: { x: place.x + 23, y: place.y } }),
    ];
    show({ cats: [cat(), near, far] });
    const visible = (kind: string) =>
      there().filter((one) => one.kind === kind && one.isVisible && one.texture !== 'props');
    // The ground is the third picture.
    expect([visible('ellipse').length, visible('image').length]).toEqual([2, 3]);
    show({ cats: [cat(), near, { ...far, pos: near.pos }], nowMs: 16 });
    expect([visible('ellipse').length, visible('image').length]).toEqual([3, 4]);
    show({ cats: [cat(), near, far], nowMs: 32 });
    expect([visible('ellipse').length, visible('image').length]).toEqual([2, 3]);
  });

  it('gives back the pictures that it no longer wears', () => {
    const { pictures } = scene as unknown as FakeScene;
    const facings = [-1, 1].flatMap((way) => [
      { x: way, y: 0 },
      { x: 0, y: way },
    ]);
    const { baseColor: colors, pattern: patterns, body: bodies } = APPEARANCE_OPTIONS;
    const looks = bodies.flatMap((body) =>
      colors.flatMap((baseColor) =>
        patterns.map((pattern) => ({ ...appearance, body, baseColor, pattern })),
      ),
    );
    const names = new Set<string>();
    for (const look of looks.slice(0, 60)) {
      for (const facing of facings) {
        show({ cats: [cat({ look, facing })], minuteOfDay: 0, nowMs: names.size * 16 });
        for (const { texture } of dressed()) names.add(texture);
      }
    }
    expect(names.size).toBeGreaterThan(CAT_FRAMES + 20);
    // Those and the pictures of the ground and of everything that stands on it.
    expect(pictures.size).toBe(CAT_FRAMES + 2);
  });

  it('is pressed together by a catch, and nobody else is', () => {
    const other = cat({ id: 'birch', pos: { x: place.x + 2, y: place.y } });
    const scalesAt = (nowMs: number, motion = true) => {
      show({ cats: [cat(), other], effects: [effect('caught')], nowMs, motion });
      return cats().map(({ scale }) => scale);
    };
    const still = { x: 1, y: 1 };
    const [own, others] = scalesAt(70);
    expect(own?.x).toBeGreaterThan(1);
    expect(own?.y).toBeLessThan(1);
    expect(others).toEqual(still);
    expect(scalesAt(90, false)).toEqual([still, still]);
    expect(scalesAt(EFFECT_MS.caught + 10)).toEqual([still, still]);
  });

  it('holds still for a moment when it has caught something', () => {
    const effects = [effect('caught', { startMs: 100 })];
    const placeAt = (nowMs: number, motion = true) => {
      const pos = { x: place.x + nowMs / 1000, y: place.y };
      show({ cats: [cat({ pos })], effects, nowMs, motion });
      return (cats()[0]?.x ?? 0) / TILE - place.x;
    };
    placeAt(80);
    const first = placeAt(104);
    expect(first).toBeCloseTo(0.1, 1);
    for (const nowMs of [112, 130, 158]) expect(placeAt(nowMs)).toBe(first);
    expect(placeAt(166)).toBeGreaterThan(first);

    open();
    const moved = [80, 104, 130].map((nowMs) => placeAt(nowMs, false));
    expect(new Set(moved).size).toBe(3);
  });
});

describe('what has just happened', () => {
  /** Whether something is drawn so many pixels above this place. */
  const isDrawnAt = (name: Parameters<typeof layer>[0], { x, y }: Vec2, height: number) =>
    layer(name).some(({ args: [first, second] }) => {
      const points = Array.isArray(first) ? (first as Vec2[]) : [{ x: first, y: second } as Vec2];
      return points.some((at) => Math.hypot(at.x - x * TILE, at.y - (y * TILE - height)) < 20);
    });

  it('can be seen where it was', () => {
    const pos = { x: place.x + 3, y: place.y };
    for (const kind of ['caught', 'missed', 'delivered'] as const) {
      open();
      show({ effects: [effect(kind, { pos })], nowMs: 90 });
      expect(isDrawnAt('air', pos, 0), kind).toBe(kind !== 'delivered');
      show({ nowMs: 106 });
      expect(layer('air'), kind).toEqual([]);
    }
  });

  it('lets a piece glide to the pile, and a catch to the one that has it', () => {
    const [from, to] = [place, { x: place.x + 3, y: place.y - 2 }];
    /** How far it has come at each of these moments, from 0 to 1. Empty if there is none. */
    const wayOf = (kind: 'caught' | 'delivered', motion = true) => {
      open();
      const effects = [effect(kind, { pos: from, glide: { kind: 'mouse', to } })];
      return [0, 0.3, 0.5, 0.9].flatMap((share) => {
        show({ effects, nowMs: share * EFFECT_MS[kind], motion });
        const pieces = images('props').filter(({ depth }) => depth === AIR);
        return pieces.map(({ x }) => x);
      });
    };
    const AIR = 1e6 + 2;
    const shares = (xs: number[]) => xs.map((x) => (x - (xs[0] ?? 0)) / TILE / (to.x - from.x));
    const delivered = shares(wayOf('delivered'));
    for (const [at, share] of [0, 0.216, 0.5, 0.972].entries()) {
      expect(delivered[at]).toBeCloseTo(share, 2);
    }
    // Without motion it just lies there.
    expect(wayOf('delivered', false)).toEqual([]);
    // First the catch lies at the paws, then the cat takes it up.
    const caught = shares(wayOf('caught'));
    expect(caught.slice(0, 3)).toEqual([0, 0, 0]);
    expect(caught[3]).toBeGreaterThan(0.7);
    expect(shares(wayOf('caught', false))).toEqual([0, 0, 0, 0]);
    // By night it lies in the same light as all that lives.
    open();
    const effects = [effect('caught', { pos: from, glide: { kind: 'mouse', to } })];
    show({ effects, nowMs: 100, minuteOfDay: 0 });
    const pieces = images('props').filter(({ depth }) => depth === AIR);
    expect(pieces.map(({ tint }) => tint)).toEqual([NIGHT.life]);
  });

  it('shows a heart over the friend and strokes over those who call', () => {
    const friend = cat({ id: 'birch', pos: { x: place.x + 2, y: place.y } });
    show({ cats: [cat(), friend] });
    expect(layer('badge')).toEqual([]);
    show({ cats: [cat(), friend], effects: [effect('bond', { cat: 'birch' })], nowMs: 300 });
    expect(isDrawnAt('badge', friend.pos, 46)).toBe(true);
    const calls = Array.from({ length: 9 }, (_, turn) => {
      show({ cats: [cat(), { ...friend, isCalling: true }], nowMs: 1000 + turn * 100 });
      return isDrawnAt('badge', friend.pos, 46);
    });
    // In between it takes a breath.
    expect(new Set(calls)).toEqual(new Set([true, false]));
  });
});

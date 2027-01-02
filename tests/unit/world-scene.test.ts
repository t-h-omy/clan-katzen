import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import type { Footfall } from '../../src/game/core/sound.ts';
import type { SceneCat, SceneEffect, SceneFrame } from '../../src/game/core/stage.ts';
import type { Vec2 } from '../../src/game/core/state.ts';
import { APPEARANCE_OPTIONS } from '../../src/game/core/state.ts';
import type { Detail } from '../../src/game/core/terrain.ts';
import { DETAIL_RULES } from '../../src/game/core/terrain.ts';
import { ATLAS } from '../../src/game/presentation/world/atlas.ts';
import { Camera } from '../../src/game/presentation/world/camera.ts';
import { AROUND, DOT, DOTS, TILE } from '../../src/game/presentation/world/ground.ts';
import { lightAt } from '../../src/game/presentation/world/light.ts';
import type { HirePainter } from '../../src/game/presentation/world/painter.ts';
import type { PropKind } from '../../src/game/presentation/world/props.ts';
import { paintProp, propsOf } from '../../src/game/presentation/world/props.ts';
import { EFFECT_MS } from '../../src/game/presentation/world/signs.ts';
import { CAT_FRAMES, WorldScene } from '../../src/game/presentation/world/world-scene.ts';
import { sliceGame } from '../fixtures/game.ts';
import type { FakeBlitter, FakeBob, FakeObject, FakeScene } from '../fixtures/phaser.ts';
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
  ...{ nowMs: 0, zone: camp, next: undefined },
  ...{ minuteOfDay: 720, season: 'newleaf', isResting: false },
  ...{ feast: undefined, cats: [cat()], things: [], prey: [], ball: undefined, aim: undefined },
  ...{ smells: undefined, wind: undefined, effects: [], zoom: 1, motion: true, outline: false },
  ...{ target: undefined, waypoint: undefined, focus: undefined, covers: undefined },
  ...{ heading: undefined, isNew: false },
};
const effect = (kind: SceneEffect['kind'], changes: Partial<SceneEffect> = {}): SceneEffect => ({
  ...{ id: 1, kind, startMs: 0, pos: { x: place.x + 1, y: place.y } },
  ...changes,
});

const painted = new Map<string, ReturnType<typeof paintProp>>();
const pictureOf = (kind: PropKind, variant: number) => {
  const name = `${kind}/${variant}`;
  const picture = painted.get(name) ?? paintProp(kind, variant);
  painted.set(name, picture);
  return picture;
};

let steps: Footfall[];
let scene: WorldScene;
let made: FakeObject[];
/** A new scene, as Phaser would start it. */
function open(renderer = phaser.WEBGL, hire?: HirePainter) {
  phaser.Scene.renderer = renderer;
  steps = [];
  scene = new WorldScene((step) => steps.push(step), hire);
  made = (scene as unknown as FakeScene).all;
  scene.create();
}
/** The next picture. */
const show = (changes: Partial<SceneFrame> = {}) => {
  scene.show({ ...calm, ...changes });
  scene.update();
};
/** The first pictures of a zone, until all of it can be seen. */
const arrive = (changes: Partial<SceneFrame> = {}) => {
  for (let count = 0; count < 4; count += 1) show(changes);
};
const there = () => made.filter(({ isGone }) => !isGone);
const images = (texture: string) =>
  there().filter((one) => one.kind === 'image' && one.texture === texture);
const isLand = ({ texture }: FakeObject) => texture.startsWith('ground/');
/** The pieces of the floor that have been shown so far. */
const land = () => there().filter(isLand);
/** What stands near enough to be seen. */
const scenery = () => there().filter((one): one is FakeBob => one.kind === 'bob' && one.isVisible);
/** The cats wear pictures of their own, each with a name made from its look. */
const dressed = () =>
  there().filter(
    (one) => one.kind === 'image' && !isLand(one) && !['props', ''].includes(one.texture),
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

const corners = (zone: typeof camp) => {
  const [right, bottom] = [zone.width - 1, zone.height - 1];
  const [middle, half] = [zone.width / 2, zone.height / 2];
  return [0, half, bottom].flatMap((y) => [0, middle, right].map((x) => ({ x, y })));
};

it('ground and wood go on beside the map, each in its place', () => {
  const seen: FakeObject[] = [];
  const wood: { x: number; y: number }[] = [];
  const { pictures } = scene as unknown as FakeScene;
  corners(camp).forEach((pos, at) => {
    show({ cats: [cat({ pos })], nowMs: at * 1000, motion: false });
    wood.push(...scenery().map(({ x, y }) => ({ x, y })));
  });
  seen.push(...land());
  // The pieces lie side by side and together have the size of the whole.
  const parts = seen.map(({ texture, x, y, scale }) => {
    const { width = 0, height = 0 } = pictures.get(texture) ?? {};
    expect(scale).toEqual({ x: DOT, y: DOT });
    return { left: x, top: y, right: x + width * DOT, bottom: y + height * DOT };
  });
  const whole = {
    left: -AROUND.left * TILE,
    top: -AROUND.above * TILE,
    right: (camp.width + AROUND.right) * TILE,
    bottom: (camp.height + AROUND.below) * TILE,
  };
  expect(Math.min(...parts.map(({ left }) => left))).toBe(whole.left);
  expect(Math.min(...parts.map(({ top }) => top))).toBe(whole.top);
  expect(Math.max(...parts.map(({ right }) => right))).toBe(whole.right);
  expect(Math.max(...parts.map(({ bottom }) => bottom))).toBe(whole.bottom);
  const area = parts.reduce(
    (sum, { left, right, top, bottom }) => sum + (right - left) * (bottom - top),
    0,
  );
  expect(area).toBe((whole.right - whole.left) * (whole.bottom - whole.top));
  expect(wood.some(({ x }) => x < -TILE)).toBe(true);
  expect(wood.some(({ x }) => x > camp.width * TILE)).toBe(true);
  expect(wood.some(({ y }) => y < -3 * TILE)).toBe(true);
  expect(wood.some(({ y }) => y > camp.height * TILE)).toBe(true);
});

it('everything that reaches into the picture is there, and only what is near it', () => {
  const { main } = (scene as unknown as FakeScene).cameras;
  const { width, height } = (scene as unknown as FakeScene).scale;
  for (const zone of content.zones) {
    open();
    const { cameras } = scene as unknown as FakeScene;
    const all = propsOf(zone, AROUND).map(({ kind, variant, x, y }) => {
      const { anchor, raster } = pictureOf(kind, variant);
      const [left, top] = [x - anchor.x, y - anchor.y];
      return { left, top, right: left + raster.width, bottom: top + raster.height };
    });
    corners(zone).forEach((pos, at) => {
      show({ zone, cats: [cat({ pos })], nowMs: at * 1000, motion: false });
      const view = cameras.main;
      const [halfWidth, halfHeight] = [width / 2 / view.zoom, height / 2 / view.zoom];
      const needed = all.filter(
        ({ left, top, right, bottom }) =>
          right > view.x - halfWidth &&
          left < view.x + halfWidth &&
          bottom > view.y - halfHeight &&
          top < view.y + halfHeight,
      );
      const placed = new Set(scenery().map(({ x, y }) => `${x}/${y}`));
      const missing = needed.filter(({ left, top }) => !placed.has(`${left}/${top}`));
      expect(missing, `${zone.id} at ${pos.x}/${pos.y}`).toEqual([]);
      // A forest of thousands of trees would take most of the time for a picture.
      expect(scenery().length).toBeLessThan(needed.length * 1.7 + 60);
    });
  }
  expect(main).toBeDefined();
});

it('what stands farther south lies in front, and each row in front of the last one', () => {
  arrive({ zone: zoneOf('oak'), cats: [cat({ pos: { x: 48, y: 30 } })] });
  const rows = there().filter((one): one is FakeBlitter => one.kind === 'blitter' && one.isVisible);
  expect(rows.length).toBeGreaterThan(10);
  const walkable = new Set<string>();
  for (const { depth, children } of rows.filter((row) => row.depth > 0)) {
    for (const { frame, y, isVisible } of children.list) {
      if (!isVisible) continue;
      const [kind = '', variant] = frame.split('/');
      const foot = y + pictureOf(kind as PropKind, Number(variant)).anchor.y;
      // No cat gets closer to a trunk than this. Through a fern it walks, right up to its foot.
      const isSolid = kind === 'cliff' || DETAIL_RULES[kind as Detail].solid === true;
      if (!isSolid) walkable.add(kind);
      expect(Math.abs(foot - depth), frame).toBeLessThanOrEqual(isSolid ? 4 : 0);
    }
  }
  expect([...walkable]).toEqual(expect.arrayContaining(['bush', 'fern']));
});

describe('the first pictures of a zone', () => {
  const colors = APPEARANCE_OPTIONS.baseColor.filter((color) => color !== appearance.baseColor);
  const friends = colors.map((baseColor, at) =>
    cat({
      id: `friend${at}`,
      look: { ...appearance, baseColor },
      pos: { x: place.x + 1 + at / 2, y: place.y },
    }),
  );
  const seen = () => [cats().filter(({ isVisible }) => isVisible).length, scenery().length > 0];

  it('come out of the dark, and no single one has to bring everything', () => {
    const pictures = [0, 16, 32, 48, 64, 80].map((nowMs) => {
      show({ cats: [cat(), ...friends], nowMs });
      return seen();
    });
    expect(land().length).toBeGreaterThan(0);
    expect(pictures).toEqual([
      [1, false],
      [1, false],
      [1, true],
      [4, true],
      [7, true],
      [8, true],
    ]);
    // Nothing of the wood stays while the next zone is still dark.
    show({ cats: [cat({ pos: { x: 42.5, y: 28.5 } })], zone: zoneOf('sand'), nowMs: 96 });
    const rows = there().filter(({ kind }) => kind === 'blitter');
    expect(rows.filter(({ isVisible }) => isVisible)).toEqual([]);
  });

  it('show everything at once where nothing moves, only the cats take turns', () => {
    const still = { cats: [cat(), ...friends], motion: false };
    show(still);
    expect(seen()).toEqual([4, true]);
    show(still);
    show(still);
    expect(seen()).toEqual([8, true]);
  });
});

it('another zone brings its own ground and wood, and nothing of the last one stays', () => {
  const sand = zoneOf('sand');
  const there = { cats: [cat({ pos: { x: 42.5, y: 28.5 } })], zone: sand };
  const picture = () => {
    const { pictures } = scene as unknown as FakeScene;
    return {
      land: land().map(({ texture, x, y }) => ({ texture, x, y, ...pictures.get(texture) })),
      wood: scenery()
        .map(({ x, y, frame, parent }) => `${parent.depth} ${frame} ${x}/${y}`)
        .sort(),
      kept: [...pictures.keys()].filter((key) => key.startsWith('ground/')).length,
    };
  };
  show(there);
  const first = picture();
  expect(first.land.length).toBeGreaterThan(0);
  expect(first.kept).toBe(first.land.length);
  open();
  show();
  const before = land();
  show({ ...there, nowMs: 16 });
  expect(before.every(({ isGone }) => isGone)).toBe(true);
  expect(picture()).toEqual(first);
});

it('uses the time of the title to paint what stands in all zones, a little with every picture', () => {
  open();
  const { pictures } = scene as unknown as FakeScene;
  let count = 0;
  // Without any time left nothing happens, however long the title is shown.
  for (let at = 0; at < 500; at += 1) {
    scene.show(undefined, at % 2 ? 0 : -3);
    scene.update();
  }
  expect(pictures.size).toBe(0);
  while (!pictures.has(ATLAS) && count < 5000) {
    scene.show(undefined, 4);
    scene.update();
    count += 1;
  }
  expect(count).toBeGreaterThan(3);
  const atlas = pictures.get(ATLAS);
  arrive();
  expect(pictures.get(ATLAS)).toBe(atlas);
  expect(there().some(({ kind }) => kind === 'blitter')).toBe(true);
});

describe('the floor of the next zone', () => {
  const sand = zoneOf('sand');
  const inSand = { zone: sand, cats: [cat({ pos: { x: 42.5, y: 28.5 } })] };
  /** Somebody who paints only when told to. */
  function hired() {
    const orders: string[] = [];
    let tell: Parameters<HirePainter>[0] | undefined;
    let isGone = false;
    open(phaser.WEBGL, (onPainted) => {
      tell = onPainted;
      return { order: ({ id }) => orders.push(id), close: () => (isGone = true) };
    });
    /** One single small piece, so that it can be recognized. */
    const paint = (id: string) => {
      const raster = { width: 50, height: 10, data: new Uint8ClampedArray(2000) };
      const middle = { x: (AROUND.left + 42) * DOTS, y: (AROUND.above + 28) * DOTS };
      tell?.(id, [{ ...middle, raster }]);
    };
    return { orders, paint, isClosed: () => isGone };
  }

  it('is painted ahead by somebody else, once', () => {
    const { orders, paint } = hired();
    show();
    expect(orders).toEqual([]);
    for (let at = 1; at < 5; at += 1) show({ next: sand, nowMs: at * 16 });
    expect(orders).toEqual(['sand']);
    paint('sand');
    show({ next: sand, nowMs: 100 });
    expect(orders).toEqual(['sand']);
    show({ ...inSand, next: camp, nowMs: 116 });
    const { pictures } = scene as unknown as FakeScene;
    expect(land().map(({ texture }) => pictures.get(texture))).toEqual([{ width: 50, height: 10 }]);
    // The way back needs no painter.
    expect(orders).toEqual(['sand']);
  });

  it('is painted ahead for the place where the game will begin', () => {
    const { orders, paint } = hired();
    scene.prepare(sand);
    scene.prepare(sand);
    expect(orders).toEqual(['sand']);
    paint('sand');
    show(inSand);
    const { pictures } = scene as unknown as FakeScene;
    expect(land().map(({ texture }) => pictures.get(texture))).toEqual([{ width: 50, height: 10 }]);
  });

  it('is painted at once if it is not ready, or if nobody can be hired', () => {
    const { orders } = hired();
    show({ next: sand });
    show({ ...inSand, nowMs: 16 });
    expect(orders).toEqual(['sand']);
    expect(land().length).toBeGreaterThan(1);
    let asked = 0;
    open(phaser.WEBGL, () => {
      asked += 1;
      throw new Error('no workers here');
    });
    for (let at = 0; at < 3; at += 1) show({ next: sand, nowMs: at * 16 });
    show({ ...inSand, nowMs: 100 });
    expect(asked).toBe(1);
    expect(land().length).toBeGreaterThan(1);
  });

  it('is forgotten when enough others have come, and the painter goes with the world', () => {
    const { orders, paint, isClosed } = hired();
    const others = content.zones.filter(({ id }) => id !== 'camp');
    show();
    others.forEach((next, at) => {
      show({ next, nowMs: at * 16 + 16 });
      paint(next.id);
    });
    expect(orders).toEqual(others.map(({ id }) => id));
    show({ next: others.at(-1), nowMs: 500 });
    expect(orders).toHaveLength(others.length);
    show({ next: others[0], nowMs: 516 });
    expect(orders).toHaveLength(others.length + 1);
    scene.close();
    expect(isClosed()).toBe(true);
  });

  it('reaches the graphics card piece by piece', () => {
    show({ zone: zoneOf('oak'), cats: [cat({ pos: { x: 20.5, y: 30.5 } })], motion: false });
    const counts = [land().length];
    for (let at = 1; at < 20; at += 1) {
      const pos = { x: 20.5 + at, y: 30.5 };
      show({ zone: zoneOf('oak'), cats: [cat({ pos })], nowMs: at * 100, motion: false });
      counts.push(land().length);
    }
    const steps = counts.slice(1).map((count, at) => count - (counts[at] ?? 0));
    expect(Math.max(...steps)).toBe(1);
    expect(counts.at(-1)).toBeGreaterThan(counts[0] ?? 0);
  });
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
    arrive();
    const tintsOf = (minuteOfDay: number, nowMs: number) => {
      show({ things, prey, minuteOfDay, nowMs } as Partial<SceneFrame>);
      return {
        ground: new Set(land().map(({ tint }) => tint)),
        scenery: new Set(scenery().map(({ tint }) => tint)),
        mouse: images('props')
          .filter(({ depth }) => depth > 0)
          .map(({ tint }) => tint),
        things: images('props')
          .filter(({ frame }) => frame.startsWith('thing/'))
          .map(({ tint }) => tint),
        cat: cats().map(({ tint }) => tint),
      };
    };
    expect(tintsOf(720, 0)).toEqual({
      ...{ ground: new Set([WHITE]), scenery: new Set([WHITE]) },
      ...{ mouse: [WHITE], things: [WHITE], cat: [WHITE] },
    });
    // The evening comes while the cat stands in the same place.
    expect(tintsOf(0, 16)).toEqual({
      ground: new Set([NIGHT.land]),
      scenery: new Set([NIGHT.land]),
      mouse: [NIGHT.life],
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
    const leaves = () => layer('air').length;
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
    arrive({ cats: [cat(), near, far] });
    const visible = (kind: string) =>
      there().filter(
        (one) => one.kind === kind && one.isVisible && one.texture !== 'props' && !isLand(one),
      );
    expect([visible('ellipse').length, visible('image').length]).toEqual([2, 2]);
    show({ cats: [cat(), near, { ...far, pos: near.pos }], nowMs: 16 });
    expect([visible('ellipse').length, visible('image').length]).toEqual([3, 3]);
    show({ cats: [cat(), near, far], nowMs: 32 });
    expect([visible('ellipse').length, visible('image').length]).toEqual([2, 2]);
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
    const others = [...pictures.keys()].filter((key) => key === 'props' || /^ground/.test(key));
    expect(pictures.size - others.length).toBe(CAT_FRAMES);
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

describe('the ball of moss', () => {
  const balls = () => images('props').filter(({ frame }) => frame.startsWith('ball/'));
  const at = (x: number, rolled = 0) => ({
    ball: { pos: { x, y: place.y + 1 }, rolled, isSought: false },
  });

  it('is one picture that turns while it rolls, and lies among all else in its depth', () => {
    show();
    expect(balls()).toEqual([]);
    const turns = Array.from({ length: 24 }, (_, step) => {
      show(at(place.x + 1 + step / 12, step / 12));
      const [ball, ...more] = balls();
      expect(more).toEqual([]);
      expect(ball).toMatchObject({ isVisible: true, depth: (place.y + 1) * TILE });
      return ball?.frame;
    });
    expect(new Set(turns).size).toBe(8);
    const [ball] = balls();
    expect(Math.abs((ball?.x ?? 0) - (place.x + 1 + 23 / 12) * TILE)).toBeLessThan(24);
  });

  it('is gone without its lesson and comes back as the same picture', () => {
    show(at(place.x));
    show();
    expect(balls().map(({ isVisible }) => isVisible)).toEqual([false]);
    show(at(place.x));
    expect(balls().map(({ isVisible }) => isVisible)).toEqual([true]);
  });

  it('lies in the light of the hour like all that lives', () => {
    show({ ...at(place.x), minuteOfDay: 0 });
    expect(balls()[0]?.tint).toBe(NIGHT.life);
  });
});

describe('what has just happened', () => {
  /** Whether something is drawn so many pixels above this place. */
  const isDrawnAt = (name: Parameters<typeof layer>[0], { x, y }: Vec2, height: number) =>
    layer(name).some(({ args: [first, second] }) => {
      const points = Array.isArray(first) ? (first as Vec2[]) : [{ x: first, y: second } as Vec2];
      return points.some((at) => Math.hypot(at.x - x * TILE, at.y - (y * TILE - height)) < 20);
    });

  it('leads a beginner: a board, an arrow on the ground and a sign above the ball', () => {
    const pos = { x: place.x + 3, y: place.y };
    const ball = { pos, rolled: 0, isSought: false };
    const isHelped = () => [
      isDrawnAt('badge', place, 58),
      layer('marks').length > 0,
      isDrawnAt('badge', pos, 32),
    ];
    show({ ball });
    expect(isHelped()).toEqual([false, false, false]);
    show({ ball, isNew: true });
    expect(isHelped()).toEqual([true, false, false]);
    show({ ball, heading: { x: 1, y: 0 } });
    expect(isHelped()).toEqual([false, true, false]);
    show({ ball: { ...ball, isSought: true } });
    expect(isHelped()).toEqual([false, false, true]);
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

import type { Herb, PreyKind } from '../../core/state.ts';
import { HERBS, PREY_KINDS } from '../../core/state.ts';
import { DOT } from './ground.ts';
import type { Prop, Shades } from './sketch.ts';
import { Sketch } from './sketch.ts';

/** Small things a cat can carry: prey lying on its side and wild herbs. */
export type ThingKind = PreyKind | Herb;
export const THING_KINDS: readonly ThingKind[] = [...PREY_KINDS, ...HERBS];

const MOUSE: Shades = [0x54443a, 0x6f5b4a, 0x8d7560, 0xb09880];
const VOLE: Shades = [0x4c3328, 0x694634, 0x875f45, 0xa98062];
const SHREW: Shades = [0x37373c, 0x4c4c52, 0x67666b, 0x89878a];
const SQUIRREL: Shades = [0x77381d, 0x9c4c25, 0xc06a34, 0xdf9455];
const THRUSH: Shades = [0x4d3b2a, 0x6b5238, 0x8a6c49, 0xad8d63];
const SPARROW: Shades = [0x54402f, 0x745638, 0x93724d, 0xb8976c];
const RABBIT: Shades = [0x5d5145, 0x7d6e5c, 0x9d8c75, 0xc0b096];
const FROG: Shades = [0x35582b, 0x4c7a36, 0x6b9c45, 0x97c164];
const CREAM: Shades = [0xa99a7c, 0xc7b998, 0xe2d7b8, 0xf6efd9];
const STEM: Shades = [0x355f31, 0x4a7d3d, 0x67994b, 0x8db865];
const JUNIPER: Shades = [0x1f4236, 0x2c5a45, 0x3f7657, 0x60966f];
const BARK = [0x4d392c, 0x755a45] as const;
const [PINK, EYE, BEAK, WEB] = [0xd59a90, 0x15100e, 0xd9a441, 0xf2f4ee];

/** `foot` is the lowest row, `x` the middle. */
type Paint = (sketch: Sketch, x: number, foot: number) => void;
interface Plan {
  width: number;
  height: number;
  paint: Paint;
  /** Light shines through, so it gets no rim. */
  isOpen?: true;
}

/** Everything small with fur: body, head to the left, ear, eye and a thin tail. */
const rodent =
  (shades: Shades, { snout = 0, tail = 6, size = 3 } = {}): Paint =>
  (sketch, x, foot) => {
    for (let at = 0; at < tail; at += 1) {
      sketch.dot(x + size + at, foot - 1 - (at > tail / 2 ? 1 : 0), PINK);
    }
    sketch.blob(x, foot - size * 0.8, size + 1.2, size * 0.85, shades, 3);
    sketch.blob(x - size - 1, foot - size * 0.7, 2.2, 1.8, shades, 5);
    for (let at = 0; at <= snout; at += 1) sketch.dot(x - size - 3 - at, foot - 1, shades[2]);
    sketch.dot(x - size - 3 - snout, foot - 1, PINK);
    sketch.dot(x - size, foot - size - 1, PINK);
    sketch.dot(x - size - 2, foot - 2, EYE);
    sketch.dot(x - 1, foot, PINK);
    sketch.dot(x + 2, foot, PINK);
  };
/** A bird on its side, the beak to the left. */
const bird =
  (shades: Shades, size: number, isSpeckled: boolean): Paint =>
  (sketch, x, foot) => {
    for (let at = 0; at < 4; at += 1) sketch.dot(x + size + at, foot - 3 - (at >> 1), shades[1]);
    for (let at = 0; at < 3; at += 1) sketch.dot(x + size + at, foot - 2, shades[0]);
    sketch.blob(x, foot - size * 0.85, size + 1, size * 0.9, shades, 7);
    sketch.blob(x - 1, foot - 1.4, size - 0.6, 1.6, CREAM, 9);
    sketch.blob(x - size - 0.4, foot - size + 0.4, 2, 1.9, shades, 11);
    sketch.dot(x - size - 3, foot - size + 1, BEAK);
    sketch.dot(x - size - 1, foot - size, EYE);
    if (isSpeckled) for (const at of [-2, 0, 2]) sketch.dot(x + at, foot - 1, shades[0]);
    sketch.line(x + 1, foot, x + 3, foot, BEAK);
  };
const stem = (sketch: Sketch, x: number, foot: number, lean: number, tall: number) => {
  sketch.line(x, foot, x + lean, foot - tall, STEM[1]);
};

const PLANS: Record<ThingKind, Plan> = {
  mouse: { width: 22, height: 12, paint: rodent(MOUSE) },
  vole: { width: 20, height: 12, paint: rodent(VOLE, { tail: 3, size: 3.4 }) },
  shrew: { width: 22, height: 11, paint: rodent(SHREW, { snout: 1, tail: 4, size: 2.8 }) },
  squirrel: {
    width: 30,
    height: 20,
    paint(sketch, x, foot) {
      // The tail curls back over the body, with a dark gap so that it reads as a tail.
      sketch.blob(x + 9, foot - 4, 3, 4.4, SQUIRREL, 13);
      sketch.blob(x + 9, foot - 10, 3.4, 3.4, SQUIRREL, 15);
      sketch.blob(x + 5, foot - 12, 2.2, 1.8, SQUIRREL, 17);
      sketch.line(x + 5, foot - 1, x + 6, foot - 8, 0x3f1d10);
      sketch.blob(x, foot - 3.2, 5, 3.4, SQUIRREL, 19);
      sketch.blob(x - 6, foot - 4.4, 3, 2.6, SQUIRREL, 21);
      sketch.box(x - 6, foot - 8, 1, 2, SQUIRREL[1]);
      sketch.box(x - 4, foot - 8, 1, 2, SQUIRREL[2]);
      sketch.blob(x - 1, foot - 1, 3.4, 1.3, CREAM, 23);
      sketch.dot(x - 7, foot - 5, EYE);
      sketch.dot(x - 9, foot - 4, PINK);
      sketch.line(x - 4, foot, x - 2, foot, SQUIRREL[1]);
      sketch.line(x + 2, foot, x + 4, foot, SQUIRREL[1]);
    },
  },
  thrush: { width: 24, height: 14, paint: bird(THRUSH, 4.4, true) },
  sparrow: { width: 20, height: 12, paint: bird(SPARROW, 3.2, false) },
  rabbit: {
    width: 32,
    height: 18,
    paint(sketch, x, foot) {
      sketch.blob(x + 9, foot - 4, 2, 2, CREAM, 19);
      sketch.blob(x + 1, foot - 4.6, 8, 4.8, RABBIT, 21);
      sketch.blob(x - 8, foot - 4, 3.4, 3, RABBIT, 23);
      for (const lift of [0, 2]) {
        sketch.box(x - 7, foot - 8 - lift, 6, 1, RABBIT[lift ? 3 : 2]);
        sketch.box(x - 6, foot - 7 - lift, 4, 1, PINK);
      }
      sketch.blob(x + 1, foot - 1, 5, 1.4, CREAM, 25);
      sketch.dot(x - 9, foot - 5, EYE);
      sketch.dot(x - 11, foot - 3, PINK);
      sketch.line(x - 4, foot, x - 1, foot, RABBIT[3]);
      sketch.line(x + 4, foot, x + 8, foot, RABBIT[3]);
    },
  },
  frog: {
    width: 22,
    height: 12,
    paint(sketch, x, foot) {
      sketch.blob(x, foot - 2.8, 4.8, 2.8, FROG, 27);
      sketch.blob(x - 4, foot - 3.6, 2.2, 2, FROG, 28);
      sketch.blob(x - 1, foot - 0.6, 3.6, 1.1, CREAM, 29);
      sketch.line(x + 3, foot - 2, x + 7, foot - 3, FROG[2]);
      sketch.line(x + 7, foot - 3, x + 4, foot, FROG[1]);
      sketch.line(x + 4, foot, x + 8, foot, FROG[2]);
      sketch.line(x - 3, foot - 1, x - 5, foot, FROG[1]);
      sketch.dot(x - 4, foot - 5, FROG[3]);
      sketch.dot(x - 5, foot - 4, EYE);
    },
  },
  marigold: {
    width: 18,
    height: 18,
    paint(sketch, x, foot) {
      for (const [lean, tall] of [
        [-5, 8],
        [0, 12],
        [5, 9],
      ] as const) {
        stem(sketch, x, foot, lean, tall);
        const [u, v] = [x + lean, foot - tall];
        sketch.blob(u, v, 2.4, 2, [0xb85a12, 0xdc7c18, 0xf39a24, 0xffc04a], lean + 31);
        sketch.dot(u, v, 0x8a3f0c);
      }
      sketch.blob(x - 3, foot - 2, 2.6, 1.2, STEM, 33);
      sketch.blob(x + 3, foot - 3, 2.6, 1.2, STEM, 35);
    },
  },
  cobweb: {
    width: 22,
    height: 22,
    isOpen: true,
    paint(sketch, x, foot) {
      // Spun into the fork of a dead twig.
      for (const side of [-1, 1]) {
        sketch.line(x, foot, x + side * 4, foot - 8, BARK[0]);
        sketch.line(x + side * 4, foot - 8, x + side * 8, foot - 16, BARK[0]);
        sketch.line(x + side, foot, x + side * 5, foot - 8, BARK[1]);
        sketch.line(x + side * 5, foot - 8, x + side * 9, foot - 16, BARK[1]);
      }
      const [cx, cy] = [x, foot - 10];
      const rim = [
        [-7, -5],
        [0, -7],
        [7, -5],
        [4, 2],
        [0, 6],
        [-4, 2],
      ] as const;
      rim.forEach(([u, v], index) => {
        const [nextU, nextV] = rim[(index + 1) % rim.length] ?? [0, 0];
        sketch.line(cx, cy, cx + u, cy + v, 0xbfc9c6);
        for (const share of [0.5, 0.95]) {
          const [from, to] = [
            [cx + u * share, cy + v * share],
            [cx + nextU * share, cy + nextV * share],
          ] as const;
          sketch.line(...from, ...to, WEB);
        }
      });
      for (const [u, v] of [
        [-3, -4],
        [4, -2],
        [0, 3],
      ] as const)
        sketch.dot(cx + u, cy + v, 0xffffff);
    },
  },
  yarrow: {
    width: 22,
    height: 20,
    paint(sketch, x, foot) {
      for (const [lean, tall] of [
        [-5, 10],
        [1, 14],
        [6, 9],
      ] as const) {
        stem(sketch, x, foot, lean, tall);
        for (let at = 3; at < tall - 2; at += 2) {
          const u = x + (lean * at) / tall;
          sketch.dot(u - 1, foot - at, STEM[2]);
          sketch.dot(u + 1, foot - at - 1, STEM[3]);
        }
        const v = foot - tall;
        sketch.blob(x + lean, v, 3.2, 1.6, [0xb9b7a6, 0xd8d6c6, 0xf0eee2, 0xffffff], lean + 41);
        for (const at of [-1, 1]) sketch.dot(x + lean + at, v, 0xe0c95c);
      }
    },
  },
  juniper: {
    width: 20,
    height: 18,
    paint(sketch, x, foot) {
      sketch.line(x, foot, x, foot - 5, BARK[1]);
      sketch.blob(x - 3, foot - 5, 4.6, 4, JUNIPER, 51);
      sketch.blob(x + 3, foot - 7, 4.8, 5, JUNIPER, 53);
      for (const [u, v] of [
        [-5, -5],
        [-2, -7],
        [1, -4],
        [4, -9],
        [6, -6],
        [2, -10],
      ] as const) {
        sketch.dot(x + u, foot + v, 0x8fa8e6);
        sketch.dot(x + u, foot + v + 1, 0x4a5fa8);
      }
    },
  },
};

const isPrey = (kind: ThingKind) => PREY_KINDS.some((prey) => prey === kind);

/**
 * Prey on its last day is pale. Herbs never age. In the world prey has the fine dots of
 * the cats, so that a squirrel stays smaller than its hunter.
 */
export function paintThing(
  kind: ThingKind,
  { isOld = false, dot = isPrey(kind) ? 1 : DOT } = {},
): Prop {
  const { width, height, paint, isOpen } = PLANS[kind];
  const [x, foot] = [Math.floor(width / 2), height - 3];
  const sketch = new Sketch(width, height);
  paint(sketch, x, foot);
  if (!isOpen) sketch.rim();
  if (isOld) sketch.fade();
  sketch.shadow(x + 1, foot + 0.5, width / 2 - 2, 1.6);
  return { raster: sketch.raster(dot), anchor: { x: x * dot, y: (foot + 1) * dot } };
}

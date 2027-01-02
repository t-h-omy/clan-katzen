import type { ZoneDef } from '../../core/content.ts';
import type { Detail } from '../../core/terrain.ts';
import { DETAILS } from '../../core/terrain.ts';
import type { Around } from './ground.ts';
import { ALONE, DOT, TILE } from './ground.ts';
import { hills, scatter } from './noise.ts';
import type { Prop, Shades } from './sketch.ts';
import { Sketch } from './sketch.ts';

export const VARIANTS = 4;
/** Fences use the variant as a mask of connected neighbours. */
export const FENCE = { east: 1, south: 2 } as const;

export type PropKind = Exclude<Detail, 'none'>;

const LEAF: Shades = [0x24472f, 0x32603a, 0x467a45, 0x659653];
const OAK: Shades = [0x24462a, 0x365f2f, 0x517a38, 0x769a48];
const PINE: Shades = [0x17383a, 0x21494a, 0x2f5f5b, 0x4a7c70];
const BUSH: Shades = [0x35582f, 0x4a743a, 0x66924a, 0x8db25f];
const FERN: Shades = [0x3a6a34, 0x4f853f, 0x6fa350, 0x97c069];
const GORSE: Shades = [0x46592c, 0x5e7236, 0x7a8a42, 0xe6c24a];
const REED: Shades = [0x566b35, 0x748a42, 0x98a857, 0xc2c47c];
const BRAMBLE: Shades = [0x2e2830, 0x463d3b, 0x4e5a3a, 0x6c7d48];
const BARK: Shades = [0x35261d, 0x50392a, 0x6d4f38, 0x8c6a4c];
const WOOD: Shades = [0x5a4431, 0x7d6145, 0xa3835d, 0xc7a87c];
const STONE: Shades = [0x4b4c51, 0x686a6e, 0x888a8b, 0xaeb0ab];
const MOSS: Shades = [0x5c6338, 0x747a45, 0x919457, 0xb0ae70];

type Paint = (sketch: Sketch, x: number, foot: number, variant: number) => void;
interface Plan {
  width: number;
  height: number;
  paint: Paint;
  shadow?: readonly [rx: number, ry: number];
  /** Lies on the ground below all cats and needs no rim. */
  flat?: true;
  /** Joins its neighbours without a rim between them. */
  seamless?: true;
}

function trunk(sketch: Sketch, x: number, foot: number, half: number, height: number): void {
  for (let row = 0; row < height; row += 1) {
    const wide = half + (row < 2 ? 2 - row : 0);
    for (let column = -wide; column <= wide; column += 1) {
      const light = 1.8 - (column / wide) * 1.4 + scatter(column, row >> 2, 21) * 0.8;
      sketch.dot(x + column, foot - row, BARK[Math.min(3, Math.max(0, Math.floor(light)))] ?? 0);
    }
  }
}
const vary = (variant: number, salt: number, range: number) =>
  Math.round((scatter(variant, salt, 31) - 0.5) * 2 * range);

const PLANS: Record<PropKind, Plan> = {
  tree: {
    width: 38,
    height: 50,
    shadow: [12, 5],
    paint(sketch, x, foot, variant) {
      trunk(sketch, x, foot, 2, 18);
      sketch.blob(x - 7, foot - 20 + vary(variant, 1, 1), 9, 8, LEAF, variant * 9 + 1);
      sketch.blob(x + 7, foot - 21 + vary(variant, 2, 1), 9, 8, LEAF, variant * 9 + 3);
      sketch.blob(x + vary(variant, 3, 2), foot - 32, 12, 12, LEAF, variant * 9 + 5);
    },
  },
  oak: {
    width: 50,
    height: 56,
    shadow: [17, 6],
    paint(sketch, x, foot, variant) {
      trunk(sketch, x, foot, 4, 20);
      sketch.blob(x - 12, foot - 23 + vary(variant, 1, 2), 11, 9, OAK, variant * 9 + 1);
      sketch.blob(x + 12, foot - 24 + vary(variant, 2, 2), 11, 9, OAK, variant * 9 + 3);
      sketch.blob(x + vary(variant, 3, 3), foot - 25, 12, 9, OAK, variant * 9 + 5);
      sketch.blob(x + vary(variant, 4, 3), foot - 37, 17, 13, OAK, variant * 9 + 7);
    },
  },
  pine: {
    width: 32,
    height: 62,
    shadow: [10, 4],
    paint(sketch, x, foot, variant) {
      trunk(sketch, x, foot, 2, 14);
      for (let tier = 0; tier < 4; tier += 1) {
        const base = foot - 9 - tier * 11;
        const half = 13 - tier * 2.6 + vary(variant, tier, 1);
        const tall = 18 - tier;
        for (let row = 0; row < tall; row += 1) {
          const wide = half * (1 - row / tall) + (scatter(row, tier, variant) - 0.5) * 2;
          for (let column = Math.ceil(-wide); column <= wide; column += 1) {
            const light =
              0.6 + (row / tall) * 1.4 - (column / half) * 0.9 + scatter(column, row, tier) * 1.2;
            const tone = PINE[Math.min(3, Math.max(0, Math.floor(light)))] ?? 0;
            sketch.dot(x + column, base - row + (column % 3 === 0 && row < 2 ? 1 : 0), tone);
          }
        }
      }
    },
  },
  bush: {
    width: 20,
    height: 18,
    shadow: [9, 3],
    paint(sketch, x, foot, variant) {
      sketch.blob(x - 3, foot - 5, 5.5, 5, BUSH, variant * 7 + 1);
      sketch.blob(x + 3, foot - 6 + vary(variant, 1, 1), 5.5, 6, BUSH, variant * 7 + 3);
      if (variant === 3)
        for (const [u, v] of [
          [-3, -7],
          [2, -4],
          [5, -8],
        ] as const)
          sketch.dot(x + u, foot + v, 0xf0d9e2);
    },
  },
  fern: {
    width: 20,
    height: 16,
    paint(sketch, x, foot, variant) {
      for (let frond = 0; frond < 7; frond += 1) {
        const lean = (frond - 3) * 2.6 + vary(variant, frond, 1);
        const tall = 11 - Math.abs(frond - 3) * 1.9;
        for (let at = 0; at <= 1; at += 0.09) {
          const [u, v] = [x + lean * at, foot - 2 - tall * at * (1.45 - 0.45 * at)];
          sketch.dot(u, v, FERN[at < 0.3 ? 0 : at < 0.7 ? 1 : 2]);
          if (at > 0.2 && at < 0.95) sketch.dot(u - 1, v + 1, FERN[frond % 2 === 0 ? 2 : 1]);
          if (at > 0.4) sketch.dot(u + 1, v, FERN[frond % 2 === 0 ? 3 : 2]);
        }
      }
    },
  },
  reeds: {
    width: 18,
    height: 24,
    paint(sketch, x, foot, variant) {
      for (let blade = 0; blade < 9; blade += 1) {
        const from = x - 7 + blade * 1.7;
        const tall = 11 + scatter(blade, variant, 41) * 9;
        const lean = (scatter(blade, variant, 42) - 0.5) * 5;
        const lower = foot - 1 - (blade % 3);
        sketch.line(from, lower, from + lean, lower - tall, REED[1 + (blade % 3)] ?? 0);
        if (blade % 3 === 1) sketch.box(from + lean, lower - tall, 2, 4, 0x6a4a30);
      }
    },
  },
  gorse: {
    width: 20,
    height: 18,
    shadow: [9, 3],
    paint(sketch, x, foot, variant) {
      sketch.blob(x, foot - 6, 8, 6.5, GORSE, variant * 7 + 1);
    },
  },
  bramble: {
    width: 28,
    height: 24,
    shadow: [10, 3],
    paint(sketch, x, foot, variant) {
      sketch.blob(x + vary(variant, 7, 1), foot - 9, 11.5, 9.5, BRAMBLE, variant * 7 + 1);
      for (let shoot = 0; shoot < 4; shoot += 1) {
        const from = x - 8 + shoot * 4 + vary(variant, shoot, 2);
        const top = foot - 15 - scatter(shoot, variant, 51) * 4;
        sketch.line(from, foot - 3, from + 2, top, 0x7a5a55);
        sketch.line(from + 2, top, from + 6, top + 6, 0x8d6a5e);
        sketch.dot(from + 1, foot - 8, 0xb79a80);
        sketch.dot(from + 5, top + 3, 0xb79a80);
      }
    },
  },
  rock: {
    width: 20,
    height: 20,
    shadow: [9, 3],
    paint(sketch, x, foot, variant) {
      const [half, tall] = [8 + vary(variant, 1, 1), 12 + vary(variant, 2, 2)];
      for (let row = 0; row < tall; row += 1) {
        const wide = half - Math.max(0, row - tall * 0.55) * 0.9;
        for (let column = Math.ceil(-wide); column <= wide; column += 1) {
          const top = row > tall * 0.5 + column * 0.25;
          const crack = scatter(column >> 1, row >> 1, variant + 61) > 0.86;
          const tone = (top ? 3 : column < 1 ? 2 : 1) - (crack ? 1 : 0);
          sketch.dot(x + column, foot - 1 - row, STONE[tone] ?? 0);
        }
      }
    },
  },
  cliff: {
    width: 18,
    height: 28,
    seamless: true,
    paint(sketch, x, foot, variant) {
      for (let row = 0; row < 25; row += 1)
        for (let column = -8; column < 8; column += 1) {
          const patch = hills(column + 8, row, 4, variant * 3 + 71);
          const crack = scatter((column + 8) >> 1, row >> 2, variant + 72) > 0.84;
          const tone = row === 0 ? 0 : row > 9 ? (patch > 0.35 ? 3 : 2) : row === 9 ? 2 : 1;
          sketch.dot(x + column, foot - row, STONE[crack && row < 9 ? 0 : tone]);
        }
    },
  },
  fence: {
    width: 36,
    height: 34,
    paint(sketch, x, foot, variant) {
      if (variant & FENCE.south) sketch.box(x - 1, foot - 6, 2, 16, WOOD[1]);
      if (variant & FENCE.east) {
        for (const rail of [6, 11]) {
          sketch.box(x, foot - rail, 17, 2, WOOD[2]);
          sketch.box(x, foot - rail + 1, 17, 1, WOOD[0]);
        }
      }
      sketch.box(x - 2, foot - 15, 4, 15, WOOD[1]);
      sketch.box(x - 2, foot - 15, 2, 15, WOOD[2]);
      sketch.box(x - 2, foot - 16, 4, 1, WOOD[3]);
    },
  },
  root: {
    width: 26,
    height: 18,
    shadow: [10, 3],
    paint(sketch, x, foot, variant) {
      // Three arches that rise from the ground and dive again.
      for (let arch = 0; arch < 3; arch += 1) {
        const [left, half] = [x - 10 + arch * 5 + vary(variant, arch, 1), 5];
        const tall = 6 + scatter(arch, variant, 81) * 5;
        for (let column = 0; column <= half * 2; column += 1) {
          const rise = tall * (1 - ((column - half) / half) ** 2);
          for (let thick = 0; thick < 4; thick += 1)
            sketch.dot(left + column, foot - 1 - arch - rise + thick, BARK[3 - thick] ?? 0);
        }
      }
    },
  },
  log: {
    width: 24,
    height: 18,
    shadow: [11, 3],
    paint(sketch, x, foot, variant) {
      for (let row = 0; row < 9; row += 1)
        for (let column = -9; column <= 6; column += 1) {
          const groove = scatter((column + 9) >> 2, row, variant + 91) > 0.75 ? 1 : 0;
          const tone = Math.max(0, (row > 6 ? 3 : row > 3 ? 2 : 1) - groove);
          sketch.dot(x + column, foot - 1 - row, BARK[tone] ?? 0);
        }
      for (let row = -4; row <= 4; row += 1)
        for (let column = -3; column <= 3; column += 1) {
          const ring = Math.sqrt((column / 3) ** 2 + (row / 4.4) ** 2);
          if (ring <= 1) sketch.dot(x + 7 + column, foot - 5 + row, WOOD[ring < 0.5 ? 2 : 3]);
        }
      if (variant % 2 === 1) sketch.blob(x - 3, foot - 9, 5, 2, MOSS, variant);
    },
  },
  stump: {
    width: 24,
    height: 20,
    shadow: [11, 4],
    paint(sketch, x, foot) {
      trunk(sketch, x, foot - 1, 7, 9);
      for (let row = -4; row <= 4; row += 1)
        for (let column = -8; column <= 8; column += 1) {
          const ring = Math.sqrt((column / 8) ** 2 + (row / 4) ** 2);
          if (ring <= 1)
            sketch.dot(x + column, foot - 10 + row, WOOD[Math.floor(ring * 8) % 2 === 0 ? 3 : 2]);
        }
    },
  },
  signpost: {
    width: 22,
    height: 26,
    shadow: [5, 2],
    paint(sketch, x, foot) {
      sketch.box(x - 1, foot - 18, 3, 18, WOOD[1]);
      sketch.box(x - 8, foot - 21, 16, 7, WOOD[2]);
      sketch.box(x - 8, foot - 21, 16, 1, WOOD[3]);
      sketch.box(x + 8, foot - 20, 1, 5, WOOD[2]);
      sketch.box(x + 9, foot - 19, 1, 3, WOOD[2]);
      // Paw print instead of writing.
      sketch.box(x - 1, foot - 17, 3, 2, BARK[0]);
      for (const u of [-2, 0, 2]) sketch.dot(x + u, foot - 19, BARK[0]);
    },
  },
  thorns: {
    width: 18,
    height: 16,
    flat: true,
    paint(sketch, x, foot, variant) {
      for (let twig = 0; twig < 6; twig += 1) {
        const u = x - 6 + scatter(twig, variant, 101) * 11;
        const v = foot - 3 - scatter(twig, variant, 102) * 9;
        const lean = (scatter(twig, variant, 103) - 0.5) * 8;
        sketch.line(u, v, u + lean, v - 2, 0x5a3a36);
        sketch.dot(u + lean / 2, v - 2, 0xd9b48a);
      }
    },
  },
  nest: {
    width: 18,
    height: 16,
    flat: true,
    paint(sketch, x, foot, variant) {
      sketch.blob(x, foot - 7, 7.5, 6, MOSS, variant * 5 + 1);
      sketch.blob(x, foot - 7, 4.4, 3, [0x5c6338, 0x6a703f, 0x747a45, 0x838751], variant * 5 + 2);
    },
  },
};

export const PROP_KINDS = Object.keys(PLANS) as PropKind[];
export const isFlat = (kind: PropKind) => PLANS[kind].flat === true;
/** Below everything that stands. */
export const FLAT_DEPTH = -3;

export function paintProp(kind: PropKind, variant: number): Prop {
  const plan = PLANS[kind];
  const x = Math.floor(plan.width / 2);
  // Fences reach below their own tile to the next post.
  const foot = plan.height - (kind === 'fence' ? 12 : 3);
  const sketch = new Sketch(plan.width, plan.height);
  plan.paint(sketch, x, foot, variant);
  if (!plan.flat && !plan.seamless) sketch.rim();
  if (plan.shadow) sketch.shadow(x + 1, foot, ...plan.shadow);
  return { raster: sketch.raster(), anchor: { x: x * DOT, y: (foot + 1) * DOT } };
}

type Wood = Pick<ZoneDef, 'width' | 'height' | 'map'>;
export interface PlacedProp {
  kind: PropKind;
  variant: number;
  /** Middle of its foot in pixels. */
  x: number;
  y: number;
  depth: number;
}
function detailAt({ width, height, map }: Wood, x: number, y: number): Detail {
  const [column, row] = [Math.min(Math.max(x, 0), width - 1), Math.min(Math.max(y, 0), height - 1)];
  return DETAILS[map.detail[row * width + column] ?? 0] ?? 'none';
}

/**
 * What stands on a tile of a zone. Rocks side by side join to one raised block. Beside the map
 * the tiles at its edge go on. No two have the same depth, or the way of the cat would decide
 * which of them lies in front.
 */
export function propAt(wood: Wood, x: number, y: number): PlacedProp | undefined {
  const detail = detailAt(wood, x, y);
  if (detail === 'none') return undefined;
  const east = detailAt(wood, x + 1, y) === detail;
  const south = detailAt(wood, x, y + 1) === detail;
  const around =
    Number(east) +
    Number(south) +
    Number(detailAt(wood, x - 1, y) === detail) +
    Number(detailAt(wood, x, y - 1) === detail);
  const kind: PropKind = detail === 'rock' && around > 1 ? 'cliff' : detail;
  const place = placeProp(kind, x, y);
  return {
    kind,
    ...place,
    variant: kind === 'fence' ? (east ? FENCE.east : 0) | (south ? FENCE.south : 0) : place.variant,
    depth: (isFlat(kind) ? FLAT_DEPTH : place.y) + (y * 1000 + x) / 1e9,
  };
}

/** All that stands in a zone and on so many tiles around it, row after row. */
export function propsOf(wood: Wood, { left, right, above, below }: Around = ALONE): PlacedProp[] {
  const props: PlacedProp[] = [];
  for (let y = -above; y < wood.height + below; y += 1) {
    for (let x = -left; x < wood.width + right; x += 1) {
      const prop = propAt(wood, x, y);
      if (prop) props.push(prop);
    }
  }
  return props;
}

/**
 * Repeatable choice, and a small shift so that forests do not stand in rows. What a cat can
 * walk through keeps its foot on the line of its row, by which the two are sorted.
 */
function placeProp(kind: PropKind, x: number, y: number) {
  const isTree = kind === 'tree' || kind === 'oak' || kind === 'pine';
  const isLoose = isTree || kind === 'bush' || kind === 'fern';
  const shift = (salt: number, range: number) =>
    Math.round((scatter(x, y, salt) - 0.5) * range) * DOT;
  return {
    variant: Math.floor(scatter(x, y, 111) * VARIANTS),
    x: x * TILE + TILE / 2 + (isLoose ? shift(112, 6) : 0),
    y: (y + 1) * TILE - DOT + (isTree ? shift(113, 4) : 0),
  };
}

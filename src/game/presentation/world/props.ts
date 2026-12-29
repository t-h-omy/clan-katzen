import type { ZoneDef } from '../../core/content.ts';
import type { Detail } from '../../core/terrain.ts';
import { DETAILS } from '../../core/terrain.ts';
import type { Raster } from '../cat/render.ts';
import { DOT, TILE } from './ground.ts';
import { hills, scatter } from './noise.ts';

export const VARIANTS = 4;
/** Fences use the variant as a mask of connected neighbours. */
export const FENCE = { east: 1, south: 2 } as const;

export interface Prop {
  raster: Raster;
  /** Point that stands on the center of the tile's lower edge. */
  anchor: { x: number; y: number };
}
export type PropKind = Exclude<Detail, 'none'>;

type Shades = readonly [dark: number, low: number, middle: number, light: number];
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
const OUTLINE = 0x18231d;

/** Dots of one picture, 0 where it stays clear. */
class Sketch {
  readonly #dots: Uint32Array;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.#dots = new Uint32Array(width * height);
  }

  dot(x: number, y: number, color: number): void {
    const [column, row] = [Math.round(x), Math.round(y)];
    if (column < 0 || row < 0 || column >= this.width || row >= this.height) return;
    this.#dots[row * this.width + column] = 0xff000000 | color;
  }

  box(x: number, y: number, width: number, height: number, color: number): void {
    for (let row = 0; row < height; row += 1)
      for (let column = 0; column < width; column += 1) this.dot(x + column, y + row, color);
  }

  line(x: number, y: number, toX: number, toY: number, color: number): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(toX - x), Math.abs(toY - y))));
    for (let at = 0; at <= steps; at += 1)
      this.dot(x + ((toX - x) * at) / steps, y + ((toY - y) * at) / steps, color);
  }

  /** Uneven round mass, lit from the upper left. */
  blob(x: number, y: number, rx: number, ry: number, shades: Shades, salt: number): void {
    for (let row = Math.floor(y - ry - 1); row <= y + ry + 1; row += 1) {
      for (let column = Math.floor(x - rx - 1); column <= x + rx + 1; column += 1) {
        const [u, v] = [(column - x) / rx, (row - y) / ry];
        const edge = 0.82 + hills(column, row, 3, salt) * 0.36;
        if (u * u + v * v > edge * edge) continue;
        const clump = (hills(column, row, 2.6, salt + 1) - 0.5) * 1.5;
        const light = 1.65 - u * 0.75 - v * 1.25 + clump;
        this.dot(column, row, shades[Math.min(3, Math.max(0, Math.floor(light)))] ?? 0);
      }
    }
  }

  /** Dark rim on all clear dots that touch the picture. */
  rim(color = OUTLINE): void {
    const before = this.#dots.slice();
    const filled = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < this.width && y < this.height && before[y * this.width + x] !== 0;
    for (let y = 0; y < this.height; y += 1)
      for (let x = 0; x < this.width; x += 1)
        if (
          !filled(x, y) &&
          (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))
        )
          this.dot(x, y, color);
  }

  /** Soft shadow under the picture. */
  shadow(x: number, y: number, rx: number, ry: number): void {
    for (let row = Math.floor(y - ry); row <= y + ry; row += 1)
      for (let column = Math.floor(x - rx); column <= x + rx; column += 1) {
        const at = row * this.width + column;
        if (row < 0 || column < 0 || row >= this.height || column >= this.width) continue;
        if (((column - x) / rx) ** 2 + ((row - y) / ry) ** 2 <= 1 && this.#dots[at] === 0)
          this.#dots[at] = 0x4a0d1712;
      }
  }

  raster(): Raster {
    const [width, height] = [this.width * DOT, this.height * DOT];
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1) {
        const dot = this.#dots[Math.floor(y / DOT) * this.width + Math.floor(x / DOT)] ?? 0;
        data.set([(dot >> 16) & 255, (dot >> 8) & 255, dot & 255, dot >>> 24], (y * width + x) * 4);
      }
    return { width, height, data };
  }
}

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

/** What stands on each tile of a zone. Rocks side by side join to one raised block. */
export function propsOf({ width, map }: Pick<ZoneDef, 'width' | 'map'>) {
  const at = (index: number) => DETAILS[map.detail[index] ?? 0] ?? 'none';
  return [...map.detail].flatMap((_, index) => {
    const detail = at(index);
    if (detail === 'none') return [];
    const x = index % width;
    const same = (step: number) => {
      const isWrapped = Math.abs(step) === 1 && (x + step < 0 || x + step >= width);
      return !isWrapped && at(index + step) === detail;
    };
    const isMassif =
      detail === 'rock' && [1, -1, width, -width].filter((step) => same(step)).length > 1;
    const kind: PropKind = isMassif ? 'cliff' : detail;
    const place = placeProp(kind, x, Math.floor(index / width));
    const mask = (same(1) ? FENCE.east : 0) | (same(width) ? FENCE.south : 0);
    return [{ kind, ...place, variant: kind === 'fence' ? mask : place.variant }];
  });
}

/** Repeatable choice, and a small shift so that forests do not stand in rows. */
function placeProp(kind: PropKind, x: number, y: number) {
  const isLoose =
    kind === 'tree' || kind === 'oak' || kind === 'pine' || kind === 'bush' || kind === 'fern';
  const shift = (salt: number, range: number) =>
    isLoose ? Math.round((scatter(x, y, salt) - 0.5) * range) * DOT : 0;
  return {
    variant: Math.floor(scatter(x, y, 111) * VARIANTS),
    x: x * TILE + TILE / 2 + shift(112, 6),
    y: (y + 1) * TILE - DOT + shift(113, 4),
  };
}

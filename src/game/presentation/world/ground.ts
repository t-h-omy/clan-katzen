import type { ZoneDef } from '../../core/content.ts';
import type { Ground } from '../../core/terrain.ts';
import { DETAIL_RULES, DETAILS, GROUNDS } from '../../core/terrain.ts';
import type { Raster } from '../cat/render.ts';
import { hills, scatter } from './noise.ts';

/** Native pixels per tile. */
export const TILE = 32;
/** Ground is painted in dots of this size, so it stays calmer than the cats. */
export const DOT = 2;
const DOTS = TILE / DOT;

interface Look {
  /** Dark to light. */
  shades: readonly [number, number, number, number];
  /** Higher ground throws a shadow on lower ground south of it. */
  level: number;
}
export const GROUND_LOOK: Record<Ground, Look> = {
  grass: { shades: [0x5f8245, 0x6b9050, 0x779c59, 0x86a963], level: 3 },
  meadow: { shades: [0x7b9a4e, 0x8aa859, 0x98b466, 0xaac277], level: 3 },
  leaves: { shades: [0x6d6b3c, 0x7b7745, 0x8a824c, 0x9b8c52], level: 3 },
  needles: { shades: [0x565c43, 0x62664b, 0x6e6f52, 0x7a775a], level: 3 },
  sand: { shades: [0xc4a970, 0xd0b67d, 0xd9c08a, 0xe2cc99], level: 1 },
  path: { shades: [0x9c8056, 0xa98c60, 0xb4976a, 0xbfa376], level: 1 },
  gravel: { shades: [0x8b867b, 0x979286, 0xa39e92, 0xb2ada1], level: 1 },
  mud: { shades: [0x5e5040, 0x685948, 0x736351, 0x7f6e5a], level: 1 },
  den: { shades: [0x775c40, 0x836848, 0x8f7350, 0x9c805b], level: 2 },
  shallow: { shades: [0x5f9aa8, 0x6ba6b2, 0x78b2bc, 0x8fc4ca], level: 0 },
  deep: { shades: [0x2a5a75, 0x2f6480, 0x356e8a, 0x427d97], level: -1 },
};
const LOOKS = GROUNDS.map((ground) => GROUND_LOOK[ground]);
const WATERS = [GROUNDS.indexOf('shallow'), GROUNDS.indexOf('deep')];
const isCanopy = DETAILS.map((detail) => DETAIL_RULES[detail].canopy === true);

const shade = (color: number, light: number) =>
  [(color >> 16) & 255, (color >> 8) & 255, color & 255].map((part) => part * light) as [
    number,
    number,
    number,
  ];

/** The whole floor of a zone with uneven borders between its grounds. */
export function paintGround({ width, height, map }: Pick<ZoneDef, 'width' | 'height' | 'map'>) {
  const [columns, rows] = [width * DOTS, height * DOTS];
  const kinds = new Uint8Array(columns * rows);
  const shadows = new Uint8Array(columns * rows);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const dx = (hills(x, y, 7, 1) - 0.5) * 0.9 + (scatter(x, y, 2) - 0.5) * 0.12;
      const dy = (hills(x, y, 7, 3) - 0.5) * 0.9 + (scatter(x, y, 4) - 0.5) * 0.12;
      const column = Math.min(width - 1, Math.max(0, Math.floor(x / DOTS + dx)));
      const row = Math.min(height - 1, Math.max(0, Math.floor(y / DOTS + dy)));
      const tile = row * width + column;
      kinds[y * columns + x] = map.ground[tile] ?? 0;
      shadows[y * columns + x] = isCanopy[map.detail[tile] ?? 0] ? 1 : 0;
    }
  }

  const raster: Raster = {
    width: width * TILE,
    height: height * TILE,
    data: new Uint8ClampedArray(width * TILE * height * TILE * 4),
  };
  const pixels = new Uint32Array(raster.data.buffer);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const at = y * columns + x;
      const kind = kinds[at] ?? 0;
      const look = LOOKS[kind] as Look;
      const isWater = WATERS.includes(kind);
      // Water runs in flat streaks, everything else lies in soft patches.
      const patch = isWater
        ? hills(x, y * 4, 14, 5) * 0.8 + scatter(x >> 2, y, 6) * 0.2
        : hills(x, y, 9, 5) * 0.65 + scatter(x, y, 6) * 0.35;
      const color = look.shades[Math.min(3, Math.max(0, Math.floor(patch * 5 - 0.5)))] ?? 0;
      let light = shadows[at] ? 0.78 : 1;
      const above = LOOKS[kinds[Math.max(0, y - 2) * columns + x] ?? kind] as Look;
      if (above.level > look.level) light *= isWater ? 0.68 : 0.84;
      else if (isWater && above.level === look.level && scatter(x >> 3, y, 7) > 0.985) light = 1.25;
      // Single blades, crumbs and pebbles.
      else if (!isWater && scatter(x, y, 8) > 0.975) light *= scatter(x, y, 9) > 0.5 ? 1.12 : 0.86;
      const [red, green, blue] = shade(color, light);
      const packed =
        (0xff000000 |
          (Math.min(255, blue) << 16) |
          (Math.min(255, green) << 8) |
          Math.min(255, red)) >>>
        0;
      for (let line = 0; line < DOT; line += 1) {
        const start = (y * DOT + line) * raster.width + x * DOT;
        pixels.fill(packed, start, start + DOT);
      }
    }
  }
  return raster;
}

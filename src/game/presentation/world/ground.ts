import type { ZoneDef } from '../../core/content.ts';
import type { Ground } from '../../core/terrain.ts';
import { DETAIL_RULES, DETAILS, GROUNDS } from '../../core/terrain.ts';
import type { Raster } from '../cat/render.ts';
import { hillRows, scatter } from './noise.ts';

/** Native pixels per tile. */
export const TILE = 32;
/** Ground is painted in dots of this size, so it stays calmer than the cats. */
export const DOT = 2;
/** Along one tile. The picture of the ground has one pixel for each dot. */
export const DOTS = TILE / DOT;
/** Tiles that go on beside a map. */
export interface Around {
  left: number;
  right: number;
  above: number;
  below: number;
}
export const ALONE: Around = { left: 0, right: 0, above: 0, below: 0 };
/** To keep the cat in sight, the camera may leave the map so far and never farther. */
export const AROUND: Around = { left: 15, right: 14, above: 18, below: 11 };
/** So many tiles at the edge of a map show there again and again, each time turned over. */
const EDGE = 2;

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
const isWater = GROUNDS.map((ground) => ground === 'shallow' || ground === 'deep');
const isCanopy = DETAILS.map((detail) => DETAIL_RULES[detail].canopy === true);

/** As the four bytes of a pixel. */
function packed(color: number, light: number): number {
  const red = Math.min(255, ((color >> 16) & 255) * light);
  const green = Math.min(255, ((color >> 8) & 255) * light);
  const blue = Math.min(255, (color & 255) * light);
  return (0xff000000 | (blue << 16) | (green << 8) | red) >>> 0;
}

export type Floor = Pick<ZoneDef, 'width' | 'height' | 'map'>;
/** Some tiles of the floor. Beside the map the tiles at its edge go on. */
interface Part {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Paints a part with uneven borders between its grounds into the picture of the whole floor. */
function paintPart(raster: Raster, { width, height, map }: Floor, around: Around, part: Part) {
  const [left, top] = [part.x * DOTS, part.y * DOTS];
  const [columns, rows] = [part.width * DOTS, part.height * DOTS];
  // Ground within the map knows what lies just north of it.
  const before = part.y > 0 ? 2 : 0;
  const kinds = new Uint8Array(columns * (before + rows));
  const shadows = new Uint8Array(kinds.length);
  const [aside, along] = [hillRows(left, columns, 7, 1), hillRows(left, columns, 7, 3)];
  for (let line = 0; line < before + rows; line += 1) {
    const y = top - before + line;
    const [asides, alongs] = [aside(y), along(y)];
    for (let column = 0; column < columns; column += 1) {
      const x = left + column;
      const dx = ((asides[column] as number) - 0.5) * 0.9 + (scatter(x, y, 2) - 0.5) * 0.12;
      const dy = ((alongs[column] as number) - 0.5) * 0.9 + (scatter(x, y, 4) - 0.5) * 0.12;
      const tileX = Math.min(width - 1, Math.max(0, Math.floor(x / DOTS + dx)));
      const tileY = Math.min(height - 1, Math.max(0, Math.floor(y / DOTS + dy)));
      const tile = tileY * width + tileX;
      kinds[line * columns + column] = map.ground[tile] ?? 0;
      shadows[line * columns + column] = isCanopy[map.detail[tile] ?? 0] ? 1 : 0;
    }
  }

  const pixels = new Uint32Array(raster.data.buffer);
  const [streak, soft] = [hillRows(left, columns, 14, 5), hillRows(left, columns, 9, 5)];
  for (let line = before; line < before + rows; line += 1) {
    const y = top - before + line;
    const [streaks, patches] = [streak(y * 4), soft(y)];
    const start = (around.above * DOTS + y) * raster.width + around.left * DOTS + left;
    for (let column = 0; column < columns; column += 1) {
      const x = left + column;
      const at = line * columns + column;
      const kind = kinds[at] ?? 0;
      const look = LOOKS[kind] as Look;
      const isWet = isWater[kind] === true;
      // Water runs in flat streaks, everything else lies in soft patches.
      const patch = isWet
        ? (streaks[column] as number) * 0.8 + scatter(x >> 2, y, 6) * 0.2
        : (patches[column] as number) * 0.65 + scatter(x, y, 6) * 0.35;
      const color = look.shades[Math.min(3, Math.max(0, Math.floor(patch * 5 - 0.5)))] ?? 0;
      let light = shadows[at] ? 0.78 : 1;
      const north = LOOKS[kinds[Math.max(0, line - 2) * columns + column] ?? kind] as Look;
      if (north.level > look.level) light *= isWet ? 0.68 : 0.84;
      else if (isWet && north.level === look.level && scatter(x >> 3, y, 7) > 0.985) light = 1.25;
      // Single blades, crumbs and pebbles.
      else if (!isWet && scatter(x, y, 8) > 0.975) light *= scatter(x, y, 9) > 0.5 ? 1.12 : 0.86;
      pixels[start + column] = packed(color, light);
    }
  }
}

/** Dot at the edge that stands for the one so far beyond it. At the edge itself both meet. */
function mirrored(far: number): number {
  const edge = EDGE * DOTS;
  const at = far % (2 * edge);
  return at < edge ? at : 2 * edge - 1 - at;
}
/** Fills everything beside the map with copies of its edge, which takes almost no time. */
function repeatEdges({ width, data }: Raster, { left, right, above, below }: Around) {
  const pixels = new Uint32Array(data.buffer);
  const [first, end] = [above * DOTS, data.length / 4 / width - below * DOTS];
  for (let row = first; row < end; row += 1) {
    const [west, east] = [row * width + left * DOTS, (row + 1) * width - right * DOTS];
    for (let far = 0; far < left * DOTS; far += 1) {
      pixels[west - 1 - far] = pixels[west + mirrored(far)] as number;
    }
    for (let far = 0; far < right * DOTS; far += 1) {
      pixels[east + far] = pixels[east - 1 - mirrored(far)] as number;
    }
  }
  const copy = (row: number, from: number) =>
    pixels.copyWithin(row * width, from * width, (from + 1) * width);
  for (let far = 0; far < above * DOTS; far += 1) copy(first - 1 - far, first + mirrored(far));
  for (let far = 0; far < below * DOTS; far += 1) copy(end + far, end - 1 - mirrored(far));
}

/** Where a way leads out of the map, with the first trees at its sides. */
function waysOut({ width, height, map }: Floor, { left, right, above, below }: Around): Part[] {
  const isOpen = (x: number, y: number) =>
    DETAILS[map.detail[y * width + Math.min(Math.max(x, 0), width - 1)] ?? 0] === 'none';
  const parts: Part[] = [];
  for (let x = 0; x < width; x += 1) {
    const leads = (y: number) => isOpen(x - 1, y) || isOpen(x, y) || isOpen(x + 1, y);
    if (leads(0)) parts.push({ x, y: -above, width: 1, height: above });
    if (leads(height - 1)) parts.push({ x, y: height, width: 1, height: below });
  }
  for (let y = 1; y < height - 1; y += 1) {
    const leads = (x: number) => isOpen(x, y - 1) || isOpen(x, y) || isOpen(x, y + 1);
    if (leads(0)) parts.push({ x: -left, y, width: left, height: 1 });
    if (leads(width - 1)) parts.push({ x: width, y, width: right, height: 1 });
  }
  return parts;
}

/** Width and height of a piece in tiles. No powers of two, or its edges would wrap around. */
const PIECE = { width: 32, height: 30 } as const;
/** A part of the picture, small enough to reach the graphics card within a single picture. */
export interface Piece {
  /** Its place in the whole, in dots. */
  x: number;
  y: number;
  raster: Raster;
}
export function cutGround({ width, height, data }: Raster): Piece[] {
  const pieces: Piece[] = [];
  for (let y = 0; y < height; y += PIECE.height * DOTS) {
    for (let x = 0; x < width; x += PIECE.width * DOTS) {
      const columns = Math.min(PIECE.width * DOTS, width - x);
      const rows = Math.min(PIECE.height * DOTS, height - y);
      const part = new Uint8ClampedArray(columns * rows * 4);
      for (let row = 0; row < rows; row += 1) {
        const from = ((y + row) * width + x) * 4;
        part.set(data.subarray(from, from + columns * 4), row * columns * 4);
      }
      pieces.push({ x, y, raster: { width: columns, height: rows, data: part } });
    }
  }
  return pieces;
}

/** The whole floor of a zone and what goes on beside it, a pixel for each dot. */
export function paintGround(floor: Floor, around: Around = ALONE): Raster {
  const width = (around.left + floor.width + around.right) * DOTS;
  const height = (around.above + floor.height + around.below) * DOTS;
  const raster = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  paintPart(raster, floor, around, { x: 0, y: 0, width: floor.width, height: floor.height });
  repeatEdges(raster, around);
  // Nothing grows over a way, so its ground is painted on. Everywhere else trees hide the copies.
  for (const part of waysOut(floor, around)) paintPart(raster, floor, around, part);
  return raster;
}

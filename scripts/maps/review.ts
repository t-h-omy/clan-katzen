import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { content } from '../../src/game/content/index.ts';
import { DETAILS, GROUNDS } from '../../src/game/core/terrain.ts';
import type { Detail, Ground } from '../../src/game/core/terrain.ts';
import type { Vec2 } from '../../src/game/core/state.ts';
import { seatsOf } from '../../src/game/world/portals.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { encodePng } from '../assets/png.ts';

/**
 * Draws every map with its points for a review by eye.
 * Usage: node scripts/maps/review.ts [folder]
 */
const folder = process.argv[2] ?? 'test-results/maps';
const SCALE = 12;
const GROUND_COLORS: Record<Ground, number> = {
  grass: 0x7fa05a,
  meadow: 0x9ab568,
  leaves: 0x9a8a52,
  needles: 0x7d7450,
  sand: 0xd9c48f,
  path: 0xb89b6c,
  gravel: 0xa9a59a,
  mud: 0x75644c,
  den: 0x8f7350,
  shallow: 0x7fb6c4,
  deep: 0x2f6488,
};
const DETAIL_COLORS: Record<Detail, number> = {
  none: 0,
  tree: 0x2f5a2c,
  pine: 0x1f4a3a,
  oak: 0x3d4a1c,
  bush: 0x5c8a3e,
  fern: 0x6fa648,
  reeds: 0xa0a850,
  gorse: 0xc8b43c,
  bramble: 0x4a3040,
  rock: 0x6b6b70,
  cliff: 0x4e4a48,
  fence: 0x5a3d22,
  root: 0x4a331f,
  log: 0x6a4526,
  stump: 0x7a5230,
  signpost: 0xffffff,
  thorns: 0xb03050,
  nest: 0xe6d6a0,
};
const POINT_COLORS = {
  pois: 0xffe000,
  sockets: 0xffffff,
  markers: 0xff40ff,
  herbSpots: 0x00ff80,
  spawns: 0xff7020,
} as const;

const world = createWorld(content);
mkdirSync(folder, { recursive: true });
for (const { id, width, height, map } of content.zones) {
  const raster = {
    width: width * SCALE,
    height: height * SCALE,
    data: new Uint8ClampedArray(width * height * SCALE * SCALE * 4),
  };
  const paint = (left: number, top: number, size: number, color: number) => {
    for (let y = Math.max(0, top); y < Math.min(raster.height, top + size); y += 1) {
      for (let x = Math.max(0, left); x < Math.min(raster.width, left + size); x += 1) {
        raster.data.set(
          [color >> 16, (color >> 8) & 255, color & 255, 255],
          (y * raster.width + x) * 4,
        );
      }
    }
  };
  const dot = ({ x, y }: Vec2, color: number, size: number) => {
    const [left, top] = [Math.round(x * SCALE - size / 2), Math.round(y * SCALE - size / 2)];
    paint(left - 1, top - 1, size + 2, 0x000000);
    paint(left, top, size, color);
  };
  const grid = world.grids[id];
  const reachable = world.reachable(id);
  for (let tile = 0; tile < width * height; tile += 1) {
    const [left, top] = [(tile % width) * SCALE, Math.floor(tile / width) * SCALE];
    paint(left, top, SCALE, GROUND_COLORS[GROUNDS[map.ground[tile] ?? 0] ?? 'grass']);
    const detail = DETAILS[map.detail[tile] ?? 0] ?? 'none';
    const isSolid = grid.solid[tile] === 1;
    if (detail !== 'none') {
      const inset = isSolid ? 0 : 3;
      paint(left + inset, top + inset, SCALE - 2 * inset, DETAIL_COLORS[detail]);
    }
    if (grid.foreign[tile] === 1) paint(left, top, 3, 0xff0000);
    // Open ground nobody can walk to.
    if (!isSolid && reachable[tile] !== 1) paint(left + 4, top + 4, 4, 0x000000);
  }
  for (const [family, color] of Object.entries(POINT_COLORS)) {
    for (const place of content[family as keyof typeof POINT_COLORS]) {
      if (place.zone === id) dot(place, color, family === 'pois' ? 10 : 6);
    }
  }
  for (const portal of content.portals) {
    if (portal.zone === id) for (const seat of seatsOf(portal, grid)) dot(seat, 0x40a0ff, 6);
  }
  writeFileSync(join(folder, `${id}.png`), encodePng(raster));
}
console.log(`${content.zones.length} maps in ${folder}`);

/**
 * Checksums for the rows of world, icons and screens in LICENSES.md:
 * node scripts/assets/world-checksums.ts
 */
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DETAILS, GROUNDS } from '../../src/game/core/terrain.ts';
import { DIRECTIONS } from '../../src/game/presentation/cat/pose.ts';
import { BALL_FRAMES, paintBall } from '../../src/game/presentation/world/ball.ts';
import {
  CRITTER_FRAMES,
  CRITTER_KINDS,
  paintCritter,
} from '../../src/game/presentation/world/critters.ts';
import { paintGround } from '../../src/game/presentation/world/ground.ts';
import { paintProp, PROP_KINDS, VARIANTS } from '../../src/game/presentation/world/props.ts';
import { paintThing, THING_KINDS } from '../../src/game/presentation/world/things.ts';
import { sourceChecksum } from './cat-checksums.ts';

const SIZE = 12;
const SOURCES = [
  ...['noise', 'ground', 'sketch', 'props', 'things', 'ball', 'critters', 'signs'],
  // Light, leaves, prints and the giving body are drawn anew for every frame as well.
  ...['light', 'moon', 'glow', 'footfall', 'body', 'brush'],
];

export function worldChecksums(): { source: string; output: string } {
  const folder = 'game/presentation/world';
  const source = sourceChecksum(...SOURCES.map((name) => `${folder}/${name}.ts`));
  const output = createHash('sha256');
  // Every ground borders on several others, some of it below trees.
  const tiles = new Uint8Array(SIZE * SIZE);
  const map = {
    ground: tiles.map((_, at) => (at + Math.floor(at / SIZE) * 3) % GROUNDS.length),
    detail: tiles.map((_, at) => at % DETAILS.length),
  };
  output.update(paintGround({ width: SIZE, height: SIZE, map }).data);
  for (const kind of PROP_KINDS) {
    for (let variant = 0; variant < VARIANTS; variant += 1) {
      output.update(paintProp(kind, variant).raster.data);
    }
  }
  for (const kind of THING_KINDS) {
    for (const isOld of [false, true]) output.update(paintThing(kind, { isOld }).raster.data);
  }
  for (let frame = 0; frame < BALL_FRAMES; frame += 1) {
    output.update(paintBall(frame).raster.data);
  }
  for (const kind of CRITTER_KINDS) {
    for (const [pose, frames] of Object.entries(CRITTER_FRAMES)) {
      for (const direction of DIRECTIONS) {
        for (let frame = 0; frame < frames; frame += 1) {
          const { raster } = paintCritter(
            kind,
            pose as keyof typeof CRITTER_FRAMES,
            direction,
            frame,
          );
          output.update(raster.data);
        }
      }
    }
  }
  return { source, output: output.digest('hex') };
}
export const iconChecksum = (): string => sourceChecksum('ui/game/icons.tsx');
/** The title picture and both maps. */
export const screenChecksum = (): string =>
  sourceChecksum(
    'game/presentation/title-scene.ts',
    ...['Minimap', 'WorldMap'].map((name) => `ui/game/${name}.tsx`),
  );

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log({ world: worldChecksums(), icons: iconChecksum(), screens: screenChecksum() });
}

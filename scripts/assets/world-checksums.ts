/** Checksums for the world and icon rows in LICENSES.md: node scripts/assets/world-checksums.ts */
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DETAILS, GROUNDS } from '../../src/game/core/terrain.ts';
import { paintGround } from '../../src/game/presentation/world/ground.ts';
import { paintProp, PROP_KINDS, VARIANTS } from '../../src/game/presentation/world/props.ts';
import { paintThing, THING_KINDS } from '../../src/game/presentation/world/things.ts';
import { sourceChecksum } from './cat-checksums.ts';

const SIZE = 12;

export function worldChecksums(): { source: string; output: string } {
  const folder = 'game/presentation/world';
  const source = sourceChecksum(
    ...['noise', 'ground', 'sketch', 'props', 'things'].map((name) => `${folder}/${name}.ts`),
  );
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
  return { source, output: output.digest('hex') };
}
export const iconChecksum = (): string => sourceChecksum('ui/game/icons.tsx');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log({ world: worldChecksums(), icons: iconChecksum() });
}

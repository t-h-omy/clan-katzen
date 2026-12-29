/** Checksums for the cat row in LICENSES.md: node scripts/assets/cat-checksums.ts */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_APPEARANCE } from '../../src/game/core/creator.ts';
import { APPEARANCE_OPTIONS } from '../../src/game/core/state.ts';
import type { Appearance } from '../../src/game/core/state.ts';
import type { Pose } from '../../src/game/presentation/cat/pose.ts';
import { DIRECTIONS, POSE_FRAMES } from '../../src/game/presentation/cat/pose.ts';
import { renderCat, renderPortrait } from '../../src/game/presentation/cat/render.ts';

const SOURCES = ['palette.ts', 'pose.ts', 'render.ts'];

export function catChecksums(): { source: string; output: string } {
  const source = createHash('sha256');
  for (const file of SOURCES) {
    source.update(
      readFileSync(new URL(`../../src/game/presentation/cat/${file}`, import.meta.url)),
    );
  }
  const output = createHash('sha256');
  for (const pose of Object.keys(POSE_FRAMES) as Pose[]) {
    for (const direction of DIRECTIONS) {
      for (let frame = 0; frame < POSE_FRAMES[pose]; frame += 1) {
        output.update(renderCat(DEFAULT_APPEARANCE, { pose, frame, direction }).data);
      }
    }
  }
  for (const [option, values] of Object.entries(APPEARANCE_OPTIONS)) {
    for (const value of values) {
      const look = { ...DEFAULT_APPEARANCE, pattern: 'tabby', [option]: value } as Appearance;
      output.update(renderPortrait(look).data);
    }
  }
  return { source: source.digest('hex'), output: output.digest('hex') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(catChecksums());

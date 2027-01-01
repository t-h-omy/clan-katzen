/** Checksums for the sound row in LICENSES.md: node scripts/assets/sound-checksums.ts */
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SOUND_KEYS } from '../../src/game/presentation/sound/keys.ts';
import { render } from '../../src/game/presentation/sound/library.ts';
import { sourceChecksum } from './cat-checksums.ts';

export function soundChecksums(): { source: string; output: string } {
  const folder = 'game/presentation/sound';
  const source = sourceChecksum(
    ...['tape', 'instruments', 'score', 'effects', 'ambience', 'library'].map(
      (name) => `${folder}/${name}.ts`,
    ),
  );
  const output = createHash('sha256');
  for (const key of SOUND_KEYS) {
    const { left, right } = render(key);
    // As fine as a sound file would keep it.
    for (const channel of [left, right]) {
      output.update(Int16Array.from(channel, (value) => Math.round(value * 32_767)));
    }
  }
  return { source, output: output.digest('hex') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(soundChecksums());

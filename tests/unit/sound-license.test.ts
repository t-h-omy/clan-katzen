import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { soundChecksums } from '../../scripts/assets/sound-checksums.ts';

// All of the music is rendered for it, which takes some seconds.
it('LICENSES.md names the current sounds and their source', { timeout: 60_000 }, () => {
  const ledger = readFileSync(new URL('../../LICENSES.md', import.meta.url), 'utf8');
  const { source, output } = soundChecksums();
  expect(ledger).toContain(source);
  expect(ledger).toContain(output);
});

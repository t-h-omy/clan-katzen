import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { content } from '../src/game/content/index.ts';
import { validateContent } from '../src/game/core/validate-content.ts';

/** Repository checks that need no build. Exits non-zero and lists every problem. */
const problems = validateContent(content);
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter((file) => file && existsSync(file));

for (const file of files) {
  if (file.endsWith('.md')) {
    for (const [, target] of readFileSync(file, 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
      if (!target || /^([a-z]+:|#)/i.test(target)) continue;
      const path = decodeURI(target.split('#')[0] ?? '');
      if (!existsSync(join(dirname(file), path))) problems.push(`${file}: dead link ${target}`);
    }
  }
  if (/^(src\/|index\.html$)/.test(file) && /\.(ts|tsx|css|html)$/.test(file)) {
    for (const [url] of readFileSync(file, 'utf8').matchAll(/https?:\/\/[^\s'"`)]+/g)) {
      problems.push(`${file}: remote URL ${url}`);
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`validate: ${files.length} files ok`);
}

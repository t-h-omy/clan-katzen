import { expect, test } from 'vitest';
import { normalizeBase } from '../../scripts/base-path.ts';

test.each([
  [undefined, '/'],
  ['', '/'],
  ['/', '/'],
  ['clan-katzen', '/clan-katzen/'],
  ['/clan-katzen/', '/clan-katzen/'],
])('normalizes %s to %s', (input, expected) => {
  expect(normalizeBase(input)).toBe(expected);
});

test.each(['https://example.org/', '/a b/', '/../'])('rejects %s', (input) => {
  expect(() => normalizeBase(input)).toThrow();
});

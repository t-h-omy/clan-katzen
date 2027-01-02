import { expect, it } from 'vitest';
import { FrameCache } from '../../src/game/presentation/cat/frame-cache.ts';

it('knows what it has, and forgets the oldest picture that nobody uses', () => {
  const gone: string[] = [];
  const cache = new FrameCache<string>(2, (value) => gone.push(value));
  const made: string[] = [];
  const take = (key: string) =>
    cache.acquire(key, () => {
      made.push(key);
      return key;
    });
  take('a');
  take('b');
  expect([cache.has('a'), cache.has('b'), cache.has('c')]).toEqual([true, true, false]);
  // More than it should keep, but both are on the screen.
  take('c');
  expect(cache.size).toBe(3);
  cache.release('b');
  expect(gone).toEqual(['b']);
  expect(cache.has('b')).toBe(false);
  take('a');
  expect(made).toEqual(['a', 'b', 'c']);
  cache.release('a');
  cache.release('a');
  expect(() => {
    cache.release('a');
  }).toThrow('not in use');
});

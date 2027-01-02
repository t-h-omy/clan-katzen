import { expect, it } from 'vitest';
import { createPace } from '../../src/game/presentation/pace.ts';

/** How many pictures of one second are drawn on a screen that shows so many. */
function drawnOn(hertz: number, whole = false): number {
  const isDue = createPace();
  const times = Array.from({ length: hertz }, (_, index) => (index * 1000) / hertz);
  return times.filter((time) => isDue(whole ? Math.round(time) : time)).length;
}

it.each([
  [60, 60],
  [75, 75],
  [90, 90],
  [100, 100],
  [120, 60],
  [144, 72],
  [240, 80],
])('draws of %i pictures in a second %i', (hertz, drawn) => {
  expect(drawnOn(hertz)).toBe(drawn);
});

it('stays steady where the browser tells only whole milliseconds', () => {
  expect(drawnOn(120, true)).toBe(60);
  expect(drawnOn(60, true)).toBe(60);
});

it('takes the next chance after a picture that came too late', () => {
  const isDue = createPace();
  // On a screen with 120 pictures in a second the third one is missed.
  expect([0, 8.3, 25, 33.3, 41.7].map(isDue)).toEqual([true, false, true, false, true]);
});

it('never goes back in time', () => {
  const isDue = createPace();
  expect([100, 90, 105, 110].map(isDue)).toEqual([true, false, false, true]);
});

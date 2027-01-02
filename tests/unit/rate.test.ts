import { expect, it } from 'vitest';
import { createRate } from '../../src/ui/rate.ts';

/** What is told at last after these gaps between two pictures. */
function told(...gaps: number[]) {
  const tick = createRate();
  let now = 500;
  let last = tick(now);
  for (const gap of gaps) {
    now += gap;
    last = tick(now) ?? last;
  }
  return last;
}
const even = (count: number, ms: number) => Array<number>(count).fill(ms);
const HZ60 = 1000 / 60;

it('counts the pictures of the last second', () => {
  expect(told(...even(61, HZ60))).toEqual({ perSecond: 60, late: 0, longestMs: 17 });
  expect(told(...even(200, 1000 / 90))).toMatchObject({ perSecond: 90, late: 0 });
  expect(told(...even(30, HZ60))).toBeUndefined();
});

it('counts every picture that came so late that the screen has left one out', () => {
  const gaps = [...even(90, HZ60), 2 * HZ60, ...even(20, HZ60), 50, ...even(90, HZ60)];
  expect(told(...gaps)).toEqual({ perSecond: 60, late: 2, longestMs: 50 });
  // A little too early or too late is no harm.
  expect(told(...even(50, 14), ...even(50, 19), ...even(20, 16))).toMatchObject({ late: 0 });
  expect(told(...even(100, HZ60), 5, ...even(20, HZ60))).toMatchObject({ late: 0 });
});

it('forgets what is longer ago than a minute', () => {
  expect(told(400, ...even(61 * 60, HZ60))).toMatchObject({ late: 0, longestMs: 17 });
  expect(told(400, ...even(50 * 60, HZ60))).toMatchObject({ late: 1, longestMs: 400 });
});

it('takes the time behind another page for no picture', () => {
  expect(told(...even(70, HZ60), 30_000, ...even(70, HZ60))).toMatchObject({
    late: 0,
    longestMs: 17,
  });
});

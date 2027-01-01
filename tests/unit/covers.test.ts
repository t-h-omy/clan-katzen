import { afterEach, expect, it, vi } from 'vitest';
import { coversOf } from '../../src/ui/game/covers.ts';

type Box = [left: number, top: number, right: number, bottom: number];
/** A screen with these parts on it, and letters of this size. */
function onScreen([width, height]: [number, number], letters: number, parts: Record<string, Box>) {
  vi.stubGlobal('window', { innerWidth: width, innerHeight: height });
  vi.stubGlobal('document', { documentElement: {} });
  vi.stubGlobal('getComputedStyle', () => ({ fontSize: `${String(letters)}px` }));
  const elements = Object.entries(parts).map(([name, [left, top, right, bottom]]) => ({
    matches: (selector: string) => selector.split(', ').includes(`.${name}`),
    getBoundingClientRect: () => ({ left, top, right, bottom }),
  }));
  const asked: string[] = [];
  const hud = {
    querySelectorAll: (selector: string) => {
      asked.push(selector);
      return elements;
    },
  };
  const covers = coversOf(hud as unknown as Element, '.task, .stick');
  expect(asked).toEqual(['.task, .stick']);
  return covers;
}
afterEach(() => {
  vi.unstubAllGlobals();
});

it('what stands over the middle counts for the whole width, and leaves a line for a message', () => {
  const [bar, task] = onScreen([360, 640], 24, {
    vitals: [8, 8, 352, 52],
    task: [8, 194, 352, 314],
  });
  const spare = expect.closeTo(43.6) as number;
  expect(bar).toEqual({ from: 'top', reach: 52, spare, start: 0, end: 360 });
  expect(task).toEqual({ from: 'top', reach: 314, spare, start: 0, end: 360 });
});

it('a cat in the middle already needs some room beside what ends there', () => {
  const near: Box = [8, 8, 301, 40];
  const beside: Box = [8, 8, 300, 40];
  const right: Box = [339, 8, 632, 40];
  const [first, second, third] = onScreen([640, 360], 16, {
    supply: near,
    goal: beside,
    time: right,
  });
  const spare = expect.closeTo(34.4) as number;
  expect(first).toMatchObject({ start: 0, end: 640, spare });
  expect(second).toEqual({ from: 'top', reach: 40, spare: 0, start: 8, end: 300 });
  expect(third).toMatchObject({ start: 0, end: 640, spare });
});

it.each([
  [[599, 900], 16, 34.4],
  [[600, 900], 16, 40],
  [[900, 480], 16, 34.4],
  [[900, 481], 16, 40],
  [[900, 481], 24, 60],
] as const)('a message needs more room on a large screen: %j, %d px', (screen, letters, spare) => {
  const [bar] = onScreen([...screen], letters, { vitals: [8, 8, screen[0] - 8, 40] });
  expect(bar?.spare).toBeCloseTo(spare);
});

it('a task at the side of a low screen stands there from top to bottom', () => {
  const parts: Record<string, Box> = { task: [8, 151, 296, 238], supply: [8, 56, 253, 147] };
  expect(onScreen([640, 360], 24, parts)).toEqual([
    { from: 'left', reach: 296, spare: 0, start: 0, end: 360 },
    { from: 'top', reach: 147, spare: 0, start: 8, end: 253 },
  ]);
});

it('what the thumbs need rises from below, also over the middle', () => {
  const parts: Record<string, Box> = {
    'turn-hint': [8, 369, 352, 504],
    stick: [8, 520, 120, 632],
    cluster: [176, 516, 352, 632],
  };
  expect(onScreen([360, 640], 24, parts)).toEqual([
    { from: 'bottom', reach: 271, spare: 0, start: 8, end: 352 },
    { from: 'bottom', reach: 120, spare: 0, start: 8, end: 120 },
    { from: 'bottom', reach: 124, spare: 0, start: 176, end: 352 },
  ]);
});

it('what is hidden covers nothing', () => {
  expect(onScreen([640, 360], 16, { task: [0, 0, 0, 0], supply: [8, 56, 253, 56] })).toEqual([]);
});

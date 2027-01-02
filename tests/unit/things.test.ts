import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  iconChecksum,
  screenChecksum,
  worldChecksums,
} from '../../scripts/assets/world-checksums.ts';
import { PREY_KINDS } from '../../src/game/core/state.ts';
import type { Raster } from '../../src/game/presentation/cat/render.ts';
import { BALL_FRAMES, ballName, paintBall } from '../../src/game/presentation/world/ball.ts';
import { paintThing, THING_KINDS } from '../../src/game/presentation/world/things.ts';

const RIM = [24, 35, 29];
/** Solid dots as [x, y, red, green, blue], without the shadow. */
function dotsOf({ width, height, data }: Raster): number[][] {
  const dots: number[][] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      if (data[at + 3] === 255) dots.push([x, y, ...data.slice(at, at + 3)]);
    }
  }
  return dots;
}
const average = (raster: Raster, measure: (channels: number[]) => number) => {
  const dots = dotsOf(raster).map(([, , ...channels]) => measure(channels));
  return dots.reduce((sum, value) => sum + value, 0) / dots.length;
};
const colorfulness = (raster: Raster) =>
  average(raster, (channels) => Math.max(...channels) - Math.min(...channels));
const brightness = (raster: Raster) =>
  average(raster, (channels) => channels.reduce((sum, value) => sum + value, 0) / 3);

describe('pictures of prey and herbs', () => {
  it.each(THING_KINDS)('%s fits into its picture and always looks the same', (kind) => {
    const { raster, anchor } = paintThing(kind, { dot: 1 });
    const dots = dotsOf(raster);
    expect(dots.length).toBeGreaterThan(40);
    // Cut off, it would lose its dark rim there.
    const atEdge = dots.filter(
      ([x, y]) => x === 0 || y === 0 || x === raster.width - 1 || y === raster.height - 1,
    );
    for (const [, , ...color] of atEdge) expect(color).toEqual(RIM);
    // It stands on the lowest row that is not rim.
    const colored = dots.filter(([, , ...color]) => color.join() !== RIM.join());
    expect(Math.max(...colored.map(([, y]) => y ?? 0)) + 1).toBe(anchor.y);
    expect(anchor.x).toBe(raster.width / 2);
    expect(paintThing(kind, { dot: 1 }).raster.data).toEqual(raster.data);
  });

  it('are twelve different ones', () => {
    const pictures = THING_KINDS.map((kind) => paintThing(kind).raster.data.join());
    expect(new Set(pictures).size).toBe(12);
  });

  it.each(PREY_KINDS)('%s turns pale on its last day and keeps its shape', (kind) => {
    const fresh = paintThing(kind).raster;
    const pale = paintThing(kind, { isOld: true }).raster;
    const shape = (raster: Raster) => dotsOf(raster).map(([x, y]) => [x, y]);
    expect(shape(pale)).toEqual(shape(fresh));
    expect(colorfulness(pale)).toBeLessThan(colorfulness(fresh) * 0.7);
    expect(brightness(pale)).toBeGreaterThan(brightness(fresh) + 20);
  });

  it('of prey are finer in the world than those of plants, and big in the bag', () => {
    const widthOf = (kind: (typeof THING_KINDS)[number], dot?: number) =>
      paintThing(kind, dot === undefined ? {} : { dot }).raster.width;
    expect(widthOf('mouse')).toBe(widthOf('mouse', 1));
    expect(widthOf('yarrow')).toBe(widthOf('yarrow', 2));
    expect(widthOf('mouse', 3)).toBe(widthOf('mouse') * 3);
  });
});

describe('the picture of the ball of moss', () => {
  const frames = Array.from({ length: BALL_FRAMES }, (_, at) => paintBall(at));

  it('is another one for each part of a turn, all equally large and with a whole rim', () => {
    expect(new Set(frames.map(({ raster }) => raster.data.join())).size).toBe(BALL_FRAMES);
    const sizes = frames.map(({ raster, anchor }) => {
      const dots = dotsOf(raster);
      const atEdge = dots.filter(
        ([x, y]) => x === 0 || y === 0 || x === raster.width - 1 || y === raster.height - 1,
      );
      expect(atEdge).toEqual([]);
      expect(anchor.x).toBe(raster.width / 2);
      // It rests on the ground. Moss is not perfectly round, so a dot more or less is fine.
      const colored = dots.filter(([, , ...color]) => color.join() !== RIM.join());
      const foot = Math.max(...colored.map(([, y]) => y ?? 0)) + 1;
      expect(Math.abs(foot - anchor.y)).toBeLessThanOrEqual(2);
      return colored.length;
    });
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeLessThan(1.2);
    expect(paintBall(3).raster.data).toEqual(frames[3]?.raster.data);
  });

  it('goes around in both directions and begins anew', () => {
    const names = Array.from({ length: 200 }, (_, at) => ballName(at / 50));
    expect(new Set(names)).toEqual(new Set(frames.map((_, at) => `ball/${String(at)}`)));
    expect(ballName(0)).toBe('ball/0');
    expect([ballName(0.2), ballName(-0.2)]).toEqual(['ball/1', 'ball/7']);
    expect(ballName(-400.37)).toMatch(/^ball\/[0-7]$/);
  });
});

it('LICENSES.md names the current world pictures and icons', () => {
  const ledger = readFileSync(new URL('../../LICENSES.md', import.meta.url), 'utf8');
  const { source, output } = worldChecksums();
  for (const checksum of [source, output, iconChecksum(), screenChecksum()]) {
    expect(ledger).toContain(checksum);
  }
});

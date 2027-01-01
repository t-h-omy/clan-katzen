import type { Raster } from '../cat/render.ts';

/** Bright enough on every ground at night. */
export const MOON = 0xaab8d0;

/**
 * Moonlight on a cat: a line one pixel wide where its fur meets the open sky. Black fur would
 * be lost in the dark without it. Below the body no light falls.
 */
export function moonlit({ width, height, data }: Raster): Raster {
  const line = new Uint8ClampedArray(data.length);
  const isFur = (x: number, y: number) =>
    x >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3] !== 0;
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < height && !isFur(x, y); y += 1) {
      if (!isFur(x, y + 1) && !isFur(x - 1, y) && !isFur(x + 1, y)) continue;
      line.set([MOON >> 16, (MOON >> 8) & 255, MOON & 255, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data: line };
}

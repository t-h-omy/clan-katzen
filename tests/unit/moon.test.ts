import { describe, expect, it } from 'vitest';
import { GROUNDS } from '../../src/game/core/terrain.ts';
import { DIRECTIONS } from '../../src/game/presentation/cat/pose.ts';
import { renderCat } from '../../src/game/presentation/cat/render.ts';
import { GROUND_LOOK } from '../../src/game/presentation/world/ground.ts';
import { lightAt, litBy } from '../../src/game/presentation/world/light.ts';
import { MOON, moonlit } from '../../src/game/presentation/world/moon.ts';
import { sliceGame } from '../fixtures/game.ts';

const { appearance } = sliceGame().player;
/** A picture from letters: `#` is fur, everything else is empty. */
function drawn(...rows: string[]) {
  const width = rows[0]?.length ?? 0;
  const data = new Uint8ClampedArray(width * rows.length * 4);
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x += 1) {
      if (row[x] === '#') data.set([1, 2, 3, 255], (y * width + x) * 4);
    }
  });
  return { width, height: rows.length, data };
}
/** The same the other way round, with `o` for the line. */
function lineOf(raster: ReturnType<typeof drawn>) {
  const { width, height, data } = moonlit(raster);
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => (data[(y * width + x) * 4 + 3] ? 'o' : '.')).join(''),
  );
}

describe('moonlight on a cat', () => {
  it('follows the back and ends where the body hides the sky', () => {
    const cat = drawn('........', '..##....', '.#####..', '.#...#..', '.#...#..', '........');
    expect(lineOf(cat)).toEqual([
      '..oo....',
      '.o..oo..',
      'o.....o.',
      'o.....o.',
      'o.....o.',
      '........',
    ]);
  });

  it('never lies on the fur, for any way a cat can look', () => {
    for (const direction of DIRECTIONS) {
      const cat = renderCat(appearance, { pose: 'walk', frame: 1, direction });
      const { data } = moonlit(cat);
      let pixels = 0;
      for (let at = 3; at < data.length; at += 4) {
        if (!data[at]) continue;
        pixels += 1;
        expect(cat.data[at]).toBe(0);
        expect([data[at - 3], data[at - 2], data[at - 1]]).toEqual([0xaa, 0xb8, 0xd0]);
      }
      expect(pixels, direction).toBeGreaterThan(20);
    }
  });

  it('stands out on every ground at night as clearly as a symbol has to', () => {
    const { land } = lightAt(0, 'newleaf');
    const lightOf = (color: number) =>
      [0.2126, 0.7152, 0.0722].reduce((sum, weight, part) => {
        const value = ((color >> (16 - 8 * part)) & 255) / 255;
        return sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      }, 0);
    for (const ground of GROUNDS) {
      for (const shade of GROUND_LOOK[ground].shades) {
        const contrast = (lightOf(MOON) + 0.05) / (lightOf(litBy(shade, land)) + 0.05);
        expect(contrast, ground).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

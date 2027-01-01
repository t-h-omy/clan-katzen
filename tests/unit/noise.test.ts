import { describe, expect, it } from 'vitest';
import { hillRows, hills } from '../../src/game/presentation/world/noise.ts';

describe('noise', () => {
  it.each([
    [7, 1],
    [14, 5],
    [9, 5],
  ])('reads the same hills a row at a time, %i apart', (size, salt) => {
    const width = 130;
    for (const from of [0, -208, 1536, 5]) {
      const heightsAt = hillRows(from, width, size, salt);
      // In order, across a border between two points, back again and far apart.
      for (const y of [-25, -24, 0, 1, size - 1, size, size + 1, 2, 4 * 77, 4 * 78]) {
        const expected = Array.from({ length: width }, (_, x) => hills(from + x, y, size, salt));
        expect([...heightsAt(y)], `row ${y} from ${from}`).toEqual(expected);
      }
    }
  });

  it('keeps two fields apart', () => {
    const [one, other] = [hillRows(0, 20, 7, 1), hillRows(0, 20, 7, 3)];
    const [first, second] = [one(4), other(4)];
    expect([...first]).toEqual(Array.from({ length: 20 }, (_, x) => hills(x, 4, 7, 1)));
    expect([...first]).not.toEqual([...second]);
  });
});

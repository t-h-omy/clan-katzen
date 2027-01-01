import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { catChecksums } from '../../scripts/assets/cat-checksums.ts';
import { COAT_PAIRS, DEFAULT_APPEARANCE, isCoatVisible } from '../../src/game/core/creator.ts';
import type { Appearance } from '../../src/game/core/state.ts';
import { APPEARANCE_OPTIONS } from '../../src/game/core/state.ts';
import { FrameCache } from '../../src/game/presentation/cat/frame-cache.ts';
import { EYES, FUR, RIM, TORTOISESHELL } from '../../src/game/presentation/cat/palette.ts';
import type { Pose } from '../../src/game/presentation/cat/pose.ts';
import { DIRECTIONS, POSE_FRAMES } from '../../src/game/presentation/cat/pose.ts';
import type { Raster } from '../../src/game/presentation/cat/render.ts';
import {
  catKey,
  portraitKey,
  renderCat,
  renderPortrait,
} from '../../src/game/presentation/cat/render.ts';

const POSES = Object.keys(POSE_FRAMES) as Pose[];
const look = (changes: Partial<Appearance>): Appearance => ({ ...DEFAULT_APPEARANCE, ...changes });
const idle = { pose: 'idle', frame: 0, direction: 'south' } as const;

function colors({ data }: Raster): Map<number, number> {
  const result = new Map<number, number>();
  for (let index = 0; index < data.length; index += 4) {
    const [r = 0, g = 0, b = 0, alpha] = data.subarray(index, index + 4);
    const color = (r << 16) | (g << 8) | b;
    if (alpha) result.set(color, (result.get(color) ?? 0) + 1);
  }
  return result;
}

function touchesEdge({ width, height, data }: Raster): boolean {
  for (let index = 0; index < width * height; index += 1) {
    const [x, y] = [index % width, Math.floor(index / width)];
    const isEdge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
    if (isEdge && data[index * 4 + 3]) return true;
  }
  return false;
}

/** Center column of all pixels with this color. */
function columnOf({ width, data }: Raster, color: number): number {
  const columns: number[] = [];
  for (let index = 0; index < data.length / 4; index += 1) {
    const [r = 0, g = 0, b = 0, alpha] = data.subarray(index * 4, index * 4 + 4);
    if (alpha && ((r << 16) | (g << 8) | b) === color) columns.push(index % width);
  }
  return columns.reduce((sum, x) => sum + x, 0) / columns.length;
}

/** Every pair of option values appears in at least one look. */
function pairwiseLooks(): Appearance[] {
  const options = Object.entries(APPEARANCE_OPTIONS) as [keyof Appearance, readonly string[]][];
  const looks: Appearance[] = [];
  const covered = new Set<string>();
  options.forEach(([first, firstValues], a) => {
    for (const [second, secondValues] of options.slice(a + 1)) {
      for (const one of firstValues) {
        for (const two of secondValues) {
          if (covered.has(`${first}${one}${second}${two}`)) continue;
          const made = Object.fromEntries(
            options.map(([key, values], at) => [key, values[(looks.length + at) % values.length]]),
          ) as Record<keyof Appearance, string>;
          made[first] = one;
          made[second] = two;
          options.forEach(([left], i) => {
            for (const [right] of options.slice(i + 1)) {
              covered.add(`${left}${made[left]}${right}${made[right]}`);
            }
          });
          looks.push(made as Appearance);
        }
      }
    }
  });
  return looks;
}

/** Perceived distance in Oklab. */
function distance(first: number, second: number): number {
  const lab = (color: number) => {
    const [r = 0, g = 0, b = 0] = [color >> 16, (color >> 8) & 255, color & 255].map((channel) => {
      const part = channel / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ] as const;
  };
  const [a, b] = [lab(first), lab(second)];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe('cat renderer (CC-01)', () => {
  it('changes the picture with every option', () => {
    for (const [option, values] of Object.entries(APPEARANCE_OPTIONS)) {
      const base = look({ baseColor: 'gray', pattern: 'tabby' });
      const pictures = values.map((value) => {
        const changed = { ...base, [option]: value };
        return DIRECTIONS.map((direction) =>
          renderCat(changed, { ...idle, direction }).data.join(),
        ).join();
      });
      expect(new Set(pictures).size, option).toBe(values.length);
    }
  });

  it('keeps bulky and slim cats inside the cell in all frames', () => {
    const extremes = [
      look({ body: 'stocky', furLength: 'long', tail: 'bushy' }),
      look({ body: 'slim', tail: 'standard', ears: 'rounded' }),
    ];
    for (const extreme of extremes) {
      for (const pose of POSES) {
        for (const direction of DIRECTIONS) {
          for (let frame = 0; frame < POSE_FRAMES[pose]; frame += 1) {
            const raster = renderCat(extreme, { pose, frame, direction, rim: true });
            expect(touchesEdge(raster), `${pose} ${frame} ${direction}`).toBe(false);
          }
        }
      }
    }
  });

  it('moves in every pose, whatever side it is seen from', () => {
    for (const pose of POSES) {
      for (const direction of DIRECTIONS) {
        const frames = Array.from({ length: POSE_FRAMES[pose] }, (_, frame) =>
          renderCat(look({}), { pose, frame, direction }).data.join(),
        );
        expect(new Set(frames).size, `${pose} ${direction}`).toBeGreaterThan(1);
      }
    }
  });

  it('turns one ear at a time to its side while it listens', () => {
    const EAR_ROWS = 27;
    // From where to where the ears reach in the picture from the front.
    const reach = (pose: 'sit' | 'listen', frame: number) => {
      const { width, data } = renderCat(look({ ears: 'pointed' }), {
        pose,
        frame,
        direction: 'south',
      });
      const columns: number[] = [];
      for (let pixel = 0; pixel < EAR_ROWS * width; pixel += 1) {
        if ((data[pixel * 4 + 3] ?? 0) > 0) columns.push(pixel % width);
      }
      return { from: Math.min(...columns), to: Math.max(...columns) };
    };
    const [calm, right, left] = [reach('sit', 0), reach('listen', 0), reach('listen', 1)];
    expect(right.from).toBeLessThan(calm.from);
    expect(left.to).toBeGreaterThan(calm.to);
    expect(right.to).toBeLessThan(left.to);
    expect(right.from).toBeLessThan(left.from);
  });

  it('draws both eyes for every pair of options', () => {
    const looks = pairwiseLooks();
    for (const appearance of looks) {
      const [front, portrait] = [renderCat(appearance, idle), renderPortrait(appearance)];
      for (const eye of [appearance.leftEye, appearance.rightEye]) {
        expect(colors(front).has(EYES[eye]), JSON.stringify(appearance)).toBe(true);
        expect(colors(portrait).has(EYES[eye]), JSON.stringify(appearance)).toBe(true);
      }
    }
  });

  it('keeps each eye on its own side', () => {
    const odd = look({ leftEye: 'blue', rightEye: 'amber' });
    for (const front of [renderCat(odd, idle), renderPortrait(odd)]) {
      // The cat faces the viewer, so its right eye is on the left.
      expect(columnOf(front, EYES.amber)).toBeLessThan(columnOf(front, EYES.blue));
    }
    const seen = (direction: 'east' | 'west' | 'north') => {
      const found = colors(renderCat(odd, { ...idle, direction }));
      return [found.has(EYES.blue), found.has(EYES.amber)];
    };
    expect(seen('east')).toEqual([false, true]);
    expect(seen('west')).toEqual([true, false]);
    expect(seen('north')).toEqual([false, false]);
  });

  it('draws kits smaller, with the same coat and both eyes', () => {
    const odd = look({ leftEye: 'blue', rightEye: 'amber', furLength: 'long', tail: 'bushy' });
    const height = ({ width, data }: Raster) => {
      const rows = new Set<number>();
      for (let index = 3; index < data.length; index += 4) {
        if (data[index]) rows.add(Math.floor(index / 4 / width));
      }
      return rows.size;
    };
    for (const pose of POSES) {
      for (const direction of DIRECTIONS) {
        const [grown, kit] = [false, true].map((young) =>
          renderCat(odd, { pose, frame: 0, direction, young }),
        ) as [Raster, Raster];
        expect(height(kit), `${pose} ${direction}`).toBeLessThan(height(grown) * 0.85);
        expect(touchesEdge(kit)).toBe(false);
      }
    }
    const kit = renderCat(odd, { ...idle, young: true });
    expect(columnOf(kit, EYES.amber)).toBeLessThan(columnOf(kit, EYES.blue));
    expect(colors(kit).has(FUR.gray[2])).toBe(true);
    // Its portrait has the same head with bigger eyes.
    const [grown, young] = [renderPortrait(odd), renderPortrait(odd, true)].map((raster) =>
      colors(raster).get(EYES.blue),
    );
    expect(young).toBeGreaterThan((grown ?? 0) * 1.3);
  });

  it('closes the eyes while asleep', () => {
    expect(colors(renderCat(look({}), { ...idle, pose: 'sleep' })).has(EYES.green)).toBe(false);
  });

  it('shows the same coat colors in portrait and world', () => {
    for (const patternColor of COAT_PAIRS.gray) {
      const coat = look({ pattern: 'tabby', patternColor });
      for (const raster of [renderCat(coat, idle), renderPortrait(coat)]) {
        const found = colors(raster);
        expect(found.has(FUR.gray[2]) && found.has(FUR[patternColor][2]), patternColor).toBe(true);
      }
    }
  });

  it('adds the rim around the unchanged cat', () => {
    const [plain, rimmed] = [
      renderCat(look({}), idle),
      renderCat(look({}), { ...idle, rim: true }),
    ];
    let added = 0;
    for (let index = 0; index < plain.data.length; index += 4) {
      const [before, after] = [plain, rimmed].map(({ data }) =>
        data.slice(index, index + 4).join(),
      );
      if (before === after) continue;
      expect(plain.data[index + 3]).toBe(0);
      expect(after).toBe([RIM >> 16, (RIM >> 8) & 255, RIM & 255, 255].join());
      added += 1;
    }
    expect(added).toBeGreaterThan(40);
  });

  it('gives equal pictures equal keys', () => {
    expect(catKey(look({ patternColor: 'black' }), idle)).toBe(catKey(look({}), idle));
    const tabby = look({ pattern: 'tabby' });
    expect(portraitKey(tabby)).not.toBe(portraitKey({ ...tabby, patternColor: 'black' }));
    const kinds = [{}, { rim: true }, { young: true }, { rim: true, young: true }];
    expect(new Set(kinds.map((kind) => catKey(tabby, { ...idle, ...kind }))).size).toBe(4);
    expect(catKey(tabby, { ...idle, rim: false, young: false })).toBe(catKey(tabby, idle));
  });
});

describe('coat pairs', () => {
  it('allow exactly the pairs that differ in every shade', () => {
    for (const baseColor of APPEARANCE_OPTIONS.baseColor) {
      const bases = baseColor === 'tortoiseshell' ? TORTOISESHELL : [baseColor];
      const visible = APPEARANCE_OPTIONS.patternColor.filter((color) =>
        bases.every((base) =>
          [1, 2, 3].every((tone) => distance(FUR[base][tone] ?? 0, FUR[color][tone] ?? 0) > 0.12),
        ),
      );
      expect(COAT_PAIRS[baseColor], baseColor).toEqual(visible);
    }
  });

  it('keep every pattern color usable and ignore it on solid coats', () => {
    expect(new Set(Object.values(COAT_PAIRS).flat()).size).toBe(7);
    expect(isCoatVisible(look({ baseColor: 'white', patternColor: 'white' }))).toBe(true);
    expect(
      isCoatVisible(look({ baseColor: 'white', patternColor: 'white', pattern: 'tabby' })),
    ).toBe(false);
  });
});

describe('FrameCache', () => {
  it('drops the longest unused frame and never one in use', () => {
    const dispose = vi.fn();
    const cache = new FrameCache<string>(2, dispose);
    for (const key of ['a', 'b', 'c']) cache.acquire(key, () => key);
    expect(cache.size).toBe(3);
    cache.release('b');
    expect(dispose.mock.calls).toEqual([['b', 'b']]);
    cache.release('c');
    cache.release('a');
    expect(cache.acquire('a', () => 'new')).toBe('a');
    cache.acquire('d', () => 'd');
    expect(dispose).toHaveBeenLastCalledWith('c', 'c');
    expect(() => {
      cache.release('c');
    }).toThrow();
  });
});

it('LICENSES.md names the current cat generator and output', () => {
  const ledger = readFileSync(new URL('../../LICENSES.md', import.meta.url), 'utf8');
  const { source, output } = catChecksums();
  expect(ledger).toContain(source);
  expect(ledger).toContain(output);
});

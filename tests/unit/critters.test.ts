import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { DIRECTIONS } from '../../src/game/presentation/cat/pose.ts';
import type { CritterPose } from '../../src/game/presentation/world/critters.ts';
import {
  CRITTER_FRAMES,
  CRITTER_KINDS,
  critterName,
  isCritter,
  paintCritter,
} from '../../src/game/presentation/world/critters.ts';

const POSES = Object.keys(CRITTER_FRAMES) as CritterPose[];
const pictures = CRITTER_KINDS.flatMap((kind) =>
  POSES.flatMap((pose) =>
    DIRECTIONS.flatMap((direction) =>
      Array.from({ length: CRITTER_FRAMES[pose] }, (_, frame) => ({
        name: critterName(kind, pose, direction, frame),
        ...paintCritter(kind, pose, direction, frame),
      })),
    ),
  ),
);
/** Rows and columns with at least one solid dot. A shadow is not solid. */
function extent({ raster: { width, data } }: (typeof pictures)[number]) {
  const solid = [...data.keys()].filter((at) => at % 4 === 3 && data[at] === 255);
  const dots = solid.map((at) => Math.floor(at / 4));
  const [xs, ys] = [dots.map((dot) => dot % width), dots.map((dot) => Math.floor(dot / width))];
  return {
    dots: dots.length,
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}
const picture = (name: string) => {
  const found = pictures.find((one) => one.name === name);
  if (!found) throw new Error(`no picture ${name}`);
  return found;
};

describe('living prey', () => {
  it('has pictures for every animal that a lesson sends', () => {
    for (const { prey } of content.quests) if (prey) expect(isCritter(prey.kind)).toBe(true);
  });

  it('is complete in every picture and never cut off', () => {
    expect(new Set(pictures.map(({ name }) => name)).size).toBe(pictures.length);
    for (const one of pictures) {
      const { dots, left, right, top, bottom } = extent(one);
      expect(dots, one.name).toBeGreaterThan(60);
      expect(Math.min(left, top), one.name).toBeGreaterThan(0);
      expect(right, one.name).toBeLessThan(one.raster.width - 1);
      expect(bottom, one.name).toBeLessThan(one.raster.height - 1);
      // The anchor lies between its paws.
      expect(Math.abs(one.anchor.y - bottom), one.name).toBeLessThanOrEqual(4);
    }
  });

  it('looks different from every side and in every pose', () => {
    for (const kind of CRITTER_KINDS) {
      const first = POSES.flatMap((pose) =>
        DIRECTIONS.map((direction) => picture(critterName(kind, pose, direction, 1)).raster.data),
      );
      expect(new Set(first.map((data) => data.join())).size).toBe(first.length);
    }
  });

  it('sits up as soon as it has noticed something', () => {
    for (const kind of CRITTER_KINDS) {
      for (const direction of DIRECTIONS) {
        const heightOf = (pose: CritterPose) => {
          const { top, bottom } = extent(picture(critterName(kind, pose, direction, 0)));
          return bottom - top;
        };
        expect(heightOf('alert'), direction).toBeGreaterThan(heightOf('idle') + 2);
      }
    }
  });
});

import type { ZoneDef } from '../../core/content.ts';
import type { Material, Tread } from '../../core/sound.ts';
import type { SceneLeap } from '../../core/stage.ts';
import type { Vec2 } from '../../core/state.ts';
import type { Ground } from '../../core/terrain.ts';
import { GROUNDS } from '../../core/terrain.ts';

const MATERIAL: Readonly<Record<Ground, Material>> = {
  grass: 'grass',
  meadow: 'grass',
  leaves: 'grass',
  needles: 'soil',
  sand: 'soil',
  path: 'soil',
  gravel: 'stone',
  mud: 'soil',
  den: 'soil',
  shallow: 'water',
  deep: 'water',
};
/** What a paw at this spot steps on. */
export function materialAt(
  { width, map }: Pick<ZoneDef, 'width' | 'map'>,
  { x, y }: Vec2,
): Material {
  const ground = GROUNDS[map.ground[Math.floor(y) * width + Math.floor(x)] ?? 0];
  return MATERIAL[ground ?? 'grass'];
}

/** Tiles covered by one round of paws. Two of them touch the ground in each round. */
export const STRIDE: Readonly<Record<Tread, number>> = { walk: 1.1, sprint: 1.9, crouch: 0.7 };

/** Notices when a paw touches the ground, as the picture of the cat shows it. */
export class Paws {
  #tread: Tread | undefined;
  #contacts = 0;
  #isAir = false;

  /**
   * How a paw comes down right now, if one does. `walked` counts the tiles. Without a tread
   * the cat stands.
   */
  touch(tread: Tread | undefined, walked: number, leap?: SceneLeap['phase']): Tread | undefined {
    // A game that has just been loaded does not land, although the last one was in the air.
    const isLanding = this.#isAir && leap === 'land';
    this.#isAir = leap === 'air';
    const gait = leap ? undefined : tread;
    const contacts = gait ? Math.floor((walked / STRIDE[gait]) * 2) : 0;
    const isTouching = gait !== undefined && gait === this.#tread && contacts > this.#contacts;
    this.#tread = gait;
    this.#contacts = contacts;
    if (isLanding) return 'sprint';
    return isTouching ? gait : undefined;
  }
}

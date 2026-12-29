import type { Roll } from '../game/core/creator.ts';
import { nextWord } from '../game/core/rng.ts';

/** Start value of a new game. */
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;

/** Rolls of the creator. They never touch the streams of a game. */
export function createRoll(seed: number): Roll {
  let state = seed >>> 0 || 1;
  return (limit) => {
    state = nextWord(state);
    return Math.floor((state / 2 ** 32) * limit);
  };
}

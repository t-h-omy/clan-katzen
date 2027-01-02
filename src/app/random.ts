import type { Roll } from '../game/core/creator.ts';
import { nextWord } from '../game/core/rng.ts';

/** Start value of a new game. */
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;

/** Names a save. `randomUUID` would be missing on pages without https. */
export const randomId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

/** Rolls of the creator. They never touch the streams of a game. */
export function createRoll(seed: number): Roll {
  let state = seed >>> 0 || 1;
  return (limit) => {
    state = nextWord(state);
    return Math.floor((state / 2 ** 32) * limit);
  };
}

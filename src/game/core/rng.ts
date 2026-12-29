export const STREAMS = ['world', 'prey', 'npc', 'quest'] as const;
export type Stream = (typeof STREAMS)[number];
export type RngState = Record<Stream, number>;

const SALTS: RngState = {
  world: 0x9e3779b9,
  prey: 0x85ebca6b,
  npc: 0xc2b2ae35,
  quest: 0x27d4eb2f,
};

export function seedStreams(seed: number): RngState {
  const derive = (stream: Stream) => (seed ^ SALTS[stream]) >>> 0 || 1;
  return {
    world: derive('world'),
    prey: derive('prey'),
    npc: derive('npc'),
    quest: derive('quest'),
  };
}

/** One xorshift32 word. */
export function nextWord(state: number): number {
  let word = state;
  word ^= word << 13;
  word ^= word >>> 17;
  word ^= word << 5;
  return word >>> 0;
}

/** Advances one stream and returns a sample in [0, 1). */
export function sample(rng: RngState, stream: Stream): number {
  rng[stream] = nextWord(rng[stream]);
  return rng[stream] / 2 ** 32;
}

export function chance(rng: RngState, stream: Stream, probability: number): boolean {
  return sample(rng, stream) < probability;
}

/** Picks by cumulative weight in code unit order of the IDs. */
export function pickWeighted<K extends string>(
  rng: RngState,
  stream: Stream,
  weights: Readonly<Partial<Record<K, number>>>,
): K {
  const entries = (Object.entries(weights) as [K, number][])
    .filter(([, weight]) => weight > 0)
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const last = entries.at(-1);
  if (!last) throw new RangeError('No positive weight');
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  const target = sample(rng, stream) * total;
  let cumulative = 0;
  for (const [id, weight] of entries) {
    cumulative += weight;
    if (target < cumulative) return id;
  }
  return last[0];
}

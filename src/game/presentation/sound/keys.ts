import type { Ambience, Cue, Music } from '../../core/sound.ts';
import { AMBIENCES, MATERIALS, MUSIC, SIGNALS, TREADS } from '../../core/sound.ts';

/** Paws never sound twice in a row exactly the same. */
const STEP_VARIANTS = 3;

/** Names one rendered sound, for example `music/camp`, `ambience/wind` or `cue/soil.walk/2`. */
export type SoundKey = `music/${Music}` | `ambience/${Ambience}` | `cue/${Cue}/${number}`;

/** How many kinds of a short sound there are. */
export const variantsOf = (cue: Cue): number =>
  cue in SIGNALS ? SIGNALS[cue as keyof typeof SIGNALS] : STEP_VARIANTS;
export const CUES: readonly Cue[] = [
  ...(Object.keys(SIGNALS) as (keyof typeof SIGNALS)[]),
  ...MATERIALS.flatMap((material) => TREADS.map((gait): Cue => `${material}.${gait}`)),
];
export const CUE_KEYS: readonly SoundKey[] = CUES.flatMap((cue) =>
  Array.from({ length: variantsOf(cue) }, (_, variant): SoundKey => `cue/${cue}/${variant}`),
);
export const SOUND_KEYS: readonly SoundKey[] = [
  ...MUSIC.map((name): SoundKey => `music/${name}`),
  ...AMBIENCES.map((name): SoundKey => `ambience/${name}`),
  ...CUE_KEYS,
];

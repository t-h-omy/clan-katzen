import type { Gait } from './state.ts';

/** Pieces of music. Each of them goes on without an end. */
export const MUSIC = ['camp', 'forest', 'night', 'ceremony'] as const;
export type Music = (typeof MUSIC)[number];

/** What surrounds the cat without an end. */
export const AMBIENCES = ['wind', 'crickets', 'water'] as const;
export type Ambience = (typeof AMBIENCES)[number];

/** What a paw may step on. */
export const MATERIALS = ['soil', 'grass', 'stone', 'water'] as const;
export type Material = (typeof MATERIALS)[number];
/** Every gait that moves the paws. */
export const TREADS = ['walk', 'sprint', 'crouch'] as const satisfies readonly Gait[];
export type Tread = (typeof TREADS)[number];
/** A paw of the player's cat touches the ground. */
export interface Footfall {
  material: Material;
  tread: Tread;
}

/** Short sounds and how many kinds of each there are. */
export const SIGNALS = {
  press: 1,
  open: 1,
  refused: 1,
  leap: 2,
  caught: 1,
  missed: 2,
  smell: 1,
  smellOff: 1,
  noticed: 1,
  startled: 1,
  rustle: 2,
  purr: 1,
  quest: 1,
  met: 1,
  done: 1,
  award: 1,
  warning: 1,
  bond: 1,
  drink: 1,
  eat: 2,
  mew: 3,
  cheer: 1,
  bird: 3,
  owl: 2,
  morning: 1,
  evening: 1,
  lost: 1,
} as const;
export type Signal = keyof typeof SIGNALS;
export type Cue = Signal | `${Material}.${Tread}`;

/** One short sound. */
export interface Sounding {
  cue: Cue;
  delayMs?: number;
  /** How loud it is, from 0 to 1. */
  gain?: number;
  /** Small cats have high voices. 1 is a grown cat. */
  pitch?: number;
}
/** Everything that is to be heard at one moment. */
export interface SoundFrame {
  music: Music | undefined;
  /** How loud each of them is, from 0 to 1. */
  ambience: Partial<Record<Ambience, number>>;
  /** What calls now and then from somewhere. */
  caller: 'bird' | 'owl' | undefined;
  /** A panel lies over the world, or the cat sneaks. Both let the music step back. */
  hush: 'panel' | 'sneak' | undefined;
  /** What has just happened. Every frame tells only what is new. */
  cues: readonly Sounding[];
}

export const BUSES = ['music', 'effects', 'ambience'] as const;
export type Bus = (typeof BUSES)[number];
/** From 0 to 100. */
export interface Volumes extends Record<'master' | Bus, number> {
  isMuted: boolean;
}
/** Browsers allow no sound before the first press, and some of them not even then. */
export type SoundState = 'waiting' | 'on' | 'failed';

/** Port between the app and whatever makes the sound. Without any sound the game goes on. */
export interface SoundPlayer {
  /** Call it from a press, because nothing else may start sound. */
  wake(): void;
  /** Begins again after a failure. Also from a press. */
  retry(): void;
  show(frame: SoundFrame): void;
  step(step: Footfall): void;
  /** A sound of a menu, which belongs to no moment of the game. */
  play(cue: Signal): void;
  setVolumes(volumes: Volumes): void;
  /** Silent while nobody looks at the page. */
  setAway(isAway: boolean): void;
  state: () => SoundState;
  /** Tells about every change of the state. Returns the way to stop. */
  subscribe: (listener: () => void) => () => void;
}

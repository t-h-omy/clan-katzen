import type { Bus, Cue, SoundFrame, Volumes } from '../../core/sound.ts';
import { BUSES, SIGNALS } from '../../core/sound.ts';

/** GDD §16.4: more would only be noise. Calls from the forest count as well. */
export const MAX_VOICES = 16;
/** Music changes this slowly. */
export const CROSSFADE_S = 1.5;
/** The same sound twice within this time is one sound. */
const SAME_MS = 60;
/** Paws that touch down faster than this are heard as one. */
const STEP_MS = 75;

const ALARMS: readonly Cue[] = ['noticed', 'startled', 'warning', 'lost', 'refused'];
const CALLS: readonly Cue[] = ['bird', 'owl'];
const isStep = (cue: Cue) => !(cue in SIGNALS);
/** What matters more may take the place of what matters less. */
export function priorityOf(cue: Cue): number {
  if (CALLS.includes(cue)) return 0;
  if (isStep(cue)) return 1;
  return ALARMS.includes(cue) ? 3 : 2;
}
export const busOf = (cue: Cue): Bus => (CALLS.includes(cue) ? 'ambience' : 'effects');

/** Ears hear in ratios. At half of the way a sound seems half as loud. */
export const gainOf = (percent: number): number => (percent / 100) ** 2;
const HUSHED: Readonly<Record<NonNullable<SoundFrame['hush']>, Partial<Record<Bus, number>>>> = {
  panel: { music: 0.55, ambience: 0.4 },
  sneak: { music: 0.6 },
};
/** How loud each bus is now. */
export function levelsOf(
  volumes: Volumes,
  hush: SoundFrame['hush'],
): Readonly<Record<'master' | Bus, number>> {
  const level = (bus: Bus) => gainOf(volumes[bus]) * ((hush && HUSHED[hush][bus]) ?? 1);
  return {
    master: gainOf(volumes.master),
    music: level('music'),
    effects: level('effects'),
    ambience: level('ambience'),
  };
}
/** Whether anything at all can be heard. If not, nothing needs to be rendered. */
export const isAudible = (volumes: Volumes): boolean =>
  !volumes.isMuted && volumes.master > 0 && BUSES.some((bus) => volumes[bus] > 0);

export interface Voice {
  cue: Cue;
}
/** Decides which short sounds are heard, without a word about how they are made. */
export class Voices<T extends Voice> {
  /** Oldest first. */
  readonly #playing = new Set<T>();
  readonly #last = new Map<string, number>();

  get count(): number {
    return this.#playing.size;
  }

  /**
   * Whether this sound may start at that moment. `evicted` has to stop for it: the oldest of
   * those that matter least, if there is no other room.
   */
  admit(cue: Cue, startMs: number): { isHeard: boolean; evicted?: T } {
    const kind = isStep(cue) ? 'step' : cue;
    const since = Math.abs(startMs - (this.#last.get(kind) ?? -Infinity));
    if (since < (kind === 'step' ? STEP_MS : SAME_MS)) return { isHeard: false };
    let evicted: T | undefined;
    if (this.#playing.size >= MAX_VOICES) {
      for (const voice of this.#playing) {
        const [less, least] = [priorityOf(voice.cue), evicted ? priorityOf(evicted.cue) : Infinity];
        if (less < least) evicted = voice;
      }
      if (!evicted || priorityOf(evicted.cue) > priorityOf(cue)) return { isHeard: false };
      this.#playing.delete(evicted);
    }
    this.#last.set(kind, startMs);
    return { isHeard: true, ...(evicted && { evicted }) };
  }

  add(voice: T): void {
    this.#playing.add(voice);
  }

  remove(voice: T): void {
    this.#playing.delete(voice);
  }

  /** The next ones have a clock of their own. */
  clear(): void {
    this.#playing.clear();
    this.#last.clear();
  }
}

/** Structural stand-in for an `AudioParam`, so that this runs without a browser. */
export interface Param {
  cancelScheduledValues(time: number): unknown;
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
}
/**
 * Moves a loudness evenly. It knows by itself how far it has come, because not every
 * browser tells the value in the middle of a move.
 */
export class Fader {
  readonly #param: Param;
  #from: number;
  #to: number;
  #start = 0;
  #end = 0;

  constructor(param: Param, value: number) {
    this.#param = param;
    this.#from = value;
    this.#to = value;
    param.setValueAtTime(value, 0);
  }

  get goal(): number {
    return this.#to;
  }

  at(time: number): number {
    if (time >= this.#end) return this.#to;
    if (time <= this.#start) return this.#from;
    return (
      this.#from + ((this.#to - this.#from) * (time - this.#start)) / (this.#end - this.#start)
    );
  }

  /** Nothing happens if it is on its way there already. */
  move(to: number, time: number, seconds: number): void {
    if (to === this.#to) return;
    this.#from = this.at(time);
    this.#to = to;
    this.#start = time;
    this.#end = time + seconds;
    this.#param.cancelScheduledValues(time);
    this.#param.setValueAtTime(this.#from, time);
    this.#param.linearRampToValueAtTime(to, this.#end);
  }
}

import type { Tape } from './tape.ts';

/** One note. Times are in seconds. */
export interface Note {
  at: number;
  seconds: number;
  hz: number;
  gain: number;
  pan: number;
  /** Differs from note to note, for everything that rustles or breathes. */
  seed: number;
  /** When the chord changes. Strings that still ring then are damped before it does. */
  damp?: number;
}
export type Instrument = (tape: Tape, note: Note) => void;

/** Overtones above this would only hiss. */
const HIGHEST = 8_000;

/** Seconds that a string rings, at most so long that the next chord stays clean. */
const ringOf = (longest: number, { at, damp = Infinity }: Note) =>
  Math.min(longest, Math.max(0.45, (damp - at) * 1.8));

/** A plucked string. Its overtones die away first, and low strings ring longer. */
export const harp: Instrument = (tape, note) => {
  const { at, hz, gain, pan } = note;
  const ring = ringOf(2.4 * Math.sqrt(220 / hz), note);
  [1, 0.5, 0.3, 0.16, 0.09, 0.05].forEach((share, index) => {
    const overtone = index + 1;
    if (hz * overtone > HIGHEST) return;
    const release = ring / (1 + index * 0.5);
    tape.tone({ at, attack: 0.004, release, hz: hz * overtone, gain: gain * share, pan });
  });
};
/** A wooden flute with some breath. */
export const flute: Instrument = (tape, { at, seconds, hz, gain, pan, seed }) => {
  const shape = { at, attack: 0.08, hold: Math.max(0, seconds - 0.14), release: 0.28, pan };
  [1, 0.24, 0.1, 0.03].forEach((share, index) => {
    tape.tone({ ...shape, hz: hz * (index + 1), gain: gain * share, vibrato: 0.006 });
  });
  tape.hiss({ ...shape, hz: hz * 2, focus: 6, gain: gain * 0.14, seed });
};
/** Many soft voices at once. Two of them are never quite in tune, which makes them warm. */
export const choir: Instrument = (tape, { at, seconds, hz, gain, pan }) => {
  // They breathe before the next chord, which would rub against a full one.
  const shape = { at, attack: 0.9, hold: Math.max(0, seconds - 1.35), release: 1.5 };
  for (const side of [-1, 1]) {
    [1, 0.42, 0.16].forEach((share, index) => {
      tape.tone({
        ...shape,
        hz: hz * (index + 1) * (1 + side * 0.0022),
        gain: (gain * share) / 2,
        pan: pan + side * 0.45,
        vibrato: 0.003,
      });
    });
  }
};
export const bass: Instrument = (tape, note) => {
  const { at, hz, gain, pan } = note;
  [1, 0.45, 0.16].forEach((share, index) => {
    const release = ringOf(1.7, note) / (1 + index * 0.6);
    tape.tone({ at, attack: 0.02, release, hz: hz * (index + 1), gain: gain * share, pan });
  });
};
/** Small plates of wood and metal, as soft as a music box. */
export const bell: Instrument = (tape, { at, hz, gain, pan }) => {
  [1, 2, 3.01, 5.42].forEach((overtone, index) => {
    const share = [1, 0.28, 0.12, 0.05][index] ?? 0;
    if (hz * overtone > HIGHEST) return;
    const release = 1.9 / (1 + index);
    tape.tone({ at, attack: 0.003, release, hz: hz * overtone, gain: gain * share, pan });
  });
};
/** A skin struck with a soft paw. The pitch falls while it dies away. */
export const drum: Instrument = (tape, { at, hz, gain, pan, seed }) => {
  tape.tone({ at, attack: 0.005, release: 0.42, hz: hz * 1.7, to: hz * 0.8, gain, pan });
  tape.hiss({ at, attack: 0.004, release: 0.09, hz: 260, gain: gain * 0.9, pan, seed });
};
/** Dry seeds in a pod. */
export const rattle: Instrument = (tape, { at, hz, gain, pan, seed }) => {
  tape.hiss({ at, attack: 0.018, release: 0.07, hz, focus: 1.2, gain, pan, seed });
};

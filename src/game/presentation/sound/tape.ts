import { nextWord } from '../../core/rng.ts';

/** Samples per second of everything that is rendered. Nothing in it reaches 12 kHz. */
export const RATE = 24_000;
/** What has become this much quieter cannot be heard any more, here 60 dB. */
const GONE = 0.001;
/** So many samples are made at a time. Within them neither pitch nor filter moves. */
export const STRETCH = 32;
const WORDS = 2 ** 32;

const TURN = 2048;
/**
 * One turn of a sine, made of nothing but plain arithmetic. So every machine renders the
 * same samples, which the checksums in LICENSES.md rely on.
 */
const SINE = Float64Array.from({ length: TURN + 1 }, (_, at) => {
  const turn = at / TURN;
  const near = turn < 0.25 ? turn : turn < 0.75 ? 0.5 - turn : turn - 1;
  const arc = near * 2 * Math.PI;
  let [term, sum] = [arc, arc];
  for (let power = 3; power <= 17; power += 2) {
    term *= -(arc * arc) / (power * (power - 1));
    sum += term;
  }
  return sum;
});
/** Bits of an angle that lie between two values of the table. */
const FINE = 21;
/**
 * Fills the stretch with a sine. A whole turn of the angle is as large as a word, so it
 * starts again by itself. Returns the angle that it has reached.
 */
function sing(stretch: Float64Array, from: number, step: number): number {
  const wide = Math.round(step) | 0;
  let angle = from;
  for (let index = 0; index < STRETCH; index += 1) {
    angle = (angle + wide) | 0;
    const below = angle >>> FINE;
    const value = SINE[below] ?? 0;
    const share = (angle & (2 ** FINE - 1)) / 2 ** FINE;
    stretch[index] = value + ((SINE[below + 1] ?? 0) - value) * share;
  }
  return angle;
}
/** Sine of an angle in turns, which must not be negative. */
export function sine(turns: number): number {
  const at = (turns - Math.floor(turns)) * TURN;
  const index = Math.floor(at);
  const from = SINE[index] ?? 0;
  return from + ((SINE[index + 1] ?? 0) - from) * (at - index);
}

/** One half of a smooth rise from 0 to 1. */
const smooth = (share: number) => share * share * (3 - 2 * share);
const samplesOf = (seconds: number) => Math.round(seconds * RATE);
const stretchesOf = (seconds: number) => Math.max(1, Math.round((seconds * RATE) / STRETCH));
/** Loudness for each ear. From the left at -1 to the right at 1 it stays equally loud. */
const sidesOf = (pan: number) => [Math.sqrt((1 - pan) / 2), Math.sqrt((1 + pan) / 2)] as const;

/** Two channels of the same length. */
export interface Take {
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
}

/** One channel if both ears hear the same. */
export type Channels = readonly Float32Array<ArrayBuffer>[];
export const channelsOf = ({ left, right }: Take): Channels =>
  left.every((value, at) => value === right[at]) ? [left] : [left, right];

/** All times are in seconds. */
export interface Envelope {
  at: number;
  /** How long it takes until it is loudest. */
  attack: number;
  /** How long it stays so. */
  hold?: number;
  /** How long it takes to die away. */
  release: number;
  /** 1 is as loud as a sample can be. */
  gain: number;
  pan?: number;
}
export interface Tone extends Envelope {
  hz: number;
  /** The pitch glides there until the end. */
  to?: number;
  /** How far the pitch swings, as a share of it. */
  vibrato?: number;
}
export interface Hiss extends Envelope {
  /** Middle of what the filter lets through. */
  hz: number;
  to?: number;
  /** The higher, the more it sounds like a tone. */
  focus?: number;
  /** Filters it a second time, so that nothing of it hisses. */
  isDark?: boolean;
  seed: number;
}

/** Filter that lets a band of pitches through. It stays stable while the band moves. */
export class Band {
  #one = 0;
  #two = 0;
  #gain = 0;
  #a = 0;
  #b = 0;
  #c = 0;

  /** Rational arithmetic stands in for the tangent, which machines round differently. */
  tune(hz: number, focus: number): void {
    const arc = (Math.PI * Math.min(hz, RATE / 5)) / RATE;
    const square = arc * arc;
    const edge = (arc * (15 - square)) / (15 - 6 * square);
    this.#gain = 1 / focus;
    this.#a = 1 / (1 + edge * (edge + this.#gain));
    this.#b = edge * this.#a;
    this.#c = edge * this.#b;
  }

  /** Filters these samples in place, which follow those of the last call. */
  run(samples: Float64Array): void {
    let [one, two] = [this.#one, this.#two];
    const [a, b, c, gain] = [this.#a, this.#b, this.#c, this.#gain];
    for (let index = 0; index < samples.length; index += 1) {
      const rest = (samples[index] ?? 0) - two;
      const band = a * one + b * rest;
      const low = two + b * one + c * rest;
      one = 2 * band - one;
      two = 2 * low - two;
      samples[index] = band * gain;
    }
    this.#one = one;
    this.#two = two;
  }
}

/** Chance that is the same every time, from -1 to 1. */
export function createNoise(seed: number): () => number {
  let word = Math.imul(seed, 0x9e3779b1) >>> 0 || 1;
  return () => {
    word = nextWord(word);
    return (word / WORDS) * 2 - 1;
  };
}

/**
 * Sounds are laid onto it one over the other. What runs past the end of a loop goes on at
 * its beginning, so the loop has no seam.
 */
export class Tape {
  readonly left: Float32Array<ArrayBuffer>;
  readonly right: Float32Array<ArrayBuffer>;
  readonly #isLoop: boolean;

  constructor(seconds: number, { isLoop = false } = {}) {
    this.#isLoop = isLoop;
    this.left = new Float32Array(samplesOf(seconds));
    this.right = new Float32Array(samplesOf(seconds));
  }

  /**
   * Adds what `fill` writes, one stretch after the other. `share` is how much has passed.
   * Within a stretch the loudness runs evenly from one value of the envelope to the next.
   */
  add(
    { at, attack, hold = 0, release, gain, pan = 0 }: Envelope,
    fill: (stretch: Float64Array, share: number) => void,
  ): void {
    const { left, right } = this;
    const [near, far] = sidesOf(pan);
    const stretch = new Float64Array(STRETCH);
    const rise = stretchesOf(attack);
    const fall = rise + Math.round((hold * RATE) / STRETCH);
    const count = fall + stretchesOf(release);
    // Falls by 60 dB within the release, by a series instead of a power.
    const loss = 6.907755 / (count - fall);
    const fade = 1 / (1 + loss + (loss * loss) / 2 + (loss * loss * loss) / 6);
    let place = samplesOf(at);
    let [loud, level] = [0, gain];
    for (let turn = 1; turn <= count; turn += 1) {
      fill(stretch, (turn - 1) / count);
      if (turn > fall) level *= fade;
      const isLast = turn === count;
      const goal = isLast ? 0 : turn < rise ? gain * smooth(turn / rise) : level;
      const slope = (goal - loud) / STRETCH;
      for (let index = 0; index < STRETCH; index += 1) {
        if (place >= left.length) {
          if (!this.#isLoop) return;
          place -= left.length;
        }
        const value = (stretch[index] ?? 0) * loud;
        loud += slope;
        left[place] = (left[place] ?? 0) + value * near;
        right[place] = (right[place] ?? 0) + value * far;
        place += 1;
      }
    }
  }

  tone({ hz, to = hz, vibrato = 0, ...envelope }: Tone): void {
    let [angle, passed] = [0, 0];
    this.add(envelope, (stretch, share) => {
      // A player only begins to let a tone swing once it stands.
      const swing = vibrato * Math.min(1, passed * 2) * sine(passed * 5.1);
      passed += STRETCH / RATE;
      const step = (((hz + (to - hz) * share) * (1 + swing)) / RATE) * WORDS;
      angle = sing(stretch, angle, step);
    });
  }

  hiss({ hz, to = hz, focus = 0.7, isDark = false, seed, ...envelope }: Hiss): void {
    const noise = createNoise(seed);
    const bands = Array.from({ length: isDark ? 2 : 1 }, () => new Band());
    this.add(envelope, (stretch, share) => {
      for (let index = 0; index < STRETCH; index += 1) stretch[index] = noise();
      for (const band of bands) {
        band.tune(hz + (to - hz) * share, focus);
        band.run(stretch);
      }
    });
  }
}

/** Lengths in samples, none a multiple of another, so the echoes never line up. */
const COMBS = [701, 773, 839, 911];
const ALLPASSES = [151, 67];
const SPREAD = 23;

export interface RoomOptions {
  /** Loudness of the echoes beside the sound itself. */
  wet: number;
  /** How much of an echo comes back. */
  fade?: number;
  isLoop?: boolean;
}
/**
 * The echoes of a clearing between trees: many faint ones that grow darker. In a loop each
 * filter runs through it twice. The first time only fills it with what the end leaves behind.
 */
function echoesOf(
  sound: Float32Array,
  spread: number,
  { fade = 0.8, isLoop = false }: RoomOptions,
): Float32Array {
  const echoes = new Float32Array(sound.length);
  const rounds = isLoop ? [false, true] : [true];
  for (const length of COMBS) {
    const line = new Float64Array(length + spread);
    let [at, low] = [0, 0];
    for (const isHeard of rounds) {
      for (let index = 0; index < sound.length; index += 1) {
        const echo = line[at] ?? 0;
        low += (echo - low) * 0.6;
        line[at] = (sound[index] ?? 0) + low * fade;
        at = at + 1 === line.length ? 0 : at + 1;
        if (isHeard) echoes[index] = (echoes[index] ?? 0) + echo / COMBS.length;
      }
    }
  }
  for (const length of ALLPASSES) {
    const line = new Float64Array(length + spread);
    let at = 0;
    for (const isHeard of rounds) {
      for (let index = 0; index < echoes.length; index += 1) {
        const echo = line[at] ?? 0;
        const value = echoes[index] ?? 0;
        line[at] = value + echo * 0.5;
        at = at + 1 === line.length ? 0 : at + 1;
        if (isHeard) echoes[index] = echo - value * 0.5;
      }
    }
  }
  return echoes;
}
/** Puts the sound into a clearing. Each ear hears other echoes. */
export function addRoom({ left, right }: Take, options: RoomOptions): void {
  const towards = (channel: Float32Array) => {
    const sound = new Float32Array(channel.length);
    for (let at = 0; at < sound.length; at += 1) {
      sound[at] = (channel[at] ?? 0) + ((left[at] ?? 0) + (right[at] ?? 0)) / 2;
    }
    return sound;
  };
  const sides = [
    [left, echoesOf(towards(left), 0, options)],
    [right, echoesOf(towards(right), SPREAD, options)],
  ] as const;
  for (const [channel, echoes] of sides) {
    for (let at = 0; at < channel.length; at += 1) {
      channel[at] = (channel[at] ?? 0) + (echoes[at] ?? 0) * options.wet;
    }
  }
}

export function peakOf({ left, right }: Take): number {
  let peak = 0;
  for (const channel of [left, right]) {
    for (const value of channel) if (Math.abs(value) > peak) peak = Math.abs(value);
  }
  return peak;
}
/** Average strength of both channels together. */
export function loudnessOf({ left, right }: Take): number {
  let power = 0;
  for (const channel of [left, right]) for (const value of channel) power += value * value;
  return Math.sqrt(power / left.length / 2);
}
/** Lets the last moment fade, so that what still rings does not break off. */
export function fadeOut({ left, right }: Take, seconds: number): void {
  const length = Math.min(left.length, Math.round(seconds * RATE));
  for (const channel of [left, right]) {
    const start = channel.length - length;
    for (let at = start; at < channel.length; at += 1) {
      channel[at] = (channel[at] ?? 0) * ((channel.length - 1 - at) / length);
    }
  }
}
export function setPeak(take: Take, peak: number): Take {
  const share = peak / Math.max(GONE, peakOf(take));
  for (const channel of [take.left, take.right]) {
    for (let at = 0; at < channel.length; at += 1) channel[at] = (channel[at] ?? 0) * share;
  }
  return take;
}

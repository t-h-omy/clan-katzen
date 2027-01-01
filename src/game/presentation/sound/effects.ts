import type { Material, Signal, Tread } from '../../core/sound.ts';
import type { Instrument } from './instruments.ts';
import { bell, choir, flute, harp } from './instruments.ts';
import { hertzOf, pitchOf } from './score.ts';
import type { Tape } from './tape.ts';
import { Band, RATE, sine } from './tape.ts';

/** How one short sound is made. */
export interface Recipe {
  seconds: number;
  /** As loud as this at its loudest. */
  peak: number;
  /** Loudness of the echoes. Sounds right at the cat have none. */
  wet?: number;
  play: (tape: Tape, variant: number) => void;
}

/** Notes such as `D5 F#5`, one after the other, and all of them ring on. */
function strum(tape: Tape, play: Instrument, names: string, { at = 0, gap = 0.12, gain = 1 } = {}) {
  names.split(' ').forEach((name, index) => {
    play(tape, {
      at: at + index * gap,
      seconds: gap * 2,
      hz: hertzOf(pitchOf(name)),
      gain,
      pan: (index % 2 ? 1 : -1) * 0.12,
      seed: index + 1,
    });
  });
}

interface Voice {
  at: number;
  seconds: number;
  hz: number;
  gain: number;
  pan?: number;
}
/** Overtones of a voice. The two bands that open and close like a mouth make it a meow. */
const OVERTONES = Array.from({ length: 12 }, (_, index) => index + 1);
function mew(tape: Tape, { at, seconds, hz, gain, pan = 0 }: Voice): void {
  const [throat, mouth] = [new Band(), new Band()];
  let turns = 0;
  const shape = { at, attack: seconds * 0.22, hold: seconds * 0.38, release: seconds * 0.9 };
  tape.add({ ...shape, gain, pan }, (stretch, share) => {
    // Up to the open mouth and down again, a little lower than it has begun.
    const open = share < 0.3 ? share / 0.3 : 1 - ((share - 0.3) / 0.7) ** 2;
    const pitch = hz * (0.72 + 0.34 * open);
    throat.tune(420 + 620 * open, 3.2);
    mouth.tune(1_150 + 900 * open, 5);
    for (let index = 0; index < stretch.length; index += 1) {
      turns += pitch / RATE;
      if (turns >= 1) turns -= 1;
      let sum = 0;
      for (const overtone of OVERTONES) {
        if (pitch * overtone < 7_000) sum += sine(turns * overtone) / overtone;
      }
      stretch[index] = sum;
    }
    const [low, high] = [stretch.slice(), stretch.slice()];
    throat.run(low);
    mouth.run(high);
    for (let index = 0; index < stretch.length; index += 1) {
      const clear = (low[index] ?? 0) * 1.2 + (high[index] ?? 0) * 1.5;
      stretch[index] = clear + (stretch[index] ?? 0) * 0.08;
    }
  });
}

/** Breath in and out, each a row of soft beats of the throat. */
function purr(tape: Tape): void {
  [0, 0.56].forEach((at, breath) => {
    const beats = breath === 0 ? 13 : 15;
    for (let beat = 0; beat < beats; beat += 1) {
      const swell = sine((beat + 0.5) / beats / 2);
      tape.hiss({
        at: at + beat * (breath === 0 ? 0.038 : 0.043),
        attack: 0.006,
        release: 0.05,
        hz: breath === 0 ? 210 : 165,
        focus: 1.2,
        isDark: true,
        gain: 0.4 + swell * 0.6,
        seed: 40 + beat + breath * 20,
      });
    }
  });
}

/** Songs of three birds. Each call is a pitch, where it glides to, its length and its break. */
const SONGS: readonly (readonly (readonly [number, number, number, number])[])[] = [
  // Two tones that take turns, like a tit.
  [0, 1, 2].flatMap(() => [
    [4_300, 4_250, 0.09, 0.03],
    [3_350, 3_300, 0.13, 0.05],
  ]),
  // A warbler that runs down and turns up at the end.
  [
    [4_900, 4_300, 0.05, 0.03],
    [4_700, 4_100, 0.05, 0.03],
    [4_500, 3_900, 0.05, 0.03],
    [4_200, 3_600, 0.06, 0.03],
    [3_900, 3_200, 0.07, 0.03],
    [3_300, 4_600, 0.12, 0],
  ],
  // A blackbird that thinks before it goes on.
  [
    [2_050, 2_300, 0.16, 0.04],
    [2_600, 2_350, 0.2, 0.09],
    [1_900, 2_150, 0.12, 0.03],
    [2_450, 2_000, 0.26, 0],
  ],
];
const OWLS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0, 0.42],
    [0.95, 0.12],
    [1.16, 0.12],
    [1.38, 0.62],
  ],
  [
    [0, 0.3],
    [0.55, 0.56],
  ],
];

export const RECIPES: Readonly<Record<Signal, Recipe>> = {
  press: {
    seconds: 0.09,
    peak: 0.11,
    play: (tape) => {
      tape.tone({ at: 0, attack: 0.002, release: 0.05, hz: 820, gain: 1 });
      tape.tone({ at: 0, attack: 0.001, release: 0.025, hz: 1_660, gain: 0.4 });
      tape.hiss({ at: 0, attack: 0.001, release: 0.014, hz: 3_000, gain: 0.5, seed: 1 });
    },
  },
  open: {
    seconds: 0.26,
    peak: 0.1,
    play: (tape) => {
      tape.hiss({ at: 0, attack: 0.05, release: 0.14, hz: 1_900, to: 3_400, gain: 1, seed: 2 });
      tape.hiss({ at: 0.07, attack: 0.02, release: 0.1, hz: 3_200, gain: 0.5, seed: 3 });
      tape.tone({ at: 0.02, attack: 0.02, release: 0.16, hz: 587.33, gain: 0.22 });
    },
  },
  refused: {
    seconds: 0.3,
    peak: 0.15,
    play: (tape) => {
      for (const at of [0, 0.11]) {
        tape.tone({ at, attack: 0.003, release: 0.1, hz: 250, to: 190, gain: 1 });
        tape.hiss({ at, attack: 0.002, release: 0.03, hz: 700, gain: 0.6, seed: 4 });
      }
    },
  },
  leap: {
    seconds: 0.34,
    peak: 0.13,
    play: (tape, variant) => {
      const hz = 480 + variant * 70;
      const shape = { at: 0, attack: 0.09, release: 0.22, gain: 1, focus: 1.1 };
      tape.hiss({ ...shape, hz, to: hz * 3.1, seed: 5 + variant });
    },
  },
  caught: {
    seconds: 1.3,
    peak: 0.36,
    wet: 0.12,
    play: (tape) => {
      tape.tone({ at: 0, attack: 0.003, release: 0.2, hz: 165, to: 78, gain: 0.9 });
      tape.hiss({ at: 0, attack: 0.002, release: 0.07, hz: 900, gain: 0.7, seed: 8 });
      tape.hiss({ at: 0.02, attack: 0.02, release: 0.16, hz: 3_000, gain: 0.25, seed: 9 });
      strum(tape, bell, 'D5 A5', { at: 0.07, gap: 0.1, gain: 0.55 });
    },
  },
  missed: {
    seconds: 0.4,
    peak: 0.28,
    play: (tape, variant) => {
      const hz = 112 - variant * 12;
      tape.tone({ at: 0, attack: 0.004, release: 0.24, hz, to: hz * 0.55, gain: 1 });
      const dust = { at: 0, attack: 0.008, release: 0.26, isDark: true };
      tape.hiss({ ...dust, hz: 480, to: 300, gain: 0.9, seed: 10 });
    },
  },
  smell: {
    seconds: 0.75,
    peak: 0.11,
    wet: 0.2,
    play: (tape) => {
      const shape = { at: 0, attack: 0.16, release: 0.5 };
      tape.hiss({ ...shape, hz: 820, to: 1_500, focus: 7, gain: 1, seed: 11 });
      tape.hiss({ ...shape, hz: 1_900, to: 2_600, focus: 2, gain: 0.3, seed: 12 });
      tape.tone({ ...shape, hz: 659.26, gain: 0.16, vibrato: 0.004 });
    },
  },
  smellOff: {
    seconds: 0.4,
    peak: 0.07,
    play: (tape) => {
      const shape = { at: 0, attack: 0.05, release: 0.3, focus: 5 };
      tape.hiss({ ...shape, hz: 1_300, to: 640, gain: 1, seed: 13 });
    },
  },
  noticed: {
    seconds: 0.5,
    peak: 0.15,
    play: (tape) => {
      tape.tone({ at: 0, attack: 0.004, release: 0.34, hz: 987.77, gain: 1 });
      tape.tone({ at: 0, attack: 0.004, release: 0.16, hz: 1_975.5, gain: 0.35 });
    },
  },
  startled: {
    seconds: 0.55,
    peak: 0.22,
    play: (tape) => {
      for (const at of [0, 0.1]) {
        tape.tone({ at, attack: 0.003, release: 0.3, hz: 1_318.5, gain: 1 });
        tape.tone({ at, attack: 0.003, release: 0.14, hz: 2_637, gain: 0.4 });
      }
    },
  },
  rustle: {
    seconds: 0.42,
    peak: 0.17,
    play: (tape, variant) => {
      [0, 0.06, 0.13, 0.21].forEach((at, index) => {
        const hz = [2_900, 4_000, 3_300, 2_500][(index + variant) % 4] ?? 3_000;
        const gain = [0.7, 1, 0.8, 0.5][index] ?? 1;
        tape.hiss({ at, attack: 0.014, release: 0.11, hz, focus: 1, gain, seed: 14 + index });
      });
      tape.tone({ at: 0.02, attack: 0.006, release: 0.1, hz: 130, to: 90, gain: 0.35 });
    },
  },
  purr: { seconds: 1.3, peak: 0.13, play: purr },
  quest: {
    seconds: 1.5,
    peak: 0.26,
    wet: 0.2,
    play: (tape) => {
      strum(tape, harp, 'A4 D5 E5', { gap: 0.15 });
      strum(tape, bell, 'A5', { at: 0.45, gain: 0.35 });
    },
  },
  met: {
    seconds: 0.9,
    peak: 0.19,
    wet: 0.12,
    play: (tape) => {
      strum(tape, bell, 'D5 F#5', { gap: 0.1 });
    },
  },
  done: {
    seconds: 3,
    peak: 0.36,
    wet: 0.25,
    play: (tape) => {
      strum(tape, harp, 'A4 D5 E5 F#5 A5', { gap: 0.15 });
      strum(tape, flute, 'F#5', { at: 0.6, gap: 0.5, gain: 0.5 });
      for (const name of ['D4', 'F#4', 'A4']) {
        const hz = hertzOf(pitchOf(name));
        choir(tape, { at: 0.35, seconds: 1, hz, gain: 0.3, pan: 0, seed: 1 });
      }
    },
  },
  award: {
    seconds: 1.9,
    peak: 0.24,
    wet: 0.25,
    play: (tape) => {
      strum(tape, bell, 'D5 F#5 A5 D6 F#6', { gap: 0.085 });
    },
  },
  warning: {
    seconds: 1.1,
    peak: 0.22,
    wet: 0.1,
    play: (tape) => {
      strum(tape, harp, 'F4 D4', { gap: 0.2 });
      strum(tape, bell, 'F5 D5', { gap: 0.2, gain: 0.25 });
    },
  },
  bond: {
    seconds: 1.7,
    peak: 0.22,
    wet: 0.25,
    play: (tape) => {
      for (const [index, name] of ['D5', 'F#5', 'A5'].entries()) {
        const hz = hertzOf(pitchOf(name));
        const note = { at: index * 0.09, seconds: 0.7, hz, pan: (index - 1) * 0.3 };
        flute(tape, { ...note, gain: 0.5, seed: index + 20 });
      }
    },
  },
  drink: {
    seconds: 1.2,
    peak: 0.14,
    play: (tape) => {
      [0, 0.27, 0.53, 0.81].forEach((at, index) => {
        const hz = [430, 480, 410, 460][index] ?? 430;
        tape.tone({ at, attack: 0.004, release: 0.09, hz, to: hz * 1.9, gain: 1 });
        tape.hiss({ at, attack: 0.006, release: 0.07, hz: 1_300, gain: 0.7, seed: 24 + index });
        const drop = { at: at + 0.09, attack: 0.002, release: 0.05, gain: 0.45 };
        tape.tone({ ...drop, hz: hz * 2.1, to: hz * 2.7 });
      });
    },
  },
  eat: {
    seconds: 0.9,
    peak: 0.14,
    play: (tape, variant) => {
      [0, 0.23, 0.5].forEach((at, index) => {
        const seed = 30 + index + variant * 5;
        tape.hiss({ at, attack: 0.008, release: 0.08, hz: 1_500, focus: 1, gain: 1, seed });
        tape.hiss({ at: at + 0.05, attack: 0.01, release: 0.1, hz: 520, gain: 0.9, seed });
      });
    },
  },
  mew: {
    seconds: 0.95,
    peak: 0.2,
    wet: 0.1,
    play: (tape, variant) => {
      const voices = [
        { seconds: 0.4, hz: 640 },
        { seconds: 0.52, hz: 540 },
        { seconds: 0.3, hz: 720 },
      ];
      mew(tape, { at: 0, gain: 1, ...(voices[variant] ?? { seconds: 0.4, hz: 600 }) });
    },
  },
  cheer: {
    seconds: 3.4,
    peak: 0.28,
    wet: 0.3,
    play: (tape) => {
      const calls = [
        [0, 560, 0.42, -0.6, 0.8],
        [0.22, 700, 0.36, 0.5, 0.7],
        [0.5, 480, 0.55, 0.1, 1],
        [0.78, 820, 0.3, -0.3, 0.6],
        [1.02, 610, 0.44, 0.7, 0.85],
        [1.3, 520, 0.5, -0.7, 0.9],
        [1.62, 740, 0.36, 0.2, 0.7],
        [1.85, 580, 0.6, -0.1, 1],
      ] as const;
      for (const [at, hz, seconds, pan, gain] of calls) mew(tape, { at, hz, seconds, pan, gain });
    },
  },
  bird: {
    seconds: 1.5,
    peak: 0.1,
    wet: 0.45,
    play: (tape, variant) => {
      let at = 0.02;
      for (const [hz, to, seconds, rest] of SONGS[variant] ?? []) {
        const shape = { at, attack: seconds * 0.3, hold: seconds * 0.4, release: seconds * 0.5 };
        tape.tone({ ...shape, hz, to, gain: 1 });
        tape.tone({ ...shape, hz: hz * 2, to: to * 2, gain: 0.08 });
        at += seconds + rest;
      }
    },
  },
  owl: {
    seconds: 3,
    peak: 0.13,
    wet: 0.5,
    play: (tape, variant) => {
      for (const [at, seconds] of OWLS[variant] ?? []) {
        const hold = seconds * 0.6;
        const shape = { at, attack: 0.07, hold, release: 0.2, vibrato: 0.012 };
        tape.tone({ ...shape, hz: 392, to: 366, gain: 1 });
        tape.tone({ ...shape, hz: 784, to: 732, gain: 0.12 });
        tape.hiss({ at, attack: 0.07, hold, release: 0.16, hz: 400, gain: 0.25, seed: 50 });
      }
    },
  },
  morning: {
    seconds: 2.6,
    peak: 0.25,
    wet: 0.25,
    play: (tape) => {
      strum(tape, harp, 'D4 A4 D5 F#5 A5', { gap: 0.19 });
      strum(tape, flute, 'A5', { at: 0.85, gap: 0.45, gain: 0.35 });
    },
  },
  evening: {
    seconds: 2.6,
    peak: 0.22,
    wet: 0.3,
    play: (tape) => {
      strum(tape, harp, 'A5 E5 C5 A4', { gap: 0.24 });
    },
  },
  lost: {
    seconds: 3.4,
    peak: 0.26,
    wet: 0.3,
    play: (tape) => {
      strum(tape, harp, 'D4 C4 A3', { gap: 0.42 });
      for (const name of ['A3', 'C4', 'E4']) {
        const hz = hertzOf(pitchOf(name));
        choir(tape, { at: 0.4, seconds: 1.3, hz, gain: 0.35, pan: 0, seed: 1 });
      }
    },
  },
};

interface Change {
  attack: number;
  release: number;
  hz: number;
  seed: number;
}
const TREAD: Readonly<Record<Tread, Omit<Change, 'seed'> & { peak: number }>> = {
  walk: { peak: 0.1, attack: 1, release: 1, hz: 1 },
  sprint: { peak: 0.17, attack: 0.8, release: 1.1, hz: 1.12 },
  crouch: { peak: 0.04, attack: 3.5, release: 1.4, hz: 0.72 },
};
const SURFACES: Readonly<Record<Material, (tape: Tape, change: Change) => void>> = {
  soil: (tape, { attack, release, hz, seed }) => {
    const thud = { at: 0, attack: 0.003 * attack, release: 0.075 * release };
    tape.tone({ ...thud, hz: 128 * hz, to: 82 * hz, gain: 0.9 });
    tape.hiss({ ...thud, hz: 520 * hz, isDark: true, gain: 1.3, seed });
  },
  grass: (tape, { attack, release, hz, seed }) => {
    const blades = { at: 0, attack: 0.012 * attack, release: 0.1 * release };
    tape.hiss({ ...blades, hz: 2_700 * hz, focus: 0.9, gain: 1, seed });
    tape.hiss({ ...blades, at: 0.02, hz: 4_200 * hz, focus: 1, gain: 0.4, seed: seed + 1 });
    tape.tone({ ...blades, hz: 118 * hz, to: 84 * hz, gain: 0.4 });
  },
  stone: (tape, { attack, release, hz, seed }) => {
    const tick = { at: 0, attack: 0.001 * attack };
    tape.hiss({ ...tick, release: 0.03 * release, hz: 2_300 * hz, gain: 1, seed });
    tape.tone({ ...tick, release: 0.03 * release, hz: 1_150 * hz, gain: 0.3 });
    tape.tone({ ...tick, release: 0.06 * release, hz: 190 * hz, to: 140 * hz, gain: 0.6 });
  },
  water: (tape, { attack, release, hz, seed }) => {
    const splash = { at: 0, attack: 0.01 * attack, release: 0.17 * release };
    tape.hiss({ ...splash, hz: 1_500 * hz, to: 700 * hz, gain: 1, seed });
    const drop = { at: 0.03, attack: 0.003, release: 0.09 * release };
    tape.tone({ ...drop, hz: 380 * hz, to: 760 * hz, gain: 0.5 });
  },
};
/** A paw on this ground. Who sneaks sets it down slowly. */
export function stepRecipe(material: Material, gait: Tread): Recipe {
  const { peak, attack, release, hz } = TREAD[gait];
  return {
    seconds: 0.3,
    peak,
    play: (tape, variant) => {
      const change = hz * (1 + (variant - 1) * 0.07);
      SURFACES[material](tape, { attack, release, hz: change, seed: 60 + variant * 7 });
    },
  };
}

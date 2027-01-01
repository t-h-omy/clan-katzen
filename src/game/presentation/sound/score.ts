import type { Music } from '../../core/sound.ts';
import type { Instrument } from './instruments.ts';
import { bass, bell, choir, drum, flute, harp, rattle } from './instruments.ts';

/** One instrument through the whole piece. */
export interface Part {
  play: Instrument;
  /** Notes in order with their length in beats. A dash rests, a stroke ends each bar. */
  notes: string;
  gain: number;
  pan?: number;
}
export interface Piece {
  /** Beats per minute. */
  tempo: number;
  /** Beats in every bar. */
  beats: number;
  parts: readonly Part[];
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Number of a pitch. 69 is the A with 440 Hz. */
export function pitchOf(name: string): number {
  const [, tone = '', octave = ''] = /^([A-G]#?)(\d)$/.exec(name) ?? [];
  const index = NAMES.indexOf(tone);
  if (index < 0) throw new Error(`no pitch ${name}`);
  return index + 12 * (Number(octave) + 1);
}
/** Each half tone is this much higher, written out because machines round powers differently. */
const HALF_TONES = [
  1, 1.0594630943592953, 1.122462048309373, 1.189207115002721, 1.2599210498948732,
  1.3348398541700344, 1.4142135623730951, 1.4983070768766815, 1.5874010519681994, 1.681792830507429,
  1.7817974362806785, 1.8877486253633868,
];
export function hertzOf(pitch: number): number {
  const steps = pitch - 69;
  const octave = Math.floor(steps / 12);
  let hz = 440 * (HALF_TONES[steps - octave * 12] ?? 1);
  for (let left = Math.abs(octave); left > 0; left -= 1) hz *= octave > 0 ? 2 : 0.5;
  return hz;
}

/** Lowest pitch of each register. Every tone of a chord moves into the twelve above it. */
const REGISTER = { bass: pitchOf('D2'), harp: pitchOf('A2'), choir: pitchOf('A3') };
const nameOf = (pitch: number) => `${NAMES[pitch % 12] ?? ''}${String(Math.floor(pitch / 12) - 1)}`;
const into = (tone: number, lowest: number) => lowest + ((((tone - lowest) % 12) + 12) % 12);
/** Root, third and fifth of a chord such as `D` or `Bm`, as distances from C. */
function tonesOf(chord: string): readonly [number, number, number] {
  const isMinor = chord.endsWith('m');
  const root = NAMES.indexOf(isMinor ? chord.slice(0, -1) : chord);
  if (root < 0) throw new Error(`no chord ${chord}`);
  return [root, root + (isMinor ? 3 : 4), root + 7];
}
const perBar = (chords: string, bar: (chord: string) => string) =>
  chords.split(' ').map(bar).join(' | ');
/**
 * One chord for each bar, played one tone after the other. The pattern counts from the
 * root: 0 is the root, 1 the third, 2 the fifth, 3 the root above and so on.
 */
const broken = (chords: string, pattern: string) =>
  perBar(chords, (chord) => {
    const tones = tonesOf(chord);
    const root = into(tones[0], REGISTER.harp);
    return pattern.replace(/(\d)(?=:)/g, (_, count: string) => {
      const step = Number(count);
      return nameOf(root + (tones[step % 3] ?? 0) - tones[0] + 12 * Math.floor(step / 3));
    });
  });
/** One voice of the choir. Each of them takes the nearest tone of the next chord. */
const voice = (chords: string, tone: 0 | 1 | 2, beats: number) =>
  perBar(
    chords,
    (chord) => `${nameOf(into(tonesOf(chord)[tone], REGISTER.choir))}:${String(beats)}`,
  );
const voices = (chords: string, beats: number, gain: number): Part[] =>
  ([0, 1, 2] as const).map((tone) => ({
    play: choir,
    notes: voice(chords, tone, beats),
    gain,
    pan: (tone - 1) * 0.3,
  }));
/** Root of each chord, followed by its fifth. */
const ground = (chords: string, [first, second]: readonly [number, number]) =>
  perBar(chords, (chord) => {
    const [root, , fifth] = tonesOf(chord);
    const low = (tone: number) => nameOf(into(tone, REGISTER.bass));
    return `${low(root)}:${String(first)} ${low(fifth)}:${String(second)}`;
  });
const repeat = (bar: string, times: number) => Array<string>(times).fill(bar).join(' | ');
/** Lets a part rest before and after these bars, which count from 1. */
const only = (part: Part, [from, to]: readonly [number, number]): Part => ({
  ...part,
  notes: part.notes
    .split('|')
    .map((bar, index) => {
      if (index + 1 >= from && index + 1 <= to) return bar;
      const beats = bar.split(':').reduce((sum, rest) => sum + (Number.parseFloat(rest) || 0), 0);
      return ` -:${String(beats)} `;
    })
    .join('|'),
});

const CAMP = 'D G D A Bm G Em A D F#m G D Em Bm G A G A D D';
const FOREST = 'Em Em A A Em G D Em G D A Em Bm A Em Em';
const NIGHT = 'Am F C G Am F Dm Em F C Dm Am';
const CEREMONY = 'D A Bm G D G Em A D A Bm F#m G D A D';

/**
 * Four pieces that share one tune: a fourth up, two steps on and home again. The naming
 * plays it in full, the others only remember it.
 */
export const PIECES: Readonly<Record<Music, Piece>> = {
  camp: {
    tempo: 150,
    beats: 6,
    parts: [
      { play: harp, notes: broken(CAMP, '0:1 2:1 3:1 4:1 3:1 2:1'), gain: 0.15, pan: -0.3 },
      { play: bass, notes: ground(CAMP, [3, 3]), gain: 0.18 },
      ...voices(CAMP, 6, 0.045).map((part) => only(part, [9, 18])),
      {
        play: flute,
        notes:
          'A4:2 D5:1 F#5:3 | E5:2 D5:1 B4:3 | A4:2 B4:1 D5:2 E5:1 | E5:4 -:2 | ' +
          'F#5:2 E5:1 D5:3 | B4:2 D5:1 E5:2 D5:1 | B4:3 G4:2 A4:1 | A4:5 -:1 | ' +
          '-:6 | -:6 | -:6 | -:6 | ' +
          'G5:2 F#5:1 E5:3 | D5:2 C#5:1 B4:3 | B4:2 D5:1 E5:2 D5:1 | C#5:3 E5:3 | ' +
          'D5:3 B4:3 | A4:3 C#5:3 | D5:5 -:1 | -:6',
        gain: 0.16,
        pan: 0.2,
      },
      {
        play: bell,
        notes:
          '-:6 | -:6 | -:6 | -:3 A5:1 B5:1 C#6:1 | -:6 | -:6 | -:6 | -:3 C#5:1 D5:1 E5:1 | ' +
          'F#5:2 G5:1 A5:3 | A5:2 F#5:1 C#5:3 | B4:2 D5:1 G5:3 | F#5:4 A5:2 | ' +
          '-:6 | -:6 | -:6 | -:6 | -:6 | -:6 | -:3 A5:1 F#5:1 D5:1 | A4:6',
        gain: 0.14,
        pan: 0.35,
      },
      only(
        { play: rattle, notes: repeat('-:1 A8:1 A8:1 -:1 A8:1 A8:1', 20), gain: 0.02, pan: 0.45 },
        [5, 18],
      ),
      only({ play: drum, notes: repeat('D2:3 -:3', 20), gain: 0.09, pan: -0.1 }, [5, 18]),
    ],
  },
  forest: {
    tempo: 72,
    beats: 4,
    parts: [
      { play: harp, notes: broken(FOREST, '0:1 2:.5 3:1 4:1.5'), gain: 0.14, pan: 0.35 },
      only({ play: bass, notes: ground(FOREST, [3, 1]), gain: 0.14 }, [3, 14]),
      ...voices(FOREST, 4, 0.05).map((part) => only(part, [5, 12])),
      {
        play: flute,
        notes:
          'B4:2 E5:1 F#5:1 | G5:3 -:1 | F#5:1 E5:1 C#5:2 | -:4 | ' +
          'E5:1.5 D5:.5 B4:2 | D5:2 B4:1 A4:1 | A4:3 -:1 | -:4 | ' +
          '-:4 | -:4 | E5:2 C#5:2 | B4:3 -:1 | ' +
          'D5:1.5 C#5:.5 B4:2 | C#5:1 B4:1 A4:2 | G4:2 A4:1 B4:1 | -:4',
        gain: 0.15,
        pan: -0.15,
      },
      {
        play: bell,
        notes:
          '-:4 | -:4 | -:2 C#6:1 E6:1 | C#6:1 A5:3 | ' +
          '-:4 | -:4 | -:2 A5:1 D6:1 | E6:1 B5:3 | ' +
          'B4:1 D5:1 G5:2 | F#5:2 E5:1 D5:1 | -:4 | -:2 E6:1 B5:1 | ' +
          '-:4 | -:4 | -:2 E6:2 | B5:1 G5:1 E5:2',
        gain: 0.09,
        pan: 0.4,
      },
    ],
  },
  night: {
    tempo: 56,
    beats: 4,
    parts: [
      ...voices(NIGHT, 4, 0.07),
      { play: bass, notes: ground(NIGHT, [3, 1]), gain: 0.13 },
      { play: harp, notes: broken(NIGHT, '0:2 2:1 4:1'), gain: 0.1, pan: -0.35 },
      {
        play: bell,
        notes:
          'E5:1 A5:3 | -:1 C6:3 | G5:2 E5:2 | -:4 | -:4 | -:2 C6:1 A5:1 | ' +
          'A5:2 F5:2 | G5:4 | -:1 A5:1 C6:2 | -:4 | F5:2 D5:2 | E5:4',
        gain: 0.09,
        pan: 0.3,
      },
      {
        play: flute,
        notes:
          '-:4 | -:4 | -:4 | -:4 | E4:1 A4:2 B4:1 | C5:3 -:1 | -:4 | -:4 | ' +
          'A4:1 C5:2 A4:1 | G4:3 -:1 | -:4 | -:4',
        gain: 0.1,
        pan: -0.1,
      },
    ],
  },
  ceremony: {
    tempo: 84,
    beats: 4,
    parts: [
      ...voices(CEREMONY, 4, 0.075),
      { play: bass, notes: ground(CEREMONY, [2, 2]), gain: 0.16 },
      only(
        {
          play: harp,
          notes: broken(CEREMONY, '0:.5 2:.5 3:.5 4:.5 5:.5 4:.5 3:.5 2:.5'),
          gain: 0.11,
          pan: -0.35,
        },
        [5, 16],
      ),
      {
        play: flute,
        notes:
          '-:4 | -:4 | -:4 | -:4 | A4:1 D5:2 F#5:1 | G5:3 F#5:1 | E5:2 G5:2 | A5:3 -:1 | ' +
          'A5:2 F#5:1 D5:1 | E5:3 C#5:1 | D5:2 F#5:2 | F#5:2 C#5:2 | ' +
          'B4:1 D5:1 G5:2 | F#5:2 D5:2 | E5:2 C#5:2 | D5:4',
        gain: 0.16,
        pan: 0.1,
      },
      {
        play: bell,
        notes:
          'A4:1 D5:2 E5:1 | E5:2 C#5:1 E5:1 | F#5:3 E5:1 | D5:4 | ' +
          '-:4 | -:2 B5:1 D6:1 | -:4 | -:1 C#6:1 E6:2 | ' +
          'F#6:2 D6:2 | C#6:3 E6:1 | D6:2 B5:2 | C#6:2 A5:2 | ' +
          'D6:2 B5:2 | A5:2 F#5:2 | A5:2 E6:2 | D6:4',
        gain: 0.1,
        pan: 0.4,
      },
      only({ play: drum, notes: repeat('D2:2 -:1.5 D2:.5', 16), gain: 0.12, pan: -0.1 }, [9, 16]),
    ],
  },
};

/** A note as it is written. `beat` counts from the start of the piece. */
export interface Written {
  /** Undefined for a rest. */
  pitch: number | undefined;
  beat: number;
  beats: number;
}
/** Reads the notes bar by bar. A bar that is too short or too long is a mistake. */
export function read(notes: string, beats: number): Written[] {
  return notes.split('|').flatMap((bar, index) => {
    let beat = index * beats;
    const written = bar
      .trim()
      .split(/\s+/)
      .map((token): Written => {
        const [name = '', length = ''] = token.split(':');
        const note = {
          pitch: name === '-' ? undefined : pitchOf(name),
          beat,
          beats: Number(length),
        };
        beat += note.beats;
        return note;
      });
    if (Math.abs(beat - (index + 1) * beats) > 1e-9) throw new Error(`bar ${String(index + 1)}`);
    return written;
  });
}
export const barsOf = ({ parts }: Piece): number =>
  Math.max(...parts.map(({ notes }) => notes.split('|').length));
export const secondsOf = (piece: Piece): number => (barsOf(piece) * piece.beats * 60) / piece.tempo;

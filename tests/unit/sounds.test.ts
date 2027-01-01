import { describe, expect, it } from 'vitest';
import type { Cue, Material } from '../../src/game/core/sound.ts';
import { AMBIENCES, MUSIC, TREADS } from '../../src/game/core/sound.ts';
import type { SoundKey } from '../../src/game/presentation/sound/keys.ts';
import { CUE_KEYS, SOUND_KEYS } from '../../src/game/presentation/sound/keys.ts';
import { render } from '../../src/game/presentation/sound/library.ts';
import {
  barsOf,
  PIECES,
  pitchOf,
  read,
  secondsOf,
} from '../../src/game/presentation/sound/score.ts';
import type { Take } from '../../src/game/presentation/sound/tape.ts';
import { channelsOf, peakOf, RATE, Tape } from '../../src/game/presentation/sound/tape.ts';

const SCALES = {
  camp: 'D E F# G A B C#',
  forest: 'E F# G A B C# D',
  night: 'A B C D E F G',
  ceremony: 'D E F# G A B C#',
} as const;

describe('the score', () => {
  it.each(MUSIC)('of %s is complete in every bar and every part', (name) => {
    const piece = PIECES[name];
    for (const { notes } of piece.parts) {
      // Reading it throws where a bar is too long or too short.
      const sum = read(notes, piece.beats).reduce((beats, note) => beats + note.beats, 0);
      expect(sum).toBe(barsOf(piece) * piece.beats);
    }
    expect(secondsOf(piece)).toBeGreaterThan(40);
    expect(secondsOf(piece)).toBeLessThan(60);
  });

  it.each(MUSIC)('of %s stays in its key', (name) => {
    const key = new Set(SCALES[name].split(' ').map((tone) => pitchOf(`${tone}4`) % 12));
    for (const { play, notes } of PIECES[name].parts) {
      const tones = read(notes, PIECES[name].beats).flatMap(({ pitch }) => pitch ?? []);
      const strange = tones.filter((tone) => !key.has(tone % 12));
      // A rattle has no tone.
      expect(play.name === 'rattle' ? [] : strange).toEqual([]);
    }
  });

  it('complains about a bar with the wrong length', () => {
    expect(() => read('A4:2 D5:1 | A4:4', 3)).toThrow();
    expect(read('A4:2 -:1', 3)).toEqual([
      { pitch: pitchOf('A4'), beat: 0, beats: 2 },
      { pitch: undefined, beat: 2, beats: 1 },
    ]);
  });
});

const ears = ({ left, right }: Take) => [left, right];
/**
 * The ways where the end meets the beginning, and the greatest one between two neighbors
 * close to it. Anything greater than those would be heard as a click in every round.
 */
function seamOf(samples: Float32Array): { seam: number; around: number } {
  const step = (at: number) => Math.abs((samples.at(at) ?? 0) - (samples.at(at - 1) ?? 0));
  const near = Array.from({ length: Math.round(RATE / 50) }, (_, at) => at + 3);
  return {
    seam: Math.max(...[-2, -1, 0, 1, 2].map(step)),
    around: Math.max(...near.flatMap((at) => [step(at), step(-at)])),
  };
}
/** How much of this tone there is in so many seconds from here on. */
function toneIn(samples: Float32Array, hertz: number, fromS: number, seconds: number): number {
  const [from, count] = [Math.round(fromS * RATE), Math.round(seconds * RATE)];
  let [along, across] = [0, 0];
  for (let at = 0; at < count; at += 1) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * at) / count);
    const turn = (2 * Math.PI * hertz * at) / RATE;
    const value = (samples[from + at] ?? 0) * window;
    along += value * Math.cos(turn);
    across += value * Math.sin(turn);
  }
  return Math.hypot(along, across);
}
/** How often it swings in a second. That is the pitch of a tone and the brightness of a noise. */
function swingsOf(samples: Float32Array): number {
  let count = 0;
  for (let at = 1; at < samples.length; at += 1) {
    if ((samples[at] ?? 0) > 0 !== (samples[at - 1] ?? 0) > 0) count += 1;
  }
  return (count / 2 / samples.length) * RATE;
}
const average = (samples: Float32Array) =>
  samples.reduce((sum, value) => sum + value, 0) / samples.length;
const loudness = (samples: Float32Array) =>
  Math.sqrt(samples.reduce((sum, value) => sum + value ** 2, 0) / samples.length);

describe('what goes on without an end', () => {
  it('lets a tone at its end ring on at its beginning', () => {
    const [round, straight] = [new Tape(1, { isLoop: true }), new Tape(2)];
    const late = { at: 0.8, attack: 0.02, release: 0.6, gain: 0.5, pan: 0.3 };
    for (const tape of [round, straight]) {
      tape.tone({ ...late, hz: 440 });
      tape.hiss({ ...late, hz: 900, seed: 3 });
    }
    for (const side of ['left', 'right'] as const) {
      const whole = straight[side];
      expect(Math.max(...whole.slice(RATE, 1.1 * RATE))).toBeGreaterThan(0.05);
      const wrapped = round[side].map(
        (value, at) => value - (whole[at] ?? 0) - (whole[at + RATE] ?? 0),
      );
      expect(Math.max(...wrapped.map(Math.abs))).toBeLessThan(1e-6);
    }
  });

  const loops: SoundKey[] = [
    ...MUSIC.map((name): SoundKey => `music/${name}`),
    ...AMBIENCES.map((name): SoundKey => `ambience/${name}`),
  ];
  it.each(loops)('%s has no seam', (key) => {
    const take = render(key);
    expect(peakOf(take)).toBeLessThanOrEqual(0.5001);
    for (const samples of ears(take)) {
      const { seam, around } = seamOf(samples);
      expect(seam).toBeLessThanOrEqual(around);
      expect(Math.abs(average(samples))).toBeLessThan(0.001);
      // Neither a hole nor a bump where it begins again. Music breathes there, and crickets do.
      const length = Math.round(RATE / 4);
      const [end, start] = [samples.slice(-length), samples.slice(0, length)].map(loudness);
      if (key === 'ambience/wind' || key === 'ambience/water') {
        expect((end ?? 0) / (start ?? 1)).toBeGreaterThan(0.25);
        expect((end ?? 0) / (start ?? 1)).toBeLessThan(4);
      }
    }
  });
});

describe('a piece', () => {
  it.each(MUSIC)('%s lets every instrument be heard with its own notes', (name) => {
    const { tempo, beats, parts } = PIECES[name];
    const { left, right } = render(`music/${name}`);
    const both = left.map((value, at) => value + (right[at] ?? 0));
    for (const [index, { play, notes }] of parts.entries()) {
      if (play.name === 'rattle' || play.name === 'drum') continue;
      const tones = read(notes, beats).filter(({ pitch }) => pitch !== undefined);
      // Some from everywhere in the piece.
      const some = tones.filter((_, at) => at % Math.ceil(tones.length / 9) === 0);
      const clear = some.map(({ pitch = 0, beat }) => {
        const [own = 0, below = 0, above = 0] = [0, -1, 1].map((by) =>
          toneIn(both, 440 * 2 ** ((pitch + by - 69) / 12), (beat * 60) / tempo + 0.02, 0.4),
        );
        return own / Math.max(below, above);
      });
      // Others play at the same time, so not each single note stands out.
      const middle = clear.sort((a, b) => a - b)[Math.floor(clear.length / 2)];
      expect(middle, `${play.name} ${String(index)}`).toBeGreaterThan(2);
    }
  });

  it('is louder than the wind, the crickets and the water around it', () => {
    for (const name of AMBIENCES) {
      expect(peakOf(render(`ambience/${name}`)), name).toBeLessThan(0.31);
    }
  });
});

describe('short sounds', () => {
  const takes = new Map(CUE_KEYS.map((key) => [key, render(key)]));
  const samplesOf = (cue: Cue) => takes.get(`cue/${cue}/0`)?.left ?? new Float32Array(1);

  it('begin and end in silence, and none of them is too loud or too long', () => {
    for (const [key, take] of takes) {
      const peak = peakOf(take);
      expect.soft(peak, key).toBeGreaterThan(0.03);
      expect.soft(peak, key).toBeLessThanOrEqual(0.37);
      expect.soft(take.left.length / RATE, key).toBeLessThanOrEqual(3.5);
      for (const samples of ears(take)) {
        expect.soft(Math.abs(samples[0] ?? 1), key).toBeLessThan(peak / 4);
        expect.soft(Math.abs(samples.at(-1) ?? 1), key).toBeLessThan(0.003);
        expect.soft(Math.abs(average(samples)), key).toBeLessThan(0.005);
      }
    }
  });

  it('are quieter the more carefully a cat walks', () => {
    for (const material of ['soil', 'grass', 'stone', 'water'] as const) {
      const [sprint, walk, crouch] = (['sprint', 'walk', 'crouch'] as const).map((tread) => {
        const take = takes.get(`cue/${material}.${tread}/0`);
        return take ? peakOf(take) : 0;
      }) as [number, number, number];
      expect(sprint).toBeGreaterThan(walk);
      expect(walk).toBeGreaterThan(2 * crouch);
    }
  });

  it('climb with good news and fall with bad ones and with the evening', () => {
    const wayOf = (cue: Cue) => {
      const samples = samplesOf(cue);
      const part = (from: number) =>
        swingsOf(samples.slice((from * samples.length) / 8, ((from + 1) * samples.length) / 8));
      return part(2) / part(0);
    };
    for (const cue of ['quest', 'met', 'done', 'award', 'caught', 'bond', 'morning'] as const) {
      expect(wayOf(cue), cue).toBeGreaterThan(1.15);
    }
    for (const cue of ['warning', 'evening'] as const) expect(wayOf(cue), cue).toBeLessThan(0.8);
  });

  it('tell the ground, dull on soil and stone, bright in grass and water', () => {
    for (const tread of TREADS) {
      const swings = (material: Material) => swingsOf(samplesOf(`${material}.${tread}`));
      expect(Math.max(swings('soil'), swings('stone')), tread).toBeLessThan(200);
      expect(Math.min(swings('grass'), swings('water')), tread).toBeGreaterThan(1000);
    }
  });

  it('of the forest are softer than everything that tells something', () => {
    const peak = (cue: Cue) => {
      const take = takes.get(`cue/${cue}/0`);
      return take ? peakOf(take) : 0;
    };
    const calls = Math.max(peak('bird'), peak('owl'));
    for (const cue of [
      'caught',
      'quest',
      'met',
      'done',
      'warning',
      'noticed',
      'startled',
    ] as const) {
      expect(peak(cue), cue).toBeGreaterThan(calls * 1.1);
    }
  });

  it('need one channel only if both ears hear the same', () => {
    const [same, wide] = [new Float32Array([0, 1, 2]), new Float32Array([0, 1, 3])];
    expect(channelsOf({ left: same, right: same.slice() })).toEqual([same]);
    expect(channelsOf({ left: same, right: wide })).toEqual([same, wide]);
  });

  it('are different in all their kinds', () => {
    const seen = new Set([...takes.values()].map(({ left }) => left.slice(0, 2400).join()));
    expect(seen.size).toBe(CUE_KEYS.length);
    expect(new Set(SOUND_KEYS).size).toBe(CUE_KEYS.length + 7);
  });
});

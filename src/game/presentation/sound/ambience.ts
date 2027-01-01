import type { Ambience } from '../../core/sound.ts';
import type { Take } from './tape.ts';
import { Band, createNoise, sine, STRETCH, Tape } from './tape.ts';

/** A quantity that rises and falls slowly. It ends where it has begun, as the loop does. */
type Tide = (share: number) => number;
const tide =
  (waves: readonly (readonly [turns: number, part: number, late: number])[]): Tide =>
  (share) =>
    waves.reduce((sum, [turns, part, late]) => sum + part * sine(share * turns + late), 0);

interface Layer {
  seed: number;
  /** Middle of the band and its loudness through the loop. */
  hz: (share: number) => number;
  gain: (share: number) => number;
  focus: number;
  isDark?: boolean;
}
/**
 * Endless noise. The filter runs through it twice, so that it comes to the end as it has
 * begun, and only the second time counts.
 */
function addNoise(channel: Float32Array, { seed, hz, gain, focus, isDark }: Layer): void {
  const noise = createNoise(seed);
  const samples = Float64Array.from({ length: channel.length }, noise);
  const bands = Array.from({ length: isDark ? 2 : 1 }, () => new Band());
  const stretch = new Float64Array(STRETCH);
  for (const isHeard of [false, true]) {
    for (let start = 0; start < samples.length; start += STRETCH) {
      const [share, next] = [start, start + STRETCH].map(
        (at) => (at % samples.length) / samples.length,
      ) as [number, number];
      stretch.set(samples.subarray(start, start + STRETCH));
      for (const band of bands) {
        band.tune(hz(share), focus);
        band.run(stretch);
      }
      if (!isHeard) continue;
      // Runs evenly to the next value, because steps of loudness would buzz.
      let loud = gain(share);
      const slope = (gain(next) - loud) / STRETCH;
      for (let index = 0; index < STRETCH; index += 1) {
        const at = start + index;
        channel[at] = (channel[at] ?? 0) + (stretch[index] ?? 0) * loud;
        loud += slope;
      }
    }
  }
}

/** Air that comes and goes, and the leaves that answer to it. */
function wind(): Take {
  const tape = new Tape(24);
  for (const [index, channel] of [tape.left, tape.right].entries()) {
    const late = index * 0.09;
    const gust = tide([
      [2, 0.24, late],
      [5, 0.16, 0.3 + late],
      [9, 0.1, 0.7 + late],
    ]);
    const force = (share: number) => 0.5 + gust(share);
    addNoise(channel, {
      seed: 101 + index,
      hz: (share) => 230 + 330 * force(share),
      gain: (share) => 0.5 + 1.5 * force(share),
      focus: 0.7,
      isDark: true,
    });
    addNoise(channel, {
      seed: 103 + index,
      hz: (share) => 2_300 + 1_400 * force(share),
      gain: (share) => 0.5 * force(share) ** 2,
      focus: 0.8,
    });
  }
  return tape;
}

/** Three of them in the grass. None keeps the time of another. */
function crickets(): Take {
  const seconds = 12;
  const tape = new Tape(seconds, { isLoop: true });
  for (const [calls, hz, pan, gain] of [
    [17, 4_250, -0.7, 1],
    [22, 4_620, 0.6, 0.7],
    [13, 3_980, 0.1, 0.5],
  ] as const) {
    for (let call = 0; call < calls; call += 1) {
      for (let pulse = 0; pulse < 3; pulse += 1) {
        const at = (call / calls) * seconds + pulse * 0.036;
        const loud = gain * ([0.6, 1, 0.8][pulse] ?? 1);
        tape.tone({ at, attack: 0.006, hold: 0.008, release: 0.03, hz, gain: loud, pan });
      }
    }
  }
  return tape;
}

/** A brook. Every bubble that bursts sings a short tone upwards. */
function water(): Take {
  const seconds = 11;
  const tape = new Tape(seconds, { isLoop: true });
  const roll = createNoise(7);
  for (let bubble = 0; bubble < 330; bubble += 1) {
    const [when, where, size, loud] = [roll(), roll(), roll(), roll()];
    const hz = 760 + 420 * size;
    tape.tone({
      at: ((when + 1) / 2) * seconds,
      attack: 0.006,
      release: 0.06 + 0.03 * size,
      hz,
      to: hz * 1.5,
      gain: 0.35 + 0.25 * loud,
      pan: where * 0.8,
    });
  }
  for (const [index, channel] of [tape.left, tape.right].entries()) {
    const flow = tide([
      [3, 0.12, index * 0.2],
      [7, 0.1, 0.4],
    ]);
    addNoise(channel, {
      seed: 107 + index,
      hz: (share) => 900 + 500 * flow(share),
      gain: (share) => 0.55 + flow(share),
      focus: 0.6,
    });
  }
  return tape;
}

export const AMBIENT: Readonly<Record<Ambience, { peak: number; render: () => Take }>> = {
  wind: { peak: 0.3, render: wind },
  crickets: { peak: 0.1, render: crickets },
  water: { peak: 0.25, render: water },
};

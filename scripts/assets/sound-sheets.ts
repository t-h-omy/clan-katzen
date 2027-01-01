/** Writes every sound and pictures of them: node scripts/assets/sound-sheets.ts [folder] */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Raster } from '../../src/game/presentation/cat/render.ts';
import { SOUND_KEYS } from '../../src/game/presentation/sound/keys.ts';
import { render } from '../../src/game/presentation/sound/library.ts';
import { hertzOf } from '../../src/game/presentation/sound/score.ts';
import type { Take } from '../../src/game/presentation/sound/tape.ts';
import { loudnessOf, peakOf, RATE } from '../../src/game/presentation/sound/tape.ts';
import { encodePng } from './png.ts';

const folder = process.argv[2] ?? 'test-results/sound-sheets';
/** Samples that one column of a picture looks at. */
const WINDOW = 4096;
/** Lowest and highest pitch of a picture, and the height of each half tone in pixels. */
const [LOW, HIGH, TALL] = [36, 122, 4];
const LEVEL = 60;
const decibel = (value: number) => 20 * Math.log10(Math.max(1e-6, value));

/** 16 bits, two channels. */
function encodeWav({ left, right }: Take): Buffer {
  const file = Buffer.alloc(44 + left.length * 4);
  file.write('RIFF', 0, 'latin1');
  file.writeUInt32LE(file.length - 8, 4);
  file.write('WAVEfmt ', 8, 'latin1');
  [
    [16, 4, 16],
    [20, 2, 1],
    [22, 2, 2],
    [24, 4, RATE],
    [28, 4, RATE * 4],
    [32, 2, 4],
    [34, 2, 16],
  ].forEach(([at = 0, size, value = 0]) => {
    if (size === 2) file.writeUInt16LE(value, at);
    else file.writeUInt32LE(value, at);
  });
  file.write('data', 36, 'latin1');
  file.writeUInt32LE(left.length * 4, 40);
  left.forEach((value, at) => {
    file.writeInt16LE(Math.round(value * 32_767), 44 + at * 4);
    file.writeInt16LE(Math.round((right[at] ?? 0) * 32_767), 46 + at * 4);
  });
  return file;
}

const turnOf = (at: number) => (2 * Math.PI * at) / WINDOW;
const COS = Float64Array.from({ length: WINDOW }, (_, at) => Math.cos(turnOf(at)));
const SIN = Float64Array.from({ length: WINDOW }, (_, at) => Math.sin(turnOf(at)));
/** Strength of every pitch in one window, by the fast Fourier transform. */
function spectrum(samples: Float64Array): Float64Array {
  const size = WINDOW;
  const [real, imaginary] = [new Float64Array(size), new Float64Array(size)];
  for (let at = 0, mirror = 0; at < size; at += 1) {
    real[mirror] = samples[at] ?? 0;
    let bit = size >> 1;
    while (mirror & bit) {
      mirror ^= bit;
      bit >>= 1;
    }
    mirror |= bit;
  }
  for (let length = 2; length <= size; length *= 2) {
    for (let start = 0; start < size; start += length) {
      for (let k = 0; k < length / 2; k += 1) {
        const cos = COS[(k * size) / length] ?? 1;
        const sin = -(SIN[(k * size) / length] ?? 0);
        const a = start + k;
        const b = a + length / 2;
        const re = real[b] ?? 0;
        const im = imaginary[b] ?? 0;
        const x = re * cos - im * sin;
        const y = re * sin + im * cos;
        real[b] = (real[a] ?? 0) - x;
        imaginary[b] = (imaginary[a] ?? 0) - y;
        real[a] = (real[a] ?? 0) + x;
        imaginary[a] = (imaginary[a] ?? 0) + y;
      }
    }
  }
  return real.map((value, at) => Math.hypot(value, imaginary[at] ?? 0) / (size / 4));
}

/** Pitches from low to high over the time, and below them how loud it is. */
function picture({ left, right }: Take, width: number): Raster {
  const height = (HIGH - LOW) * TALL + LEVEL;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const paint = (x: number, y: number, color: readonly number[]) => {
    data.set(color, (y * width + x) * 4);
  };
  for (let x = 0; x < width; x += 1) {
    const middle = Math.floor((x / width) * left.length);
    const samples = Float64Array.from({ length: WINDOW }, (_, index) => {
      const at = middle + index - WINDOW / 2;
      const hann = 0.5 - 0.5 * (COS[index] ?? 0);
      return ((left[at] ?? 0) + (right[at] ?? 0)) * hann;
    });
    const strengths = spectrum(samples);
    for (let y = 0; y < (HIGH - LOW) * TALL; y += 1) {
      const hz = hertzOf(0) * 2 ** ((HIGH - y / TALL) / 12);
      const strength = strengths[Math.round((hz / RATE) * WINDOW)] ?? 0;
      const share = Math.min(1, Math.max(0, (decibel(strength) + 90) / 65));
      paint(x, y, [share * 510, share * share * 400, 40 + share ** 4 * 200, 255]);
    }
    const loud = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / WINDOW);
    const level = Math.min(LEVEL, Math.max(0, ((decibel(loud) + 60) / 60) * LEVEL));
    for (let y = 0; y < LEVEL; y += 1) {
      const isIn = LEVEL - y <= level;
      paint(x, height - LEVEL + y, isIn ? [255, 213, 107, 255] : [23, 36, 30, 255]);
    }
  }
  return { width, height, data };
}

mkdirSync(folder, { recursive: true });
const only = process.argv[3];
for (const key of SOUND_KEYS.filter((name) => !only || name.includes(only))) {
  const take = render(key);
  const name = key.replaceAll('/', '-');
  writeFileSync(join(folder, `${name}.wav`), encodeWav(take));
  const isLong = !key.startsWith('cue/');
  writeFileSync(join(folder, `${name}.png`), encodePng(picture(take, isLong ? 1200 : 300)));
  const [peak, loud] = [peakOf(take), loudnessOf(take)].map((value) => decibel(value).toFixed(1));
  const seconds = (take.left.length / RATE).toFixed(2);
  console.log(
    `${name.padEnd(24)} ${seconds} s, peak ${String(peak)} dB, average ${String(loud)} dB`,
  );
}

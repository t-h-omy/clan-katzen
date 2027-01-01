import type { Season } from '../../core/clock.ts';

/** Colors that pictures are multiplied with. White leaves them as they are. */
export interface Light {
  /** Ground and scenery. */
  land: number;
  /** Prey that lies about, and herbs. */
  things: number;
  /** Cats and prey. They stay brighter, because nobody should have to search for them. */
  life: number;
  /** 0 by day, 1 at night. */
  dark: number;
  /** From 0 to 1: how much sun falls through the crowns onto the high rock. */
  beams: number;
}

type Tone = readonly [red: number, green: number, blue: number];
/** What the light is like at some moment of the day. In between it changes evenly. */
interface Key {
  hour: number;
  land: Tone;
  life: Tone;
  dark: number;
}
const DAY = { land: [1, 1, 1], life: [1, 1, 1], dark: 0 } as const;
const NIGHT = { land: [0.39, 0.47, 0.65], life: [0.88, 0.93, 1], dark: 1 } as const;
/** GDD §3.3: dawn from five to seven. Cool before the sun comes, then gold. */
const DAWN: readonly Key[] = [
  { hour: 5, ...NIGHT },
  { hour: 5.4, land: [0.66, 0.66, 0.84], life: [0.92, 0.92, 0.98], dark: 0.6 },
  { hour: 5.75, land: [1, 0.84, 0.74], life: [1, 0.94, 0.88], dark: 0 },
  { hour: 6.25, land: [1, 0.93, 0.82], life: [1, 0.97, 0.92], dark: 0 },
  { hour: 7, ...DAY },
];
/** GDD §3.3: dusk from six to eight. Gold, then red, then blue. */
const DUSK: readonly Key[] = [
  { hour: 18, ...DAY },
  { hour: 18.75, land: [1, 0.88, 0.7], life: [1, 0.95, 0.84], dark: 0 },
  { hour: 19.25, land: [0.96, 0.73, 0.62], life: [1, 0.89, 0.82], dark: 0.2 },
  { hour: 19.65, land: [0.67, 0.6, 0.7], life: [0.94, 0.89, 0.92], dark: 0.6 },
  { hour: 20, ...NIGHT },
];
/** In winter the evening comes so much earlier. */
const WINTER_HOURS = 1.5;
/** What is left of the light beside the beams of the high rock while somebody speaks there. */
const SHADE: Tone = [0.79, 0.8, 0.88];
/** So much of the beams can be seen from afar. */
const CALM_BEAMS = 0.6;

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const mixed = (a: Tone, b: Tone, share: number): Tone => [
  mix(a[0], b[0], share),
  mix(a[1], b[1], share),
  mix(a[2], b[2], share),
];
const packed = (tone: Tone) =>
  tone.reduce((color, part) => color * 256 + Math.round(part * 255), 0);

/** The light at this minute of the day. */
export function lightAt(minute: number, season: Season, { sun = 0, shade = 0 } = {}): Light {
  const hour = minute / 60;
  const early = season === 'leafbare' ? WINTER_HOURS : 0;
  const keys = [...DAWN, ...DUSK.map((key) => ({ ...key, hour: key.hour - early }))];
  const index = keys.findIndex((key) => key.hour > hour);
  const [before, after] = [keys[index - 1], keys[index]];
  const night = { hour: 0, ...NIGHT };
  const [from, to] = before && after ? [before, after] : [night, night];
  const share = from === to ? 0 : (hour - from.hour) / (to.hour - from.hour);
  const [open, life] = [mixed(from.land, to.land, share), mixed(from.life, to.life, share)];
  const land: Tone = [
    open[0] * mix(1, SHADE[0], shade),
    open[1] * mix(1, SHADE[1], shade),
    open[2] * mix(1, SHADE[2], shade),
  ];
  return {
    land: packed(land),
    things: packed(mixed(land, life, 0.5)),
    life: packed(life),
    dark: mix(from.dark, to.dark, share),
    beams: sun * mix(CALM_BEAMS, 1, shade) * (1 - mix(from.dark, to.dark, share)),
  };
}
/** One color seen in the light of another. */
export const litBy = (color: number, light: number): number =>
  [16, 8, 0].reduce(
    (sum, shift) =>
      sum + (Math.round((((color >> shift) & 255) * ((light >> shift) & 255)) / 255) << shift),
    0,
  );

const MINUTES = 24 * 60;
/** Shorter jumps of the clock are no rest. */
const NAP = 5;
/** A night passes in so long, the shade comes and goes in so long. */
const [REST_MS, SHADE_MS] = [1800, 1200];
export interface Hour {
  minuteOfDay: number;
  season: Season;
  nowMs: number;
  /** Without it the light never runs. */
  motion: boolean;
  isResting: boolean;
  /** The clan gathers at the high rock, and somebody speaks there. */
  isFeast: boolean;
  isSpeech: boolean;
}
/** Follows the clock. While the player rests hours pass at once, and the light runs through them. */
export class Daylight {
  #minute: number | undefined;
  #rest: { from: number; minutes: number; startMs: number } | undefined;
  #sun = 0;
  #shade = 0;
  #lastMs: number | undefined;

  at({ minuteOfDay, season, nowMs, motion, isResting, isFeast, isSpeech }: Hour): Light {
    // The first picture already shows what is there.
    const passedMs = this.#lastMs === undefined ? Infinity : Math.max(0, nowMs - this.#lastMs);
    this.#lastMs = nowMs;
    const change = motion ? passedMs / SHADE_MS : 1;
    const toward = (value: number, isOn: boolean) =>
      Math.min(1, Math.max(0, value + (isOn ? change : -change)));
    this.#sun = toward(this.#sun, isFeast);
    this.#shade = toward(this.#shade, isFeast && isSpeech);

    const from = this.#minute ?? minuteOfDay;
    const minutes = (minuteOfDay - from + MINUTES) % MINUTES;
    if (!isResting || !motion) this.#rest = undefined;
    else if (minutes > NAP) this.#rest ??= { from, minutes, startMs: nowMs };
    this.#minute = minuteOfDay;
    if (this.#rest) {
      const left = Math.max(0, 1 - (nowMs - this.#rest.startMs) / REST_MS);
      // Slower toward the end, where the morning comes.
      this.#minute = (this.#rest.from + this.#rest.minutes * (1 - left ** 2)) % MINUTES;
      if (left === 0) this.#rest = undefined;
    }
    return lightAt(this.#minute, season, { sun: this.#sun, shade: this.#shade });
  }
}

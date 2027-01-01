export const STEP_MS = 50;
export const TICKS_PER_DAY = 18_000;
export const TICKS_PER_HOUR = TICKS_PER_DAY / 24;
export const SEASONS = ['newleaf', 'greenleaf', 'leaffall', 'leafbare'] as const;
export type Season = (typeof SEASONS)[number];

const DAYS_PER_SEASON = 10;
const MAX_FRAME_MS = 250;
const MAX_STEPS_PER_FRAME = 5;

export interface Calendar {
  day: number;
  minuteOfDay: number;
  season: Season;
}

/** Tick 0 is day 1 at 06:00, and days change at 06:00. */
export function calendarAt(tick: number): Calendar {
  const day = 1 + Math.floor(tick / TICKS_PER_DAY);
  const minuteOfDay = (360 + Math.floor(((tick % TICKS_PER_DAY) * 2) / 25)) % 1440;
  const season = SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length] ?? 'newleaf';
  return { day, minuteOfDay, season };
}

/** GDD §3.3: dark from eight in the evening until the sun rises at five. */
export const isNight = (minuteOfDay: number): boolean => minuteOfDay >= 1200 || minuteOfDay < 300;

/** First tick that shows the given minute on the given day. */
export function tickAt(day: number, minuteOfDay: number): number {
  const sinceDawn = (minuteOfDay - 360 + 1440) % 1440;
  return (day - 1) * TICKS_PER_DAY + Math.ceil((sinceDawn * 25) / 2);
}

/** Millionths of a tile, ties toward positive infinity. */
export function quantize(value: number): number {
  return Math.floor(value * 1e6 + 0.5) / 1e6;
}

/** Turns render time into whole steps. Excess time slows the game down. */
export class Accumulator {
  private pending = 0;

  /** `runStep` returns false when a pause lease appeared between two steps. */
  advance(elapsedMs: number, runStep: () => boolean): number {
    this.pending += Math.min(MAX_FRAME_MS, Math.max(0, elapsedMs));
    let steps = 0;
    while (this.pending >= STEP_MS && steps < MAX_STEPS_PER_FRAME) {
      this.pending -= STEP_MS;
      steps += 1;
      if (!runStep()) {
        this.reset();
        return steps;
      }
    }
    this.pending %= STEP_MS;
    return steps;
  }

  /** Share of the next step that has already elapsed, for interpolation. */
  get fraction(): number {
    return this.pending / STEP_MS;
  }

  reset(): void {
    this.pending = 0;
  }
}

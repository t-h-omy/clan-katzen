import { calendarAt, tickAt, TICKS_PER_DAY, TICKS_PER_HOUR, type Calendar } from '../core/clock.ts';
import type { Shift, TutorialState } from '../core/state.ts';

export { TICKS_PER_HOUR };
const EMERGENCY = tickAt(1, 9 * 60 + 30);
const TUTORIAL_EVENING = 1200;

/**
 * K07 could save a lesson after 20:00. Hold at the exact saved tick until the
 * lesson ends, never rewind the clock or replay a boundary. A completed tutorial
 * cannot hold the calendar. A game day runs from 06:00 through 05:59.
 */
export function holdOnResume(tick: number, tutorial: Readonly<TutorialState>): boolean {
  const pastEvening = tick % TICKS_PER_DAY >= tickAt(1, TUTORIAL_EVENING);
  return tutorial.stage !== 'done' && (tutorial.clockHeld || pastEvening);
}

/** Ordered rule checks, not guaranteed outcomes. D1 at 06:00 is initialized directly. */
const DAILY = {
  360: [
    'spoilage',
    'deficits',
    'newDay',
    'npcRecovery',
    'weather',
    'needs',
    'offers',
    'supply',
    'meal',
    'notification',
  ],
  420: ['borderService'],
  480: ['departure', 'incursion', 'event'],
  540: ['supply'],
  570: ['emergency'],
  720: ['meal'],
  840: ['weather', 'event'],
  900: ['departure'],
  960: ['supply', 'healer'],
  1020: ['borderService', 'incident', 'event'],
  1080: ['meal'],
  [TUTORIAL_EVENING]: ['tutorialHold'],
} as const;
/** From `departure` to `supply` the hunters of a shift are away. */
export const HUNTS: Readonly<Record<Shift, readonly [from: number, until: number]>> = {
  morning: [480, 540],
  afternoon: [900, 960],
};
const GATHERING = {
  1320: ['gatheringOpen'],
  1380: ['gatheringAnnouncement'],
  60: ['gatheringClose'],
} as const;

export type CalendarTask =
  (typeof DAILY)[keyof typeof DAILY][number] | (typeof GATHERING)[keyof typeof GATHERING][number];
const daily: Partial<Record<number, readonly CalendarTask[]>> = DAILY;
const gathering: Partial<Record<number, readonly CalendarTask[]>> = GATHERING;

export interface CalendarBoundary extends Calendar {
  tick: number;
  tasks: readonly CalendarTask[];
}

/** Hourly boundaries, plus the conditional 09:30 emergency hunt check. */
export function boundaryAt(tick: number): CalendarBoundary | undefined {
  if (tick <= 0 || (tick % TICKS_PER_HOUR !== 0 && tick % TICKS_PER_DAY !== EMERGENCY)) {
    return undefined;
  }
  const date = calendarAt(tick);
  const meeting = date.day % 10 === 0 ? gathering[date.minuteOfDay] : undefined;
  return { tick, ...date, tasks: meeting ?? daily[date.minuteOfDay] ?? [] };
}

/**
 * Split (fromTick, toTick] for sleep and headless simulation. Integrate the elapsed
 * interval at the old rates, then apply its endpoint checks before clamping needs.
 * A final partial hour can end without a calendar boundary.
 */
export function* calendarIntervals(fromTick: number, toTick: number) {
  if (
    !Number.isSafeInteger(fromTick) ||
    !Number.isSafeInteger(toTick) ||
    fromTick < 0 ||
    toTick < fromTick
  ) {
    throw new RangeError('Expected ordered nonnegative calendar ticks');
  }
  let start = fromTick;
  while (start < toTick) {
    const hour = start - (start % TICKS_PER_HOUR) + TICKS_PER_HOUR;
    const emergency = start - (start % TICKS_PER_DAY) + EMERGENCY;
    const end = Math.min(toTick, hour, emergency > start ? emergency : hour);
    yield { start, end, boundary: boundaryAt(end) };
    start = end;
  }
}

/** Lighting alone changes with winter. Appointments keep their regular times. */
export function daylight({ season, minuteOfDay }: Calendar) {
  const dusk = season === 'leafbare' ? 16 * 60 + 30 : 18 * 60;
  if (minuteOfDay < 5 * 60 || minuteOfDay >= dusk + 120) return 'night';
  if (minuteOfDay < 7 * 60) return 'dawn';
  return minuteOfDay < dusk ? 'day' : 'dusk';
}

import type { Balance } from '../core/balance.ts';
import { chance, pickWeighted, sample } from '../core/rng.ts';
import type { GameState } from '../core/state.ts';
import { boundaryAt, type CalendarBoundary } from '../world/calendar.ts';
import type { BoundaryRule, Change, Phase } from './session.ts';

/**
 * Calendar-owned checks only. The session has already advanced the date.
 * The owner of a setpiece must arrange any deferred dawn weather roll at exit.
 */
export function calendarChange(
  state: Readonly<GameState>,
  boundary: CalendarBoundary,
  balance: Balance,
  inSetpiece = false,
): Change {
  const { tick, day, season, tasks } = boundary;
  const patch: Partial<GameState> = { schedule: { ...state.schedule, lastBoundary: tick } };
  const change: Change = { patch };
  for (const task of tasks) {
    if (task === 'tutorialHold' && state.tutorial.stage !== 'done') {
      patch.tutorial = { ...state.tutorial, clockHeld: true };
    }
    if (task === 'newDay') {
      change.facts = [{ type: 'dayOpened', actor: 'world', payload: { day } }];
    }
    if (task === 'weather') {
      const dawn = boundary.minuteOfDay === 360;
      const rng = { ...state.rng };
      if (dawn) patch.windDirection = Math.floor(sample(rng, 'world') * 8);
      if (!inSetpiece) {
        if (day <= balance.weather.clearDays) patch.weather = 'clear';
        else if (dawn || chance(rng, 'world', balance.weather.rerollChance)) {
          patch.weather = pickWeighted(rng, 'world', balance.seasons[season].weather);
        }
      }
      patch.rng = rng;
    }
  }
  return change;
}

/** Serves live play and every boundary that a rest crosses. */
export const createBoundary =
  (balance: Balance): BoundaryRule =>
  (state, boundary) =>
    calendarChange(state, boundary, balance);

/**
 * Once per live boundary, including the step that starts a tutorial hold. Takes
 * the handler that a rest uses as well, so both run the same tasks.
 */
export const createClock =
  (handle: BoundaryRule): Phase =>
  (state) => {
    if (state.tutorial.clockHeld || state.schedule.lastBoundary >= state.tick) return undefined;
    const boundary = boundaryAt(state.tick);
    return boundary && handle(state, boundary);
  };

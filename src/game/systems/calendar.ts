import type { Balance } from '../core/balance.ts';
import { chance, pickWeighted, sample } from '../core/rng.ts';
import type { GameState } from '../core/state.ts';
import { boundaryAt, type CalendarTask } from '../world/calendar.ts';
import { inOrder } from './compose.ts';
import type { BoundaryRule, Phase } from './session.ts';

/** What the tasks of the calendar do. Each owner brings its own part. */
export type TaskRules = Partial<Record<CalendarTask, BoundaryRule>>;

export const DAWN = 360;

/**
 * Calendar-owned checks only. The session has already advanced the date.
 * The owner of a setpiece must arrange any deferred dawn weather roll at exit.
 */
export const calendarTasks = (
  balance: Balance,
  inSetpiece: (state: Readonly<GameState>) => boolean = () => false,
): TaskRules => ({
  tutorialHold: ({ tutorial }) =>
    tutorial.stage === 'done'
      ? undefined
      : { patch: { tutorial: { ...tutorial, clockHeld: true } } },
  newDay: (_, { day }) => ({
    facts: [{ type: 'dayOpened', actor: 'world', payload: { day } }],
  }),
  weather(state, { day, season, minuteOfDay }) {
    const isDawn = minuteOfDay === DAWN;
    const rng = { ...state.rng };
    const patch: Partial<GameState> = { rng };
    if (isDawn) patch.windDirection = Math.floor(sample(rng, 'world') * 8);
    if (inSetpiece(state)) return { patch };
    if (day <= balance.weather.clearDays) patch.weather = 'clear';
    else if (isDawn || chance(rng, 'world', balance.weather.rerollChance)) {
      patch.weather = pickWeighted(rng, 'world', balance.seasons[season].weather);
    }
    return { patch };
  },
});

/**
 * Serves live play and every boundary that a rest crosses. Works through the
 * tasks in their fixed order. Within a task the groups follow each other.
 */
export const createBoundary =
  (...groups: readonly TaskRules[]): BoundaryRule =>
  (state, boundary) => {
    const reached: BoundaryRule = ({ schedule }, { tick }) => ({
      patch: { schedule: { ...schedule, lastBoundary: tick } },
    });
    const due = boundary.tasks.flatMap((task) => groups.flatMap((group) => group[task] ?? []));
    return inOrder(reached, ...due)(state, boundary);
  };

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

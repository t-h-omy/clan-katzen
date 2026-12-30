import type { Balance } from '../core/balance.ts';
import { calendarAt } from '../core/clock.ts';
import type { RestMode } from '../core/commands.ts';
import { REST_MODES } from '../core/commands.ts';
import type { Place } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import type { GameState } from '../core/state.ts';
import { isInRange } from './interaction.ts';
import type { ApprovedPlan } from './rest-advance.ts';
import { advanceRest } from './rest-advance.ts';
import type { RestPlan } from './rest-plan.ts';
import { planRest } from './rest-plan.ts';
import type { RestHandlers, RestRule } from './session.ts';

/** What a rest would do to the cat, so the player can weigh it first. */
export interface RestForecast {
  /** Planned end. */
  day: number;
  minuteOfDay: number;
  /** Energy on waking. */
  energy: number;
  /** Hunger falls to zero, which costs health, or even kills before the end. */
  danger: 'starving' | 'fatal' | undefined;
}
export type RestOption =
  Exclude<RestPlan, ApprovedPlan> | (ApprovedPlan & { forecast: RestForecast });
/** What each kind of rest would do now, at the den of the current rank. */
export interface RestOptions {
  place: Id;
  /** The player stands close enough to lie down there. */
  atPlace: boolean;
  plans: Record<RestMode, RestOption>;
}
export interface Resting {
  options: (state: Readonly<GameState>) => RestOptions;
  rule: RestRule;
}

/** GDD §14.1: the apprentice den before promotion, the warrior den after it. */
export const sleepingPlace = ({ player }: Readonly<GameState>): Id =>
  player.rank === 'warrior' ? 'warriorDen' : 'apprenticeDen';

/** For a forecast. Weather and other calendar tasks do not change what sleep costs. */
const quiet: RestHandlers = {
  boundary: () => undefined,
  deliver: (state) => ({ state, facts: [] }),
};

/**
 * Rest at the den of the current rank. `lessonReady` must read the current
 * quest state on every call. Until K10/K11 provide lessons, nothing is ready,
 * so a tutorial night stays locked. Combat, timed actions and setpieces must
 * extend this guard when they exist, like the save guard.
 */
export function createResting(
  balance: Balance,
  places: readonly Place[],
  lessonReady: (state: Readonly<GameState>) => boolean = () => false,
): Resting {
  const atDen = (state: Readonly<GameState>) => {
    const place = sleepingPlace(state);
    const den = places.find(({ id }) => id === place);
    if (!den) throw new Error(`Missing sleeping place ${place}`);
    const target = {
      id: den.id,
      kind: 'place' as const,
      pos: { zone: den.zone, x: den.x, y: den.y },
    };
    return {
      place,
      atPlace: isInRange(state.player.pos, target, balance.movement.interactionRange),
    };
  };
  const forecast = (state: Readonly<GameState>, plan: ApprovedPlan): RestForecast => {
    const { completed, state: after } = advanceRest(state, plan, balance, plan.lessonReady, quiet);
    const { day, minuteOfDay } = calendarAt(plan.end);
    const starving = after.player.hunger <= 0 ? 'starving' : undefined;
    return {
      day,
      minuteOfDay,
      energy: after.player.energy,
      danger: completed ? starving : 'fatal',
    };
  };
  return {
    options(state) {
      const ready = lessonReady(state);
      const option = (mode: RestMode): RestOption => {
        const plan = planRest(state, mode, ready);
        return plan.ok ? { ...plan, forecast: forecast(state, plan) } : plan;
      };
      const entries = REST_MODES.map((mode) => [mode, option(mode)] as const);
      return {
        ...atDen(state),
        plans: Object.fromEntries(entries) as Record<RestMode, RestOption>,
      };
    },
    rule(state, mode, handlers) {
      if (!atDen(state).atPlace) return undefined;
      const ready = lessonReady(state);
      const plan = planRest(state, mode, ready);
      return plan.ok ? advanceRest(state, plan, balance, ready, handlers) : undefined;
    },
  };
}

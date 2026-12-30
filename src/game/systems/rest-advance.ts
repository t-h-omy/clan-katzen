import type { Balance } from '../core/balance.ts';
import { clone } from '../core/clone.ts';
import { calendarAt } from '../core/clock.ts';
import type { FactDraft } from '../core/commands.ts';
import type { GameState } from '../core/state.ts';
import { calendarIntervals, type CalendarBoundary } from '../world/calendar.ts';
import { finishCampSleep, integrateNeeds, type NeedWarning } from './needs.ts';
import { planRest, type RestPlan } from './rest-plan.ts';

type ApprovedPlan = Extract<RestPlan, { ok: true }>;
/** Process every task and its facts at this boundary, including quest effects.
 * Return the resulting state and facts as a record, not for later delivery. */
type ProcessBoundary = (
  state: GameState,
  boundary: CalendarBoundary,
) => { state: GameState; facts: FactDraft[] };
export interface RestResult {
  state: GameState;
  completed: boolean;
  warnings: NeedWarning[];
  facts: FactDraft[];
}

/**
 * Pure time advancement. The caller must validate the plan immediately before
 * use and provide all scheduler handlers. This is not yet a playable command.
 */
export function advanceRest(
  initial: Readonly<GameState>,
  plan: ApprovedPlan,
  balance: Balance,
  currentLessonReady: boolean,
  processBoundary: ProcessBoundary,
): RestResult {
  const check = planRest(initial, plan.mode, currentLessonReady);
  if (
    !check.ok ||
    currentLessonReady !== plan.lessonReady ||
    check.start !== plan.start ||
    check.end !== plan.end ||
    check.meetingDay !== plan.meetingDay
  )
    throw new RangeError('Stale rest plan');
  const { mode } = plan;
  let state = clone(initial);
  const warnings: NeedWarning[] = [];
  const facts: FactDraft[] = [];
  for (const interval of calendarIntervals(plan.start, plan.end)) {
    const before = state;
    const needs = integrateNeeds(
      before.player,
      interval.end - interval.start,
      {
        activity: mode === 'nap' ? 'nap' : 'sleep',
        weather: before.weather,
        difficulty: before.settings.difficulty,
        safeCamp: true,
        tutorial: before.tutorial.stage !== 'done',
      },
      balance,
    );
    const tick = interval.start + needs.elapsedTicks;
    state = { ...before, tick, ...calendarAt(tick) };
    if (interval.boundary && tick === interval.end) {
      const { hp, hunger, energy, starvingTicks, safeTicks } = state.player;
      const processed = processBoundary(state, interval.boundary);
      state = processed.state;
      if (state.tick !== tick) throw new RangeError('Boundary changed rest time');
      if (
        state.player.hp !== hp ||
        state.player.hunger !== hunger ||
        state.player.energy !== energy ||
        state.player.starvingTicks !== starvingTicks ||
        state.player.safeTicks !== safeTicks
      )
        throw new RangeError('Boundary changed player vitals');
      facts.push(...processed.facts);
    }
    state = { ...state, player: { ...state.player, ...needs.vitals } };
    warnings.push(
      ...needs.warnings.map((warning) => ({
        ...warning,
        afterTicks: interval.start - plan.start + warning.afterTicks,
      })),
    );
    if (state.player.hp <= 0) return { state, completed: false, warnings, facts };
  }
  if (mode === 'night') {
    state = {
      ...state,
      tutorial: { ...state.tutorial, clockHeld: false },
      player: { ...state.player, ...finishCampSleep(state.player, balance) },
    };
  }
  return { state, completed: true, warnings, facts };
}

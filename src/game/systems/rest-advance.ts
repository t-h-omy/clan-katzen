import type { Balance } from '../core/balance.ts';
import { clone } from '../core/clone.ts';
import { calendarAt } from '../core/clock.ts';
import type { DomainFact } from '../core/commands.ts';
import type { GameState, PlayerState } from '../core/state.ts';
import { calendarIntervals } from '../world/calendar.ts';
import type { NeedContext, NeedResult } from './needs.ts';
import { finishCampSleep, integrateNeeds, warningFacts } from './needs.ts';
import type { RestPlan } from './rest-plan.ts';
import { planRest } from './rest-plan.ts';
import type { RestHandlers } from './session.ts';

/** Whoever only waits for the evening gets hungry and tired like in play. */
const ACTIVITY = { night: 'sleep', nap: 'nap', gathering: 'sleep', evening: 'awake' } as const;

export type ApprovedPlan = Extract<RestPlan, { ok: true }>;
export interface RestResult {
  state: GameState;
  /** False after death, which ends the rest at once. */
  completed: boolean;
  /** Already delivered, in order. A record, never to be delivered again. */
  facts: readonly DomainFact[];
}

/** Runs to the first warning, so its quests see that very moment, or to the end or death. */
function advanceNeeds(
  player: Readonly<PlayerState>,
  ticks: number,
  context: NeedContext,
  balance: Balance,
): NeedResult {
  const whole = integrateNeeds(player, ticks, context, balance);
  const first = whole.warnings[0]?.afterTicks ?? whole.elapsedTicks;
  return first < whole.elapsedTicks ? integrateNeeds(player, first, context, balance) : whole;
}

/** Needs already ran up to this tick, so a calendar task must not touch what they own. */
function assertCalendarOnly(before: GameState, after: GameState) {
  if (after.tick !== before.tick) throw new RangeError('Boundary changed rest time');
  const [was, is] = [before.player, after.player];
  if (
    is.hp !== was.hp ||
    is.hunger !== was.hunger ||
    is.energy !== was.energy ||
    is.starvingTicks !== was.starvingTicks ||
    is.safeTicks !== was.safeTicks
  )
    throw new RangeError('Boundary changed player vitals');
}

/**
 * Pure time advancement with the handlers of live play. The caller must
 * validate the plan immediately before use. Rest stops at every boundary and
 * warning. As in a live step, facts of a stop go out only once its needs are
 * paid and the cat survived them, first those of the calendar, then warnings.
 * A completed night applies its effects before the facts of dawn.
 */
export function advanceRest(
  initial: Readonly<GameState>,
  plan: ApprovedPlan,
  balance: Balance,
  currentLessonReady: boolean,
  { boundary: changeAt, deliver }: RestHandlers,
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
  // Whoever lies down has finished jumping.
  delete state.player.action;
  const facts: DomainFact[] = [];
  for (const interval of calendarIntervals(plan.start, plan.end)) {
    let tick = interval.start;
    while (tick < interval.end) {
      const context: NeedContext = {
        activity: ACTIVITY[mode],
        weather: state.weather,
        difficulty: state.settings.difficulty,
        safeCamp: true,
        tutorial: state.tutorial.stage !== 'done',
      };
      const needs = advanceNeeds(state.player, interval.end - tick, context, balance);
      tick += needs.elapsedTicks;
      const player = { ...state.player, ...needs.vitals };
      const here: GameState = { ...state, tick, ...calendarAt(tick), player };
      if (player.hp <= 0) return { state: here, completed: false, facts };
      const change =
        tick === interval.end && interval.boundary ? changeAt(here, interval.boundary) : undefined;
      state = { ...here, ...change?.patch };
      assertCalendarOnly(here, state);
      if (tick === plan.end && mode === 'night') {
        state = {
          ...state,
          tutorial: { ...state.tutorial, clockHeld: false },
          player: { ...state.player, ...finishCampSleep(state.player, balance) },
        };
      }
      const delivered = deliver(state, [...(change?.facts ?? []), ...warningFacts(needs.warnings)]);
      state = delivered.state;
      facts.push(...delivered.facts);
      if (state.player.hp <= 0) return { state, completed: false, facts };
    }
  }
  return { state, completed: true, facts };
}

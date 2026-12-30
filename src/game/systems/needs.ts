import type { Balance } from '../core/balance.ts';
import { TICKS_PER_HOUR } from '../core/clock.ts';
import type { FactDraft } from '../core/commands.ts';
import type { Difficulty, GameState, PlayerState, Weather } from '../core/state.ts';
import type { NeedsPhase } from './session.ts';

type Values = Pick<PlayerState, 'hp' | 'hunger' | 'energy'>;
/** Carry both incomplete hours across boundaries and saves. */
export type NeedProgress = Required<Pick<PlayerState, 'starvingTicks' | 'safeTicks'>>;
/** Conditions at the start of an interval, before any changes at its endpoint. */
export interface NeedContext {
  activity: 'awake' | 'sleep' | 'nap' | 'vigil';
  weather: Weather;
  difficulty: Difficulty;
  /** Inside camp, safe and out of combat. */
  safeCamp: boolean;
  tutorial: boolean;
}
export interface NeedWarning {
  stat: 'hunger' | 'energy';
  threshold: number;
  afterTicks: number;
}
export interface NeedResult {
  vitals: Values & NeedProgress;
  /** Shorter than requested on death, even during sleep. */
  elapsedTicks: number;
  warnings: NeedWarning[];
}

// Hourly rates, including weather and difficulty, are exact to 0.001 points.
// One tick at that rate costs one unit. Recover the same integer after JSON load.
const RATE_SCALE = 1000;
const POINT = TICKS_PER_HOUR * RATE_SCALE;
interface Gauge {
  start: number;
  rate: number;
  floor: number;
}
const gauge = (points: number, perHour: number, minimum: number): Gauge => ({
  start: Math.max(minimum * POINT, Math.round(points * POINT)),
  rate: Math.round(perHour * RATE_SCALE),
  floor: minimum * POINT,
});
const at = ({ start, rate, floor }: Gauge, ticks: number) =>
  Math.min(100 * POINT, Math.max(floor, start + ticks * rate));

/** Last endpoint still at or above the minimum, for a falling or steady gauge. */
function untilBelow({ start, rate, floor }: Gauge, minimum: number, ticks: number): number {
  if (start < minimum) return 0;
  if (rate >= 0 || floor >= minimum) return ticks;
  return Math.min(ticks, Math.floor((start - minimum) / -rate));
}

/**
 * Hunger can only fall. Energy may rise during sleep, so the qualifying camp
 * interval can start partway through and then end when hunger drops too far.
 */
function healing(
  hunger: Gauge,
  energy: Gauge,
  ticks: number,
  previous: number,
  needs: Balance['needs'],
) {
  const minEnergy = needs.campHpEnergy * POINT;
  const first =
    energy.start >= minEnergy
      ? 0
      : energy.rate > 0
        ? Math.ceil((minEnergy - energy.start) / energy.rate)
        : ticks;
  const last = Math.min(
    untilBelow(hunger, needs.campHpHunger * POINT, ticks),
    energy.rate > 0 ? ticks : untilBelow(energy, minEnergy, ticks),
  );
  const qualified = Math.max(0, last - first) + (first === 0 && last > 0 ? previous : 0);
  return {
    hp: Math.floor(qualified / TICKS_PER_HOUR) * needs.campHp,
    safeTicks: last === ticks ? qualified % TICKS_PER_HOUR : 0,
  };
}

function crossings(
  stat: NeedWarning['stat'],
  thresholds: readonly number[],
  value: Gauge,
  ticks: number,
): NeedWarning[] {
  const end = at(value, ticks);
  return thresholds
    .filter((threshold) => value.start > threshold * POINT && end <= threshold * POINT)
    .map((threshold) => ({
      stat,
      threshold,
      afterTicks: Math.ceil((value.start - threshold * POINT) / -value.rate),
    }));
}

/**
 * Advance a constant-rate interval in calendar ticks. Split at changes of
 * context or meals. Pass zero for a held clock, even when action steps run.
 */
export function integrateNeeds(
  initial: Readonly<Values & Partial<NeedProgress>>,
  ticks: number,
  context: NeedContext,
  balance: Balance,
): NeedResult {
  if (!Number.isSafeInteger(ticks) || ticks < 0) throw new RangeError('Invalid calendar duration');
  const { hp, hunger, energy, starvingTicks = 0, safeTicks = 0 } = initial;
  if (!ticks || hp <= 0) {
    return {
      vitals: { hp, hunger, energy, starvingTicks, safeTicks },
      elapsedTicks: 0,
      warnings: [],
    };
  }
  const { needs, profiles, weather } = balance;
  const { activity, difficulty, safeCamp, tutorial } = context;
  const asleep = activity === 'sleep' || activity === 'nap';
  const vigil = activity === 'vigil';
  const hungerRate = asleep
    ? needs.hungerAsleep
    : needs.hungerAwake - weather[context.weather].awakeHunger;
  const energyRate =
    activity === 'nap'
      ? needs.napEnergy / needs.napHours
      : asleep
        ? needs.energyAsleep
        : needs.energyAwake;
  const food = gauge(
    hunger,
    hungerRate * profiles[difficulty].hunger,
    vigil ? needs.vigilMinHunger : tutorial ? needs.tutorialMinHunger : 0,
  );
  const rest = gauge(energy, energyRate, vigil ? needs.vigilMinEnergy : 0);

  // Any healing must precede starvation in the same interval.
  const healed = safeCamp ? healing(food, rest, ticks, safeTicks, needs) : { hp: 0, safeTicks: 0 };
  const healthyHp = Math.min(needs.maxHp, hp + healed.hp);
  let elapsedTicks = ticks;
  let starving = 0;
  if (at(food, ticks) === 0) {
    const emptyAt = Math.ceil(food.start / -food.rate);
    const previous = emptyAt === 0 ? starvingTicks : 0;
    const fatalHour = Math.ceil(healthyHp / -needs.starvingHp);
    elapsedTicks = Math.min(ticks, emptyAt + fatalHour * TICKS_PER_HOUR - previous);
    starving = previous + elapsedTicks - emptyAt;
  }
  const warnings = [
    ...crossings('hunger', needs.hungerWarnings, food, elapsedTicks),
    ...crossings('energy', needs.energyWarnings, rest, elapsedTicks),
  ].sort((a, b) => a.afterTicks - b.afterTicks);
  return {
    elapsedTicks,
    warnings,
    vitals: {
      hp: Math.max(
        tutorial || vigil ? 1 : 0,
        healthyHp + Math.floor(starving / TICKS_PER_HOUR) * needs.starvingHp,
      ),
      hunger: at(food, elapsedTicks) / POINT,
      energy: at(rest, elapsedTicks) / POINT,
      starvingTicks: starving % TICKS_PER_HOUR,
      safeTicks: healed.safeTicks,
    },
  };
}

/** One fact for every threshold crossed on the way down, in the order of crossing. */
export const warningFacts = (warnings: readonly NeedWarning[]): FactDraft[] =>
  warnings.map(({ stat, threshold }) => ({
    type: 'needWarning',
    actor: 'player',
    payload: { stat, threshold },
  }));

/** Apply once on completing full camp sleep, never on a nap or an interrupted night. */
export function finishCampSleep(
  { hp, injury }: Pick<PlayerState, 'hp' | 'injury'>,
  { needs }: Balance,
): Pick<PlayerState, 'hp' | 'injury'> {
  if (hp <= 0) return { hp, injury };
  return {
    hp: Math.min(needs.maxHp, hp + needs.sleepHp),
    injury: injury === 'bruised' ? 'none' : injury,
  };
}

/** Active play only. During the tutorial hold movement can still break camp safety. */
export function createNeeds(
  balance: Balance,
  peaceful: (state: Readonly<GameState>) => boolean = () => true,
): NeedsPhase {
  return (state, _input, before) => {
    const { player } = state;
    const safeCamp =
      before.player.pos.zone === 'camp' &&
      player.pos.zone === 'camp' &&
      peaceful(before) &&
      peaceful(state);
    const ticks = state.tick - before.tick;
    if (!ticks) {
      if (!safeCamp && player.safeTicks) return { patch: { player: { ...player, safeTicks: 0 } } };
      return;
    }
    const { vitals, warnings } = integrateNeeds(
      player,
      ticks,
      {
        activity: 'awake',
        weather: before.weather,
        difficulty: before.settings.difficulty,
        safeCamp,
        tutorial: before.tutorial.stage !== 'done',
      },
      balance,
    );
    return {
      patch: { player: { ...player, ...vitals } },
      facts: warningFacts(warnings),
    };
  };
}

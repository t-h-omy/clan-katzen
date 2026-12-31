import type { Balance } from '../core/balance.ts';
import { calendarAt, tickAt } from '../core/clock.ts';
import type { Duty, GameState, Shift } from '../core/state.ts';
import { afterDay, afterRest, clanCats, isInNeed } from './clan.ts';
import type { HuntCatalog } from './hunters.ts';
import { depart, planDuties, shiftYield } from './hunters.ts';

const NOON = 720;
const EVENING = 1080;
const EMERGENCY = 570;
const RETURNS: Record<Shift, number> = { morning: 540, afternoon: 960 };

/** What the clan can expect from its next common meal. An estimate, never a promise. */
export interface MealForecast {
  day: number;
  meal: 'noon' | 'evening';
  /** Portions in the pile right before it, with those still on their way. */
  stock: number;
  coming: number;
  /** Cats that will want to eat then. */
  hungry: number;
  /** Portions left after it. */
  left: number;
  /** The emergency hunt is among those on their way. */
  emergency: boolean;
}

/**
 * Uses only what the clan knows: the pile and its age, hunters who are fit, and
 * who has not eaten. For tomorrow it counts what the next dawn changes for certain.
 * Weather to come stays unknown, so no random number is read, and an emergency hunt
 * that only the dawn can call is not expected either.
 */
export function forecastMeal(
  state: Readonly<GameState>,
  tick: number,
  balance: Balance,
  catalog: Pick<HuntCatalog, 'npcs'>,
): MealForecast {
  const { day: today } = calendarAt(tick);
  const { needs, emergencyDay, departures } = state.schedule;
  const meal = tick >= tickAt(today, NOON) && tick < tickAt(today, EVENING) ? 'evening' : 'noon';
  const day = tick < tickAt(today, EVENING) ? today : today + 1;
  const mealTick = tickAt(day, meal === 'noon' ? NOON : EVENING);
  const { season } = calendarAt(mealTick);
  const isAhead = (minute: number) => {
    const at = tickAt(day, minute);
    return at > tick && at <= mealTick;
  };

  const isToday = day === today;
  const cats = clanCats(state.npcs).map((cat) =>
    isToday ? cat : afterRest(afterDay(cat, needs[cat.id]?.meal !== undefined, balance)),
  );
  const npcs = Object.fromEntries(cats.map((cat) => [cat.id, cat]));
  const planned: readonly Duty[] = isToday ? departures : planDuties(state, day, balance, catalog);
  const comingFrom = (shift: Shift) => {
    if (!isAhead(RETURNS[shift])) return 0;
    const schedule = { ...state.schedule, departures: [...planned] };
    const ahead = { ...state, day, npcs, schedule };
    const weather = isToday ? state.weather : 'clear';
    return shiftYield(
      { ...ahead, weather },
      depart(ahead, shift, balance, catalog),
      shift,
      season,
      balance,
    );
  };
  const emergency = emergencyDay === day && isAhead(EMERGENCY);
  const coming =
    comingFrom('morning') +
    comingFrom('afternoon') +
    (emergency ? balance.food.emergencyPortions : 0);

  const edible = state.freshKill
    .filter(({ spoilAtTick }) => spoilAtTick > mealTick)
    .reduce((sum, { remainingPortions }) => sum + remainingPortions, 0);
  const stock = Math.min(balance.food.pileCapacity, edible + coming);
  const hungry = cats.filter(
    (cat) =>
      (meal === 'evening' || isInNeed(cat)) && !(isToday && needs[cat.id]?.meal !== undefined),
  ).length;
  return {
    day,
    meal,
    stock,
    coming,
    hungry,
    left: Math.max(0, stock - hungry),
    emergency,
  };
}

import type { Balance } from '../core/balance.ts';
import { quantize } from '../core/clock.ts';
import type { FactDraft } from '../core/commands.ts';
import type { Id } from '../core/ids.ts';
import { book, closeLedger, openLedger, portionsOf } from '../core/ledger.ts';
import type { Demand, GameState, NpcState, ScheduleState, Shift } from '../core/state.ts';
import { MAX_REPORTS, SKILLS, ZONE_IDS } from '../core/state.ts';
import type { CalendarBoundary } from '../world/calendar.ts';
import type { TaskRules } from './calendar.ts';
import { DAWN } from './calendar.ts';
import { afterDay, afterRest, clanCats, isInNeed, mealOrder } from './clan.ts';
import { consumeOldest } from './food-items.ts';
import { forecastMeal } from './forecast.ts';
import type { HuntCatalog, Party } from './hunters.ts';
import { bringHome, depart, planDuties, shiftYield } from './hunters.ts';
import type { Change } from './session.ts';
import { spoilPresentOwners } from './spoilage.ts';

const NOON = 720;
const EVENING = 1080;
const shiftAt = (minuteOfDay: number): Shift => (minuteOfDay < NOON ? 'morning' : 'afternoon');

/** Every cat starts the day hungry. */
const openNeeds = (cats: readonly NpcState[]): Record<Id, Demand> =>
  Object.fromEntries(cats.map(({ id }) => [id, {}]));

/** The parts of the schedule that begin anew with every day. */
export function openDay(
  state: Pick<GameState, 'npcs' | 'freshKill' | 'player' | 'tutorial'>,
  day: number,
  balance: Balance,
  catalog: Pick<HuntCatalog, 'npcs'>,
): Pick<ScheduleState, 'departures' | 'needs' | 'daily'> {
  return {
    departures: planDuties(state, day, balance, catalog),
    needs: openNeeds(clanCats(state.npcs)),
    daily: openLedger(portionsOf(state.freshKill), state.player.reputation),
  };
}

/**
 * Food of the clan through the day: spoilage, hunts, common meals and emergency
 * help. The same rules run in live play, during rest and in the simulation.
 */
export function createSupply(balance: Balance, catalog: HuntCatalog): TaskRules {
  const { food, spawns } = balance;

  const receive = (
    state: Readonly<GameState>,
    party: Party,
    boundary: CalendarBoundary,
    cause: 'hunt' | 'emergency',
  ): Change => {
    const before = portionsOf(state.freshKill);
    const { pile, world, rng, brought, refused } = bringHome(
      state,
      party,
      boundary,
      balance,
      catalog,
    );
    const schedule = book(state.schedule, ({ incoming, refused: earlier }) => ({
      incoming: { ...incoming, [party.source]: incoming[party.source] + brought },
      refused: earlier + refused,
    }));
    const patch = { freshKill: pile, world, rng, schedule };
    if (brought === 0) return { patch };
    const payload = { before, after: before + brought, cause };
    return { patch, facts: [{ type: 'stockChanged', actor: 'thunder', payload }] };
  };

  /** One portion each as long as the pile lasts. */
  const feed = (
    state: Readonly<GameState>,
    cats: readonly NpcState[],
    tick: number,
  ): Change | undefined => {
    const npcs = { ...state.npcs };
    const needs = { ...state.schedule.needs };
    const facts: FactDraft[] = [];
    let pile: GameState['freshKill'] = state.freshKill;
    for (const cat of mealOrder(cats)) {
      const { pile: rest, consumed } = consumeOldest(pile, tick);
      if (consumed === undefined) break;
      pile = rest;
      npcs[cat.id] = { ...cat, fedToday: true };
      needs[cat.id] = { meal: { tick, itemId: consumed } };
      facts.push({ type: 'fed', actor: cat.id, payload: { npc: cat.id, itemId: consumed } });
    }
    if (facts.length === 0) return undefined;
    const before = portionsOf(state.freshKill);
    const schedule = book({ ...state.schedule, needs }, ({ eaten }) => ({
      eaten: { ...eaten, clan: eaten.clan + facts.length },
    }));
    const payload = { before, after: before - facts.length, cause: 'clanMeal' as const };
    facts.push({ type: 'stockChanged', actor: 'thunder', payload });
    return { patch: { npcs, freshKill: pile, schedule }, facts };
  };

  return {
    spoilage(state, { tick }) {
      const { state: after, receipts } = spoilPresentOwners(state, tick);
      if (receipts.length === 0) return undefined;
      const lost = { pile: 0, bag: 0, ground: 0 };
      for (const { owner, item } of receipts) lost[owner.kind] += item.remainingPortions;
      const { player, freshKill, world } = after;
      const schedule = book(state.schedule, ({ spoiled }) => ({
        spoiled: {
          pile: spoiled.pile + lost.pile,
          bag: spoiled.bag + lost.bag,
          ground: spoiled.ground + lost.ground,
        },
      }));
      const facts: FactDraft[] = [{ type: 'preySpoiled', actor: 'world', payload: lost }];
      if (lost.pile > 0) {
        const before = portionsOf(state.freshKill);
        const payload = { before, after: before - lost.pile, cause: 'spoilage' as const };
        facts.push({ type: 'stockChanged', actor: 'world', payload });
      }
      return { patch: { player, freshKill, world, schedule }, facts };
    },

    /** Closes the day that ends now, although the calendar already shows the next one. */
    deficits(state, { day }) {
      const { schedule, chronicle, player } = state;
      const cats = clanCats(state.npcs);
      const npcs = { ...state.npcs };
      let fed = 0;
      for (const cat of cats) {
        const hasEaten = schedule.needs[cat.id]?.meal !== undefined;
        if (hasEaten) fed += 1;
        npcs[cat.id] = afterDay(cat, hasEaten, balance);
      }
      const report = closeLedger(schedule.daily, {
        day: day - 1,
        cats: cats.length,
        fed,
        reputation: player.reputation,
      });
      const reports = [...chronicle.reports, report].slice(-MAX_REPORTS);
      return { patch: { npcs, chronicle: { ...chronicle, reports } } };
    },

    npcRecovery({ npcs: before, world: { zones: old, ...world } }) {
      const npcs = Object.fromEntries(
        Object.entries(before).map(([id, cat]) => [id, afterRest(cat)]),
      );
      const zones = { ...old };
      for (const zone of ZONE_IDS) {
        const population = old[zone].population + spawns.recoveryPerDay;
        zones[zone] = {
          ...old[zone],
          population: quantize(Math.min(spawns.populationMax, population)),
        };
      }
      return { patch: { npcs, world: { ...world, zones } } };
    },

    /** Everything that counts per day starts again. */
    needs(state, { day }) {
      const { schedule, chronicle, player } = state;
      const npcs = { ...state.npcs };
      const cats = clanCats(npcs);
      for (const cat of cats) {
        npcs[cat.id] = { ...cat, fedToday: false, talksToday: 0, bondToday: 0 };
      }
      const skills = { ...player.skills };
      for (const skill of SKILLS) skills[skill] = { ...skills[skill], earnedToday: 0 };

      const yesterday = chronicle.reports.at(-1);
      const missed = yesterday ? yesterday.cats - yesterday.fed : 0;
      const poor = cats.filter((cat) => (cat.nourishment ?? 0) <= food.emergencyNourishment);
      const isCrisis =
        missed >= food.emergencyMissed ||
        (portionsOf(state.freshKill) <= food.emergencyStock && poor.length >= food.emergencyCats);
      const { emergencyDay: last } = schedule;
      const isRested = last === undefined || day - last >= food.emergencyEveryDays;
      const isArmed = isCrisis && isRested;
      return {
        patch: {
          npcs,
          player: { ...player, skills },
          schedule: {
            ...schedule,
            ...openDay(state, day, balance, catalog),
            ...(isArmed && { emergencyDay: day }),
          },
        },
        facts: isArmed ? [{ type: 'emergencyStarted', actor: 'leader', payload: { day } }] : [],
      };
    },

    departure(state, { minuteOfDay }) {
      const departures = depart(state, shiftAt(minuteOfDay), balance, catalog);
      return { patch: { schedule: { ...state.schedule, departures } } };
    },

    supply(state, boundary) {
      const { minuteOfDay, season } = boundary;
      if (minuteOfDay === DAWN) return undefined;
      const shift = shiftAt(minuteOfDay);
      const { departures } = state.schedule;
      const gone = departures.filter((duty) => duty.shift === shift && duty.departed);
      const portions = shiftYield(state, gone, shift, season, balance);
      if (portions === 0) return undefined;
      const hunters = gone.filter(({ share }) => share > 0).map(({ npc }) => npc);
      return receive(state, { hunters, portions, source: 'npc' }, boundary, 'hunt');
    },

    /** Outside the ordinary hunts, led by the leader and the reserves. */
    emergency(state, boundary) {
      if (state.schedule.emergencyDay !== boundary.day) return undefined;
      const party: Party = {
        hunters: ['leader'],
        portions: food.emergencyPortions,
        source: 'grant',
      };
      return receive(state, party, boundary, 'emergency');
    },

    meal(state, { minuteOfDay, tick }) {
      if (minuteOfDay === DAWN) return undefined;
      const isEvening = minuteOfDay >= EVENING;
      const hungry = clanCats(state.npcs).filter(
        (cat) => !state.schedule.needs[cat.id]?.meal && (isEvening || isInNeed(cat)),
      );
      const change = feed(state, hungry, tick);
      const after = { ...state, ...change?.patch };
      const stock = portionsOf(after.freshKill);
      const { left: forecast } = forecastMeal(after, tick, balance, catalog);
      if (forecast >= food.lowForecast && !(isEvening && stock < food.lowStock)) return change;
      return {
        ...change,
        facts: [
          ...(change?.facts ?? []),
          { type: 'supplyLow', actor: 'thunder', payload: { stock, forecast } },
        ],
      };
    },
  };
}

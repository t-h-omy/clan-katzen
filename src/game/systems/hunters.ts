import type { Balance } from '../core/balance.ts';
import type { Calendar } from '../core/clock.ts';
import { quantize, TICKS_PER_DAY } from '../core/clock.ts';
import type { ContentPack } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import { allocateId } from '../core/ids.ts';
import { portionsOf } from '../core/ledger.ts';
import type { RngState } from '../core/rng.ts';
import { pickWeighted } from '../core/rng.ts';
import type {
  Duty,
  GameState,
  PreyItem,
  PreyKind,
  PreySource,
  Shift,
  WorldState,
  ZoneId,
} from '../core/state.ts';
import type { CalendarBoundary } from '../world/calendar.ts';
import type { Outdoors } from '../world/species.ts';
import { preyWeight } from '../world/species.ts';
import { canHunt } from './clan.ts';

/**
 * Hunts of the clan. Nobody sees them, so only departure and return exist. A
 * patrol shown on the map may illustrate them but never brings anything itself.
 */
export type HuntCatalog = Pick<ContentPack, 'npcs' | 'prey' | 'zones'>;

/** Warriors of the clan. Each day the next one leads, three go and the others stand by. */
export function hunterOrder(day: number, { npcs }: Pick<HuntCatalog, 'npcs'>): Id[] {
  const warriors = npcs
    .filter(({ role, clan }) => role === 'warrior' && clan === 'thunder')
    .map(({ id }) => id);
  const first = day % warriors.length;
  return [...warriors.slice(first), ...warriors.slice(0, first)];
}

/** The two hunting grounds of a day. Border strips belong to nobody alone. */
export function huntingGrounds(day: number, { zones }: Pick<HuntCatalog, 'zones'>): ZoneId[] {
  const own = zones.filter(({ preyCap, foreign }) => preyCap > 0 && !foreign).map(({ id }) => id);
  return [day, day + 1].flatMap((turn) => own[turn % own.length] ?? []);
}

/** One entry per hunter of the day. Training days bring more, because nothing else does yet. */
function sharesOf(
  { tutorial }: Pick<GameState, 'tutorial'>,
  { food }: Balance,
): [shift: Shift, share: number][] {
  const { morningPortions, afternoonPortions } = tutorial.stage === 'done' ? food : food.tutorial;
  return [
    ...morningPortions.map((share): [Shift, number] => ['morning', share]),
    ['afternoon', afternoonPortions],
  ];
}

export function planDuties(
  state: Pick<GameState, 'tutorial'>,
  day: number,
  balance: Balance,
  catalog: Pick<HuntCatalog, 'npcs'>,
): Duty[] {
  const order = hunterOrder(day, catalog);
  return sharesOf(state, balance).flatMap(([shift, share], index) => {
    const npc = order[index];
    return npc === undefined ? [] : [{ npc, shift, share, departed: false }];
  });
}

/**
 * Fixes who hunts in this shift and what each will bring. Another cat takes over
 * only for a hunter who accompanies the player. Everybody else leaves a gap, and
 * nothing that happens later changes the result.
 */
export function depart(
  state: Readonly<GameState>,
  shift: Shift,
  balance: Balance,
  catalog: Pick<HuntCatalog, 'npcs'>,
): Duty[] {
  const { day, npcs, schedule } = state;
  const shares = sharesOf(state, balance);
  const taken = new Set(schedule.departures.map(({ npc }) => npc));
  return schedule.departures.map((duty, index) => {
    if (duty.shift !== shift || duty.departed) return duty;
    const share = shares[index]?.[1] ?? 0;
    const hunter = npcs[duty.npc];
    if (canHunt(hunter)) return { ...duty, share, departed: true };
    const reserve =
      hunter?.binding?.kind === 'companion'
        ? hunterOrder(day, catalog).find((id) => !taken.has(id) && canHunt(npcs[id]))
        : undefined;
    if (reserve === undefined) return { ...duty, share: 0, departed: true };
    taken.add(reserve);
    return { npc: reserve, shift, share, departed: true };
  });
}

/** Portions of one shift. Rain spoils the morning, season and difficulty count in the afternoon. */
export function shiftYield(
  { tutorial, weather, settings }: Pick<GameState, 'tutorial' | 'weather' | 'settings'>,
  duties: readonly Duty[],
  shift: Shift,
  season: Calendar['season'],
  { weather: weathers, seasons, profiles }: Balance,
): number {
  const share = duties.reduce((sum, duty) => sum + (duty.shift === shift ? duty.share : 0), 0);
  if (share === 0 || tutorial.stage !== 'done') return share;
  const delta =
    shift === 'morning'
      ? weathers[weather].morningPortions
      : seasons[season].afternoonPortions + profiles[settings.difficulty].npcPortions;
  return Math.max(0, share + delta);
}

/** Splits an amount into animals that live there and are about now. */
function pickAnimals(
  rng: RngState,
  portions: number,
  zone: ZoneId,
  outdoors: Outdoors,
  { prey }: Pick<HuntCatalog, 'prey'>,
  { spawns }: Balance,
): PreyKind[] {
  const kinds: PreyKind[] = [];
  let left = portions;
  while (left > 0) {
    const weights: Partial<Record<PreyKind, number>> = {};
    for (const def of prey) {
      if (def.portions <= left) weights[def.id] = preyWeight(def, zone, outdoors, spawns);
    }
    const kind = pickWeighted(rng, 'npc', weights);
    kinds.push(kind);
    left -= prey.find(({ id }) => id === kind)?.portions ?? left;
  }
  return kinds;
}

export interface Party {
  hunters: readonly Id[];
  portions: number;
  source: PreySource;
}
export interface Haul {
  pile: PreyItem[];
  world: WorldState;
  rng: RngState;
  brought: number;
  /** No room was left for these, so they never became prey. */
  refused: number;
}

/** What a hunting party adds to the pile. Half of it comes from each ground of the day. */
export function bringHome(
  state: Readonly<GameState>,
  { hunters, portions, source }: Party,
  { tick, day, season, minuteOfDay }: CalendarBoundary,
  balance: Balance,
  catalog: HuntCatalog,
): Haul {
  const { food, spawns } = balance;
  const room = Math.max(0, food.pileCapacity - portionsOf(state.freshKill));
  const brought = Math.min(portions, room);
  const rng = { ...state.rng };
  const world = { ...state.world, zones: { ...state.world.zones } };
  const pile = [...state.freshKill];
  const outdoors = { minuteOfDay, season, weather: state.weather };
  huntingGrounds(day, catalog).forEach((zone, index, { length }) => {
    const part = Math.floor((brought + length - 1 - index) / length);
    const actorId = hunters[index % hunters.length];
    if (part === 0 || actorId === undefined) return;
    for (const kind of pickAnimals(rng, part, zone, outdoors, catalog, balance)) {
      const id = allocateId(world, 'prey');
      pile.push({
        id,
        kind,
        remainingPortions: catalog.prey.find((def) => def.id === kind)?.portions ?? 1,
        caughtAtTick: tick,
        spoilAtTick: (day - 1 + food.spoilDays) * TICKS_PER_DAY,
        rootCatchId: id,
        source,
        actorId,
      });
    }
    const { population, ...rest } = world.zones[zone];
    const thinned = population + spawns.perNpcPortion * part;
    world.zones[zone] = {
      ...rest,
      population: quantize(Math.max(spawns.populationMin, thinned)),
    };
  });
  return { pile, world, rng, brought, refused: portions - brought };
}

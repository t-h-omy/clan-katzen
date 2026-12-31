import { gameRules, world } from '../../src/app/rules.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import type { Season } from '../../src/game/core/clock.ts';
import { TICKS_PER_DAY } from '../../src/game/core/clock.ts';
import type { DomainFact, FactDraft, ModalCommand } from '../../src/game/core/commands.ts';
import { emptyDraft } from '../../src/game/core/creator.ts';
import type { Id } from '../../src/game/core/ids.ts';
import { allocateId } from '../../src/game/core/ids.ts';
import { balanceOf, portionsOf } from '../../src/game/core/ledger.ts';
import { pickWeighted } from '../../src/game/core/rng.ts';
import type {
  DailyReport,
  GameState,
  PreyItem,
  PreyKind,
  Weather,
  ZoneId,
} from '../../src/game/core/state.ts';
import { ZONE_IDS } from '../../src/game/core/state.ts';
import { oldestFresh } from '../../src/game/systems/food-items.ts';
import { hunterOrder } from '../../src/game/systems/hunters.ts';
import { newGame, stateRules } from '../../src/game/systems/new-game.ts';
import { joinLessons } from '../../src/game/systems/quests.ts';
import { calendarIntervals } from '../../src/game/world/calendar.ts';
import { standsAt } from '../../src/game/world/validate-maps.ts';

/**
 * The food of the clan over many days with the rules of the running game: its
 * calendar and its commands. Only the player is scripted. Their own hunger never
 * decides anything here, so a shortage cannot end a run early.
 */
export interface Policy {
  id: string;
  /** Portions that the player brings to the pile on this day, at 17:00. */
  deliver: (day: number, season: Season) => number;
  /** One of the three hunters of this day is away. */
  isAbsent?: (day: number) => boolean;
  /** A hunter of tomorrow comes home wounded at 17:00, so the healer has work. */
  isHurt?: (day: number) => boolean;
  /** Replaces the weather of the game. */
  weather?: (day: number, season: Season) => Weather;
}

const SEASONAL: Record<Season, number> = { newleaf: 5, greenleaf: 3, leaffall: 6, leafbare: 8 };
const standard = (_: number, season: Season) => SEASONAL[season];
const clear = (): Weather => 'clear';

/** The matrix of BAL-01, docs/testing/TEST_PLAN.md. */
export const POLICIES: readonly Policy[] = [
  { id: 'passive', deliver: () => 0 },
  { id: 'standard', deliver: standard },
  { id: 'strong', deliver: (day, season) => standard(day, season) + 10 },
  { id: 'absences', deliver: standard, isAbsent: (day) => day % 3 === 0 },
  {
    id: 'rainAndSnow',
    deliver: standard,
    // The wettest course that the seasons allow. The first days are always clear.
    weather: (day, season) =>
      day <= balance.weather.clearDays ? 'clear' : season === 'leafbare' ? 'snow' : 'rain',
  },
];
/** Single questions beside the matrix. */
export const CONTROLS: readonly Policy[] = [
  { id: 'flatTen', deliver: () => 10 },
  { id: 'clearSky', deliver: standard, weather: clear },
  // Three idle days from the first dawn, then two days of hunting.
  { id: 'recovery', deliver: (day) => [0, 0, 0, 10, 11][day - 1] ?? 5, weather: clear },
  // GDD §17.3 names injuries beside absences.
  { id: 'injuries', deliver: standard, isHurt: (day) => day % 4 === 0 },
  // Help after half a run of neglect.
  { id: 'lateHelp', deliver: (day, season) => (day <= 40 ? 0 : standard(day, season)) },
];

export interface DayRecord extends DailyReport {
  season: Season;
  /** At 09:00, when it counts for the hunters. */
  weather: Weather;
  /** Portions the player offered. What the full pile refused spoils beside it. */
  offered: number;
  /** Own meals at 13:00 and 19:00, only as long as nobody in need goes short. */
  granted: number;
  denied: number;
  absent: Id | undefined;
  hurt: Id | undefined;
  /** Portions in the pile at 20:00, after all meals and before anything spoils. */
  evening: number;
  /** After the day was closed. */
  nourishment: Record<Id, number>;
  /** Cats without a meal. */
  hungry: Id[];
  /** At 20:00, after all hunts and before the grounds recover. */
  population: Record<ZoneId, number>;
  /** An emergency hunt was decided at the dawn of this day. */
  emergency: boolean;
  /** Common meals after which the clan was told that supplies run low. */
  hints: number;
}

const PORTIONS = Object.fromEntries(content.prey.map(({ id, portions }) => [id, portions]));
const rules = stateRules(balance, content);

/** Free play from the first dawn, standing at the pile. */
function begin(seed: number): GameState {
  const pile = content.pois.find(({ id }) => id === 'pile');
  const [spot] = pile ? standsAt(world, pile, balance.movement.interactionRange) : [];
  if (!spot) throw new Error('Nobody can stand at the pile');
  const draft = { ...emptyDraft(), name: 'Mond' };
  const start = { zone: 'camp' as const, ...spot };
  const state = newGame({ draft, seed, start, takenNames: [] }, balance, content);
  const free = { ...state, tutorial: { ...state.tutorial, stage: 'done' as const } };
  return { ...free, ...joinLessons(free, content.quests) };
}

export function runEconomy(policy: Policy, seed: number, days = 80): DayRecord[] {
  const { boundary: handle, modal } = gameRules;
  if (!handle || !modal) throw new Error('Incomplete rules');
  let state = begin(seed);
  let created = portionsOf(state.freshKill);
  let gone = 0;
  const records: DayRecord[] = [];
  const blank = () => ({
    weather: state.weather,
    offered: 0,
    granted: 0,
    denied: 0,
    absent: undefined as Id | undefined,
    hurt: undefined as Id | undefined,
    evening: 0,
    population: {} as Record<ZoneId, number>,
    emergency: false,
    hints: 0,
  });
  let log = blank();
  let served = new Set<Id>();

  const fail = (problem: string): never => {
    throw new Error(`${policy.id}, seed ${seed}, day ${state.day}: ${problem}`);
  };
  const isAt = (minute: number) => state.minuteOfDay === minute;
  const take = (facts: readonly (FactDraft | DomainFact)[] = []) => {
    for (const fact of facts) {
      if (fact.type === 'supplyLow') log.hints += 1;
      if (fact.type !== 'fed') continue;
      if (served.has(fact.payload.npc)) fail(`${fact.payload.npc} ate twice`);
      served.add(fact.payload.npc);
    }
  };
  const order = (command: ModalCommand): boolean => {
    const change = modal(state, command);
    if (!change) return false;
    state = { ...state, ...change.patch };
    take(change.facts);
    return true;
  };

  const deliver = (portions: number) => {
    const pieces: PreyItem[] = [];
    const rng = { ...state.rng };
    const known = { ...state.world };
    for (let left = portions; left > 0;) {
      const weights: Partial<Record<PreyKind, number>> = {};
      for (const { id, portions: size } of content.prey) if (size <= left) weights[id] = 1;
      const kind = pickWeighted(rng, 'prey', weights);
      const id = allocateId(known, 'prey');
      pieces.push({
        id,
        kind,
        remainingPortions: PORTIONS[kind] ?? 1,
        caughtAtTick: state.tick,
        spoilAtTick: (state.day - 1 + balance.food.spoilDays) * TICKS_PER_DAY,
        rootCatchId: id,
        source: 'player',
        actorId: 'player',
      });
      left -= PORTIONS[kind] ?? 1;
    }
    state = { ...state, rng, world: known };
    created += portions;
    log.offered = portions;
    for (let from = 0; from < pieces.length; from += balance.food.preySlots) {
      const prey = pieces.slice(from, from + balance.food.preySlots);
      state = { ...state, player: { ...state.player, prey } };
      order({ type: 'DepositPrey', items: prey.map(({ id }) => id) });
      for (const { id } of state.player.prey) {
        if (!order({ type: 'Drop', item: id })) fail('no room on the ground');
      }
    }
  };
  const eat = () => {
    const piece = oldestFresh(state.freshKill, state.tick);
    state = { ...state, player: { ...state.player, hunger: 50 } };
    const isGranted =
      piece !== undefined && order({ type: 'EatPortion', item: piece.id, confirmed: false });
    if (isGranted) log.granted += 1;
    else log.denied += 1;
  };
  const bind = (id: Id | undefined, isAway: boolean) => {
    const cat = id === undefined ? undefined : state.npcs[id];
    if (!cat) return;
    const next = { ...cat };
    if (isAway) next.binding = { kind: 'event', id: 'simulation' };
    else delete next.binding;
    state = { ...state, npcs: { ...state.npcs, [cat.id]: next } };
  };
  /** One of the three who would hunt tomorrow, in turn. */
  const wound = (day: number) => {
    const id = hunterOrder(day + 1, content)[(day / 4) % 3];
    const cat = id === undefined ? undefined : state.npcs[id];
    if (!cat) return;
    log.hurt = cat.id;
    state = { ...state, npcs: { ...state.npcs, [cat.id]: { ...cat, injury: 'wounded' } } };
  };

  const verify = () => {
    const { daily } = state.schedule;
    if (balanceOf(daily) !== portionsOf(state.freshKill)) fail('account differs from the pile');
    const lying = ZONE_IDS.flatMap((zone) =>
      state.world.zones[zone].ground.map(({ item }) => item),
    );
    const left = [...state.freshKill, ...state.player.prey, ...lying];
    const today = daily.eaten.clan + daily.eaten.player + daily.direct.clan + daily.direct.player;
    const brought = daily.incoming.npc + daily.incoming.grant;
    const lost = daily.spoiled.pile + daily.spoiled.bag + daily.spoiled.ground;
    if (created + brought - gone - today - lost !== portionsOf(left)) {
      fail('portions appeared or vanished');
    }
  };

  const closeDay = () => {
    const report = state.chronicle.reports.at(-1);
    if (report?.day !== state.day - 1) return fail('missing report');
    created += report.incoming.npc + report.incoming.grant;
    gone +=
      report.eaten.clan +
      report.eaten.player +
      report.direct.clan +
      report.direct.player +
      report.spoiled.pile +
      report.spoiled.bag +
      report.spoiled.ground;
    const cats = Object.values(state.npcs);
    records.push({
      ...report,
      ...log,
      season: yesterday,
      nourishment: Object.fromEntries(cats.map(({ id, nourishment }) => [id, nourishment ?? 0])),
      hungry: cats.filter(({ id }) => !served.has(id)).map(({ id }) => id),
    });
    log = blank();
    log.emergency = state.schedule.emergencyDay === state.day;
    served = new Set();
    const checked = checkState(state, rules);
    if (!checked.ok) fail(checked.problems.join('; '));
  };

  let yesterday = state.season;
  for (const { end, boundary } of calendarIntervals(0, days * TICKS_PER_DAY)) {
    if (!boundary) continue;
    const { day, minuteOfDay, season } = boundary;
    state = { ...state, tick: end, day, minuteOfDay, season };
    const change = handle(state, boundary);
    state = { ...state, ...change?.patch };
    if (isAt(360)) closeDay();
    take(change?.facts);
    yesterday = season;
    if (policy.weather) state = { ...state, weather: policy.weather(day, season) };

    if (isAt(420) && policy.isAbsent?.(day)) {
      const { departures } = state.schedule;
      log.absent = departures[(day / 3) % departures.length]?.npc;
      bind(log.absent, true);
    }
    if (isAt(540)) log.weather = state.weather;
    if (isAt(780) || isAt(1140)) eat();
    if (isAt(1020)) {
      deliver(policy.deliver(day, season));
      if (policy.isHurt?.(day)) wound(day);
    }
    if (isAt(1200)) {
      log.evening = portionsOf(state.freshKill);
      log.population = Object.fromEntries(
        ZONE_IDS.map((zone) => [zone, state.world.zones[zone].population]),
      ) as Record<ZoneId, number>;
      bind(log.absent, false);
    }
    verify();
  }
  return records;
}

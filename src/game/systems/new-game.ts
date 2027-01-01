import type { Balance } from '../core/balance.ts';
import type { StateRules } from '../core/check-state.ts';
import { calendarAt, TICKS_PER_DAY } from '../core/clock.ts';
import type { ContentPack } from '../core/content.ts';
import type { CreatorDraft } from '../core/creator.ts';
import { parseName } from '../core/creator.ts';
import type { IdSource } from '../core/ids.ts';
import { allocateId } from '../core/ids.ts';
import { seedStreams } from '../core/rng.ts';
import type {
  GameState,
  PlayerState,
  Position,
  PreyItem,
  PreyKind,
  TutorialState,
  ZoneId,
  ZoneState,
} from '../core/state.ts';
import { calendarIntervals } from '../world/calendar.ts';
import { createCats } from './clan.ts';
import { separateSpoiled } from './food-items.ts';
import { bindCats, openQuests } from './quests.ts';
import type { BoundaryRule } from './session.ts';
import { openDay } from './supply.ts';

export interface NewGame {
  draft: CreatorDraft;
  seed: number;
  start: Position;
  takenNames: readonly string[];
}

export function stateRules(balance: Balance, content: ContentPack): StateRules {
  const portions = content.prey.map(({ id, portions }) => [id, portions]);
  return {
    campHpHunger: balance.needs.campHpHunger,
    campHpEnergy: balance.needs.campHpEnergy,
    zones: content.zones,
    herbSpots: content.herbSpots,
    preyPortions: Object.fromEntries(portions) as Record<PreyKind, number>,
    pileCapacity: balance.food.pileCapacity,
    spoilDays: balance.food.spoilDays,
    npcs: content.npcs,
    clanIds: content.npcs.filter(({ clan }) => clan === 'thunder').map(({ id }) => id),
    bondPerDay: balance.progress.bondPerDay,
    helpPerDay: balance.progress.helpPerDay,
    markers: content.markers,
    quests: content.quests,
    achievements: content.achievements,
    pois: content.pois,
    catalogVersion: content.version,
    balanceVersion: balance.version,
  };
}

/** What the clan shares at the dawn of the given day when a game begins. */
function startPile(ids: IdSource, day: number, { food }: Balance, content: ContentPack) {
  const dawn = (day - 1) * TICKS_PER_DAY;
  return (['mouse', 'squirrel'] as const).flatMap((kind) =>
    Array.from({ length: food.start[kind] }, (): PreyItem => {
      const id = allocateId(ids, 'prey');
      return {
        id,
        kind,
        remainingPortions: content.prey.find((def) => def.id === kind)?.portions ?? 1,
        caughtAtTick: dawn,
        spoilAtTick: dawn + food.spoilDays * TICKS_PER_DAY,
        rootCatchId: id,
        source: 'grant',
        actorId: 'thunder',
      };
    }),
  );
}

/**
 * Lets a running game start over with a fed clan, as if this day had begun with
 * it. `handle` repeats the hunts and meals of the day so far, so at 21:00 all
 * have eaten and nobody starts out hungry. A pile that is still good is kept.
 */
export function beginSupply(
  state: Readonly<GameState>,
  handle: BoundaryRule,
  balance: Balance,
  content: ContentPack,
): GameState {
  const { tick, day, player, tutorial } = state;
  const world = { ...state.world };
  const npcs = bindCats(createCats(content, balance), state.quests, content.quests);
  const { fresh } = separateSpoiled(state.freshKill, tick);
  const freshKill = fresh.length > 0 ? fresh : startPile(world, day, balance, content);
  const today = openDay({ npcs, freshKill, player, tutorial }, day, balance, content);
  const { due, lastBoundary } = state.schedule;
  let next: GameState = {
    ...state,
    npcs,
    world,
    freshKill,
    schedule: { due, lastBoundary, ...today },
    chronicle: { ...state.chronicle, reports: [] },
  };
  for (const { boundary } of calendarIntervals((day - 1) * TICKS_PER_DAY, tick)) {
    if (boundary) next = { ...next, ...handle(next, boundary)?.patch };
  }
  return { ...next, schedule: { ...next.schedule, lastBoundary } };
}

/** All borders of the clan, freshly marked. */
export const createMarkers = (
  { markers }: Pick<ContentPack, 'markers'>,
  { borders }: Pick<Balance, 'borders'>,
): GameState['markers'] =>
  Object.fromEntries(
    markers.map(({ id, clan, zone, x, y }) => [
      id,
      { id, clan, pos: { zone, x, y }, freshness: borders.startFreshness },
    ]),
  );

/** Day 1 at 06:00. Throws on an invalid name, because the creator checks it first. */
export function newGame(
  { draft, seed, start, takenNames }: NewGame,
  balance: Balance,
  content: ContentPack,
): GameState {
  const name = parseName(draft.name, takenNames);
  if (!name.ok) throw new RangeError(`Invalid name: ${name.problem}`);

  const ids = { nextId: 1 };
  const freshKill = startPile(ids, 1, balance, content);
  const npcs = createCats(content, balance);
  const zones = content.zones.map(({ id }): [ZoneId, ZoneState] => [
    id,
    { population: 1, visited: id === start.zone, prey: [], ground: [], spots: [] },
  ]);
  const { needs, progress, borders, herbs } = balance;
  const skill = () => ({ xp: 0, earnedToday: 0 });
  const player: PlayerState = {
    id: 'player',
    prefix: name.prefix,
    apprenticeName: name.fullName,
    currentName: name.fullName,
    rank: 'apprentice',
    appearance: { ...draft.appearance },
    address: draft.address,
    mentorId: 'birch',
    pos: { ...start },
    facing: { x: 0, y: 1 },
    gait: 'idle',
    hp: needs.maxHp,
    stamina: needs.maxStamina,
    regenAtStep: 0,
    winded: false,
    hunger: needs.startHunger,
    energy: needs.startEnergy,
    injury: 'none',
    skills: { hunt: skill(), combat: skill(), woods: skill() },
    reputation: progress.startReputation,
    prey: [],
    herbs: [],
    species: [],
    scent: { isOn: false, step: 0 },
    drinkAtStep: 0,
  };
  const tutorial: TutorialState = { stage: 'T01', clockHeld: false, misses: 0, preyAtStep: 0 };

  const state: GameState = {
    version: 1,
    tick: 0,
    ...calendarAt(0),
    weather: 'clear',
    windDirection: 0,
    rng: seedStreams(seed),
    player,
    npcs,
    markers: createMarkers(content, balance),
    clanRelations: { ...borders.relations },
    freshKill,
    herbStock: herbs.startStock,
    quests: {},
    world: {
      zones: Object.fromEntries(zones) as Record<ZoneId, ZoneState>,
      discoveries: [],
      activeStep: 0,
      nextId: ids.nextId,
      playedTime: 0,
      processedThrough: 0,
    },
    tutorial,
    schedule: {
      due: [],
      lastBoundary: 0,
      ...openDay({ npcs, freshKill, player, tutorial }, 1, balance, content),
    },
    chronicle: { reports: [], achievements: [] },
    settings: { ...draft.settings },
    checkpoint: {
      reasons: ['creation'],
      catalogVersion: content.version,
      balanceVersion: balance.version,
    },
  };
  return { ...state, ...openQuests(state, content.quests)?.patch };
}

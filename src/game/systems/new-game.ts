import type { Balance } from '../core/balance.ts';
import type { StateRules } from '../core/check-state.ts';
import { calendarAt, TICKS_PER_DAY } from '../core/clock.ts';
import type { ContentPack } from '../core/content.ts';
import type { CreatorDraft } from '../core/creator.ts';
import { parseName } from '../core/creator.ts';
import { allocateId } from '../core/ids.ts';
import { seedStreams } from '../core/rng.ts';
import type { GameState, Position, PreyItem, PreyKind, ZoneId, ZoneState } from '../core/state.ts';

export interface NewGame {
  draft: CreatorDraft;
  seed: number;
  start: Position;
  takenNames: readonly string[];
}

export function stateRules(balance: Balance, content: ContentPack): StateRules {
  const byId = <K extends string, T extends { id: K }>(defs: T[]) =>
    Object.fromEntries(defs.map((def) => [def.id, def])) as Record<K, T>;
  const portions = content.prey.map(({ id, portions }) => [id, portions]);
  return {
    zoneSizes: byId(content.zones),
    preyPortions: Object.fromEntries(portions) as Record<PreyKind, number>,
    pileCapacity: balance.food.pileCapacity,
    spoilDays: balance.food.spoilDays,
    npcIds: content.npcs.map(({ id }) => id),
    markerIds: content.markers.map(({ id }) => id),
    questIds: content.quests.map(({ id }) => id),
    poiIds: content.pois.map(({ id }) => id),
    catalogVersion: content.version,
    balanceVersion: balance.version,
  };
}

/** Day 1 at 06:00. Throws on an invalid name, because the creator checks it first. */
export function newGame(
  { draft, seed, start, takenNames }: NewGame,
  balance: Balance,
  content: ContentPack,
): GameState {
  const name = parseName(draft.name, takenNames);
  if (!name.ok) throw new RangeError(`Invalid name: ${name.problem}`);

  const ids = { nextId: 1 };
  const freshKill = (['mouse', 'squirrel'] as const).flatMap((kind) =>
    Array.from({ length: balance.food.start[kind] }, (): PreyItem => {
      const id = allocateId(ids, 'prey');
      return {
        id,
        kind,
        remainingPortions: content.prey.find((def) => def.id === kind)?.portions ?? 1,
        caughtAtTick: 0,
        spoilAtTick: balance.food.spoilDays * TICKS_PER_DAY,
        rootCatchId: id,
        source: 'grant',
        actorId: 'thunder',
      };
    }),
  );
  const zones = content.zones.map(({ id }): [ZoneId, ZoneState] => [
    id,
    { population: 1, visited: id === start.zone, ground: [] },
  ]);
  const { needs, progress, borders } = balance;
  const skill = () => ({ xp: 0, earnedToday: 0 });

  return {
    version: 1,
    tick: 0,
    ...calendarAt(0),
    weather: 'clear',
    windDirection: 0,
    rng: seedStreams(seed),
    player: {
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
    },
    npcs: {},
    markers: {},
    clanRelations: { ...borders.relations },
    freshKill,
    herbStock: balance.food.startHerbs,
    quests: {},
    world: {
      zones: Object.fromEntries(zones) as Record<ZoneId, ZoneState>,
      discoveries: [],
      activeStep: 0,
      nextId: ids.nextId,
      playedTime: 0,
      processedThrough: 0,
    },
    tutorial: { stage: 'T01', clockHeld: false, misses: 0 },
    schedule: { due: [], lastBoundary: 0 },
    settings: { ...draft.settings },
    checkpoint: {
      reasons: ['creation'],
      catalogVersion: content.version,
      balanceVersion: balance.version,
    },
  };
}

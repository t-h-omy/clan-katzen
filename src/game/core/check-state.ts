import { calendarAt, SEASONS, TICKS_PER_DAY, TICKS_PER_HOUR } from './clock.ts';
import { APPRENTICE_SUFFIX } from './creator.ts';
import type { ContentPack } from './content.ts';
import { idSequence } from './ids.ts';
import type { Id } from './ids.ts';
import { STREAMS } from './rng.ts';
import { orderReasons } from './save.ts';
import { canTrack } from './tracking.ts';
import {
  ADDRESSES,
  APPEARANCE_OPTIONS,
  CLAN_IDS,
  DIFFICULTIES,
  FOREIGN_CLANS,
  GAITS,
  HERBS,
  INJURIES,
  PREY_KINDS,
  PREY_SOURCES,
  QUEST_STATUSES,
  RANKS,
  SAVE_REASONS,
  SCHEDULE_KINDS,
  SKILLS,
  TUTORIAL_IDS,
  WEATHERS,
  ZONE_IDS,
} from './state.ts';
import type {
  Appearance,
  CheckpointState,
  FollowState,
  GameplaySettings,
  GameState,
  GroundItem,
  HerbItem,
  MapTarget,
  MarkerState,
  MemoryEntry,
  NpcState,
  PlayerState,
  Position,
  PreyItem,
  PreyKind,
  QuestInstance,
  Scheduled,
  ScheduleState,
  SkillState,
  TutorialState,
  Vec2,
  WorldState,
  ZoneState,
} from './state.ts';

/** Catalog facts a saved game must agree with. */
export interface StateRules extends Pick<ContentPack, 'zones' | 'pois'> {
  campHpHunger: number;
  campHpEnergy: number;
  preyPortions: Record<PreyKind, number>;
  pileCapacity: number;
  spoilDays: number;
  npcIds: readonly Id[];
  markerIds: readonly Id[];
  questIds: readonly Id[];
  catalogVersion: number;
  balanceVersion: number;
}

type Report = (path: string, message: string) => void;
interface Check<T> {
  (value: unknown, path: string, report: Report): void;
  /** Never set. Ties the check to the type it covers. */
  readonly covers?: T;
}
type OptionalKeys<T> = {
  [K in keyof T]-?: undefined extends T[K] ? K : Partial<Pick<T, K>> extends Pick<T, K> ? K : never;
}[keyof T];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function object<T extends object>(
  fields: { [K in keyof T]-?: Check<T[K]> },
  ...optional: OptionalKeys<T>[]
): Check<T> {
  const checks = Object.entries<Check<unknown>>(fields);
  return (value, path, report) => {
    if (!isRecord(value)) {
      report(path, 'expected an object');
      return;
    }
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(fields, key)) report(`${path}.${key}`, 'unknown field');
    }
    for (const [key, check] of checks) {
      if (Object.hasOwn(value, key)) check(value[key], `${path}.${key}`, report);
      else if (!(optional as string[]).includes(key)) report(`${path}.${key}`, 'missing');
    }
  };
}

function record<T>(check: Check<T>): Check<Record<string, T>> {
  return (value, path, report) => {
    if (!isRecord(value)) {
      report(path, 'expected an object');
      return;
    }
    for (const [key, entry] of Object.entries(value)) {
      if (key === '' || key === '__proto__') report(path, 'forbidden key');
      check(entry, `${path}.${key}`, report);
    }
  };
}

function keyed<K extends string, T>(keys: readonly K[], check: Check<T>): Check<Record<K, T>> {
  const fields = Object.fromEntries(keys.map((key) => [key, check])) as Record<K, Check<T>>;
  return object(fields as never);
}

function list<T>(check: Check<T>, max: number): Check<T[]> {
  return (value, path, report) => {
    if (!Array.isArray(value)) {
      report(path, 'expected a list');
      return;
    }
    if (value.length > max) report(path, `more than ${max} entries`);
    value.forEach((entry, index) => {
      check(entry, `${path}.${index}`, report);
    });
  };
}

function oneOf<T extends string>(values: readonly T[]): Check<T> {
  return (value, path, report) => {
    if (!(values as readonly unknown[]).includes(value)) report(path, 'unknown value');
  };
}

function number(min: number, max: number): Check<number> {
  return (value, path, report) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
      report(path, `expected a number from ${min} to ${max}`);
    }
  };
}

function integer(min: number, max: number = Number.MAX_SAFE_INTEGER): Check<number> {
  return (value, path, report) => {
    if (!Number.isSafeInteger(value) || (value as number) < min || (value as number) > max) {
      report(path, `expected an integer from ${min} to ${max}`);
    }
  };
}

const flag: Check<boolean> = (value, path, report) => {
  if (typeof value !== 'boolean') report(path, 'expected true or false');
};
const text: Check<string> = (value, path, report) => {
  if (typeof value !== 'string' || value.length === 0 || value.length > 200) {
    report(path, 'expected text of 1 to 200 characters');
  }
};
const literal =
  <T extends string | number>(expected: T): Check<T> =>
  (value, path, report) => {
    if (value !== expected) report(path, `expected ${expected}`);
  };

const percent = number(0, 100);
const tick = integer(0);
const vector = object<Vec2>({ x: number(-1, 1), y: number(-1, 1) });
const position = object<Position>({
  x: number(0, 96),
  y: number(0, 64),
  zone: oneOf(ZONE_IDS),
});
const appearance = object<Appearance>({
  baseColor: oneOf(APPEARANCE_OPTIONS.baseColor),
  pattern: oneOf(APPEARANCE_OPTIONS.pattern),
  patternColor: oneOf(APPEARANCE_OPTIONS.patternColor),
  leftEye: oneOf(APPEARANCE_OPTIONS.leftEye),
  rightEye: oneOf(APPEARANCE_OPTIONS.rightEye),
  furLength: oneOf(APPEARANCE_OPTIONS.furLength),
  body: oneOf(APPEARANCE_OPTIONS.body),
  ears: oneOf(APPEARANCE_OPTIONS.ears),
  tail: oneOf(APPEARANCE_OPTIONS.tail),
  whiteMarkings: oneOf(APPEARANCE_OPTIONS.whiteMarkings),
});
const preyItem = object<PreyItem>({
  id: text,
  kind: oneOf(PREY_KINDS),
  remainingPortions: integer(1),
  caughtAtTick: tick,
  spoilAtTick: tick,
  rootCatchId: text,
  source: oneOf(PREY_SOURCES),
  actorId: text,
});
const herbItem = object<HerbItem>({
  id: text,
  kind: oneOf(HERBS),
  spotId: text,
  gatheredTick: tick,
});
const player = object<PlayerState>(
  {
    id: literal('player'),
    prefix: text,
    apprenticeName: text,
    currentName: text,
    warriorName: text,
    rank: oneOf(RANKS),
    appearance,
    address: oneOf(ADDRESSES),
    mentorId: text,
    pos: position,
    facing: vector,
    gait: oneOf(GAITS),
    hp: percent,
    stamina: number(0, 108),
    regenAtStep: integer(0),
    winded: flag,
    hunger: percent,
    energy: percent,
    starvingTicks: integer(0, TICKS_PER_HOUR - 1),
    safeTicks: integer(0, TICKS_PER_HOUR - 1),
    injury: oneOf(INJURIES),
    skills: keyed(SKILLS, object<SkillState>({ xp: integer(0), earnedToday: integer(0, 35) })),
    reputation: percent,
    prey: list(preyItem, 4),
    herbs: list(herbItem, 3),
  },
  'warriorName',
  'starvingTicks',
  'safeTicks',
);
const npc = object<NpcState>(
  {
    id: text,
    role: text,
    clan: oneOf(CLAN_IDS),
    pos: position,
    facing: vector,
    gait: oneOf(GAITS),
    follow: object<FollowState>({
      moving: flag,
      path: list(object<Vec2>({ x: number(0, 96), y: number(0, 64) }), 512),
      goal: integer(-1),
      repathAtStep: integer(0),
      farSteps: integer(0),
      stuckSteps: integer(0),
    }),
    relationship: percent,
    nourishment: integer(0, 3),
    fedToday: flag,
    hp: percent,
    injury: oneOf(INJURIES),
    activity: text,
    binding: object<NonNullable<NpcState['binding']>>({
      kind: oneOf(['quest', 'companion', 'duty', 'event']),
      id: text,
    }),
    memories: list(
      object<MemoryEntry>({
        day: integer(1),
        eventId: text,
        result: text,
        intensity: number(-100, 100),
      }),
      12,
    ),
  },
  'follow',
  'relationship',
  'nourishment',
  'fedToday',
  'binding',
);
const quest = object<QuestInstance>(
  {
    id: text,
    defId: text,
    status: oneOf(QUEST_STATUSES),
    stepIndex: integer(0),
    objectives: record(number(0, Number.MAX_SAFE_INTEGER)),
    startedTick: tick,
    expiresTick: tick,
    bindings: record(text),
    choices: record(text),
    processedEventIds: list(text, 256),
  },
  'startedTick',
  'expiresTick',
);
const zoneState = object<ZoneState>({
  population: number(0.35, 1),
  visited: flag,
  ground: list(object<GroundItem>({ item: preyItem, pos: position }), 64),
});

const shape = object<GameState>({
  version: literal(1),
  tick,
  day: integer(1),
  minuteOfDay: integer(0, 1439),
  season: oneOf(SEASONS),
  weather: oneOf(WEATHERS),
  windDirection: integer(0, 7),
  rng: keyed(STREAMS, integer(1, 0xffffffff)),
  player,
  npcs: record(npc),
  markers: record(
    object<MarkerState>({
      id: text,
      clan: oneOf(FOREIGN_CLANS),
      pos: position,
      freshness: percent,
    }),
  ),
  clanRelations: keyed(FOREIGN_CLANS, number(-100, 100)),
  freshKill: list(preyItem, 40),
  herbStock: integer(0, 12),
  quests: record(quest),
  world: object<WorldState>(
    {
      zones: keyed(ZONE_IDS, zoneState),
      discoveries: list(text, 256),
      target: object<MapTarget>({ zone: oneOf(ZONE_IDS), place: text }, 'place'),
      activeStep: integer(0),
      outsideSinceStep: integer(0),
      nextId: integer(1),
      playedTime: integer(0),
      processedThrough: integer(0),
    },
    'target',
    'outsideSinceStep',
  ),
  tutorial: object<TutorialState>({
    stage: oneOf([...TUTORIAL_IDS, 'done']),
    clockHeld: flag,
    misses: integer(0),
  }),
  schedule: object<ScheduleState>({
    due: list(
      object<Scheduled>({
        id: text,
        atTick: tick,
        kind: oneOf(SCHEDULE_KINDS),
        owner: text,
        priority: integer(0),
      }),
      512,
    ),
    lastBoundary: tick,
  }),
  settings: object<GameplaySettings>({
    difficulty: oneOf(DIFFICULTIES),
    huntAssist: flag,
    combatAssist: flag,
    aimAssist: flag,
  }),
  checkpoint: object<CheckpointState>({
    reasons: list(oneOf(SAVE_REASONS), SAVE_REASONS.length),
    catalogVersion: integer(1),
    balanceVersion: integer(1),
  }),
});

function checkRelations(state: GameState, rules: StateRules, report: Report): void {
  const calendar = calendarAt(state.tick);
  for (const key of ['day', 'minuteOfDay', 'season'] as const) {
    if (state[key] !== calendar[key]) report(key, 'does not match the tick');
  }

  const { player: cat, world } = state;
  if (
    world.outsideSinceStep !== undefined &&
    (cat.pos.zone === 'camp' || world.outsideSinceStep > world.activeStep)
  ) {
    report('world.outsideSinceStep', 'inconsistent time outside camp');
  }
  if (cat.hp <= 0) report('player.hp', 'cannot resume a dead player');
  if ((cat.starvingTicks === undefined) !== (cat.safeTicks === undefined)) {
    report('player', 'incomplete needs counters');
  }
  if (cat.starvingTicks && (cat.hunger > 0 || cat.starvingTicks > state.tick)) {
    report('player.starvingTicks', 'inconsistent starvation time');
  }
  if (
    cat.safeTicks &&
    (cat.pos.zone !== 'camp' ||
      cat.hunger < rules.campHpHunger ||
      cat.energy < rules.campHpEnergy ||
      cat.safeTicks > state.tick)
  ) {
    report('player.safeTicks', 'inconsistent camp recovery time');
  }
  if (cat.apprenticeName !== cat.prefix + APPRENTICE_SUFFIX) report('player', 'name mismatch');
  const expectedName = cat.rank === 'warrior' ? cat.warriorName : cat.apprenticeName;
  if (cat.currentName !== expectedName) report('player.currentName', 'does not match the rank');
  if (cat.rank === 'apprentice' && cat.warriorName !== undefined) {
    report('player.warriorName', 'apprentices have none');
  }

  const inside = (path: string, pos: Position) => {
    const zone = rules.zones.find(({ id }) => id === pos.zone);
    if (!zone || pos.x >= zone.width || pos.y >= zone.height) report(path, 'outside its zone');
  };
  inside('player.pos', cat.pos);

  const seen = new Set<Id>();
  const instance = (path: string, id: Id) => {
    if (seen.has(id)) report(path, `duplicate ID ${id}`);
    seen.add(id);
    const sequence = idSequence(id);
    if (sequence === undefined || sequence >= world.nextId) report(path, `unallocated ID ${id}`);
  };
  const prey = (path: string, item: PreyItem) => {
    instance(path, item.id);
    const caughtDay = calendarAt(item.caughtAtTick).day;
    if (item.remainingPortions > rules.preyPortions[item.kind]) report(path, 'too many portions');
    if (item.caughtAtTick > state.tick) report(path, 'caught in the future');
    if (item.spoilAtTick !== (caughtDay - 1 + rules.spoilDays) * TICKS_PER_DAY) {
      report(path, 'wrong spoil time');
    }
  };
  cat.prey.forEach((item, index) => {
    prey(`player.prey.${index}`, item);
  });
  cat.herbs.forEach((item, index) => {
    instance(`player.herbs.${index}`, item.id);
  });
  state.freshKill.forEach((item, index) => {
    prey(`freshKill.${index}`, item);
  });
  const portions = state.freshKill.reduce((sum, item) => sum + item.remainingPortions, 0);
  if (portions > rules.pileCapacity) report('freshKill', 'over capacity');
  for (const zone of ZONE_IDS) {
    world.zones[zone].ground.forEach(({ item, pos }, index) => {
      const path = `world.zones.${zone}.ground.${index}`;
      prey(path, item);
      inside(path, pos);
      if (pos.zone !== zone) report(path, 'listed under another zone');
    });
  }

  const own = (path: string, key: string, id: Id) => {
    if (key !== id) report(path, 'key differs from ID');
  };
  for (const [key, { id, pos }] of Object.entries(state.npcs)) {
    own(`npcs.${key}`, key, id);
    inside(`npcs.${key}`, pos);
    if (!rules.npcIds.includes(id)) report(`npcs.${key}`, 'unknown NPC');
  }
  for (const [key, { id, pos }] of Object.entries(state.markers)) {
    own(`markers.${key}`, key, id);
    inside(`markers.${key}`, pos);
    if (!rules.markerIds.includes(id)) report(`markers.${key}`, 'unknown marker');
  }
  for (const [key, { id, defId }] of Object.entries(state.quests)) {
    own(`quests.${key}`, key, id);
    if (!rules.questIds.includes(defId)) report(`quests.${key}`, 'unknown quest');
    if (id !== defId) instance(`quests.${key}`, id);
  }
  if (new Set(world.discoveries).size !== world.discoveries.length) {
    report('world.discoveries', 'listed twice');
  }
  if (world.discoveries.some((id) => !rules.pois.some((poi) => poi.id === id))) {
    report('world.discoveries', 'unknown place');
  }
  if (world.target && !canTrack(state, world.target, rules)) {
    report('world.target', 'unavailable map destination');
  }
  if (world.processedThrough >= world.nextId) report('world.processedThrough', 'not allocated');
  if (state.schedule.lastBoundary > state.tick) report('schedule.lastBoundary', 'in the future');

  const { reasons, catalogVersion, balanceVersion } = state.checkpoint;
  if (reasons.length === 0 || reasons.join() !== orderReasons(reasons).join()) {
    report('checkpoint.reasons', 'missing, repeated or out of order');
  }
  if (catalogVersion > rules.catalogVersion || balanceVersion > rules.balanceVersion) {
    report('checkpoint', 'saved with newer game data');
  }
}

export type StateResult = { ok: true; state: GameState } | { ok: false; problems: string[] };

/** Accepts only a complete, consistent game. Never repairs. */
export function checkState(value: unknown, rules: StateRules): StateResult {
  const problems: string[] = [];
  const report: Report = (path, message) => problems.push(`${path}: ${message}`);
  shape(value, 'state', report);
  if (problems.length > 0) return { ok: false, problems };
  const state = value as GameState;
  checkRelations(state, rules, report);
  return problems.length > 0 ? { ok: false, problems } : { ok: true, state };
}

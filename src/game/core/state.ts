import type { Season } from './clock.ts';
import type { Id } from './ids.ts';
import type { RngState } from './rng.ts';

export const ZONE_IDS = [
  'camp',
  'sand',
  'oak',
  'creek',
  'river',
  'wind',
  'pine',
  'shadow',
  'clearing',
] as const;
export const CLAN_IDS = ['thunder', 'river', 'wind', 'shadow'] as const;
export const FOREIGN_CLANS = ['river', 'wind', 'shadow'] as const;
export const RANKS = ['apprentice', 'warrior'] as const;
export const WEATHERS = ['clear', 'cloudy', 'rain', 'fog', 'snow'] as const;
export const QUEST_STATUSES = [
  'locked',
  'available',
  'active',
  'ready',
  'completed',
  'failed',
  'expired',
] as const;
export const PREY_KINDS = [
  'mouse',
  'vole',
  'squirrel',
  'thrush',
  'sparrow',
  'rabbit',
  'frog',
  'shrew',
] as const;
export const HERBS = ['marigold', 'cobweb', 'yarrow', 'juniper'] as const;
export const INJURIES = ['none', 'bruised', 'wounded'] as const;
export const SKILLS = ['hunt', 'combat', 'woods'] as const;
export const ADDRESSES = ['female', 'male', 'neutral'] as const;
export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const;
export const GAITS = ['idle', 'walk', 'sprint', 'crouch'] as const;
export const TUTORIAL_IDS = ['T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08'] as const;

export type ZoneId = (typeof ZONE_IDS)[number];
export type ClanId = (typeof CLAN_IDS)[number];
export type ForeignClan = (typeof FOREIGN_CLANS)[number];
export type Rank = (typeof RANKS)[number];
export type Weather = (typeof WEATHERS)[number];
export type QuestStatus = (typeof QUEST_STATUSES)[number];
export type PreyKind = (typeof PREY_KINDS)[number];
export type Herb = (typeof HERBS)[number];
export type Injury = (typeof INJURIES)[number];
export type Skill = (typeof SKILLS)[number];
export type Address = (typeof ADDRESSES)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type Gait = (typeof GAITS)[number];
export type TutorialId = (typeof TUTORIAL_IDS)[number];

export interface Vec2 {
  x: number;
  y: number;
}
export interface Position extends Vec2 {
  zone: ZoneId;
}

export const APPEARANCE_OPTIONS = {
  baseColor: ['black', 'white', 'gray', 'silver', 'brown', 'ginger', 'cream', 'tortoiseshell'],
  pattern: ['solid', 'tabby', 'patched', 'spotted', 'bicolor'],
  patternColor: ['black', 'white', 'gray', 'silver', 'brown', 'ginger', 'cream'],
  leftEye: ['green', 'blue', 'amber', 'yellow', 'gray'],
  rightEye: ['green', 'blue', 'amber', 'yellow', 'gray'],
  furLength: ['short', 'long'],
  body: ['slim', 'standard', 'stocky'],
  ears: ['pointed', 'rounded'],
  tail: ['short', 'standard', 'bushy'],
  whiteMarkings: ['none', 'chest', 'paws', 'muzzle', 'chestAndPaws'],
} as const;
export type Appearance = {
  -readonly [K in keyof typeof APPEARANCE_OPTIONS]: (typeof APPEARANCE_OPTIONS)[K][number];
};

export const PREY_SOURCES = ['player', 'npc', 'companion', 'grant', 'event'] as const;
export interface PreyItem {
  id: Id;
  kind: PreyKind;
  remainingPortions: number;
  caughtAtTick: number;
  spoilAtTick: number;
  /** Survives splitting, dropping and transfer. */
  rootCatchId: Id;
  source: (typeof PREY_SOURCES)[number];
  actorId: Id;
}
export interface HerbItem {
  id: Id;
  kind: Herb;
  spotId: Id;
  gatheredTick: number;
}
export interface SkillState {
  xp: number;
  earnedToday: number;
}
export interface MemoryEntry {
  day: number;
  eventId: Id;
  result: Id;
  intensity: number;
}

export interface PlayerState {
  id: 'player';
  prefix: string;
  apprenticeName: string;
  currentName: string;
  warriorName?: string;
  rank: Rank;
  appearance: Appearance;
  address: Address;
  mentorId: Id;
  pos: Position;
  facing: Vec2;
  gait: Gait;
  hp: number;
  stamina: number;
  /** Active step from which stamina returns. */
  regenAtStep: number;
  /** The sprint ran out and has not been released yet. */
  winded: boolean;
  hunger: number;
  energy: number;
  /** Uninterrupted calendar ticks in the current hour. Absent in pre-K08 saves. */
  starvingTicks?: number;
  safeTicks?: number;
  injury: Injury;
  skills: Record<Skill, SkillState>;
  reputation: number;
  prey: PreyItem[];
  herbs: HerbItem[];
}

/** How a companion keeps up. Saved, so a loaded game continues exactly. */
export interface FollowState {
  moving: boolean;
  /** Corners still ahead. */
  path: Vec2[];
  /** Tile the path leads to, or -1. */
  goal: number;
  repathAtStep: number;
  farSteps: number;
  stuckSteps: number;
}
export interface NpcState {
  id: Id;
  role: string;
  clan: ClanId;
  pos: Position;
  facing: Vec2;
  gait: Gait;
  follow?: FollowState;
  relationship?: number;
  nourishment?: number;
  fedToday?: boolean;
  hp: number;
  injury: Injury;
  activity: string;
  binding?: { kind: 'quest' | 'companion' | 'duty' | 'event'; id: Id };
  memories: MemoryEntry[];
}
export interface MarkerState {
  id: Id;
  clan: ForeignClan;
  pos: Position;
  freshness: number;
}
export interface QuestInstance {
  id: Id;
  defId: Id;
  status: QuestStatus;
  stepIndex: number;
  objectives: Record<Id, number>;
  startedTick?: number;
  expiresTick?: number;
  bindings: Record<string, Id>;
  choices: Record<Id, string>;
  processedEventIds: Id[];
}

export interface GroundItem {
  item: PreyItem;
  pos: Position;
}
export interface ZoneState {
  population: number;
  visited: boolean;
  ground: GroundItem[];
}
/** A discovered place or an entrance to a known zone. Routes are rebuilt after load. */
export interface MapTarget {
  zone: ZoneId;
  place?: Id;
}
/** `activeStep` counts physical steps, `tick` is calendar time. */
export interface WorldState {
  zones: Record<ZoneId, ZoneState>;
  /** Places found so far, in order. */
  discoveries: Id[];
  target?: MapTarget;
  activeStep: number;
  /** Active step after leaving camp, absent in camp and in older saves. */
  outsideSinceStep?: number;
  nextId: number;
  playedTime: number;
  /** Highest allocated fact number already delivered to every quest. */
  processedThrough: number;
}

export const SCHEDULE_KINDS = [
  'spoilage',
  'deficits',
  'newDay',
  'npcRecovery',
  'weather',
  'needs',
  'offers',
  'supply',
  'meal',
  'notification',
] as const;
export type ScheduleKind = (typeof SCHEDULE_KINDS)[number];
/** Entries at the same tick run by priority, then by ID. */
export interface Scheduled {
  id: Id;
  atTick: number;
  kind: ScheduleKind;
  owner: Id;
  priority: number;
}
export interface ScheduleState {
  due: Scheduled[];
  lastBoundary: number;
}
export interface TutorialState {
  stage: TutorialId | 'done';
  clockHeld: boolean;
  misses: number;
}
export interface GameplaySettings {
  difficulty: Difficulty;
  huntAssist: boolean;
  combatAssist: boolean;
  aimAssist: boolean;
}

/** In the order in which combined reasons are listed. */
export const SAVE_REASONS = [
  'creation',
  'tutorial',
  'day',
  'story',
  'beforeScene',
  'return',
  'manual',
] as const;
export type SaveReason = (typeof SAVE_REASONS)[number];
/** Why and with which data this game was last saved. */
export interface CheckpointState {
  reasons: SaveReason[];
  catalogVersion: number;
  balanceVersion: number;
}

/**
 * Saved game. Packages that introduce a rule also introduce its fields and
 * decoder. The schema stays at version 1 until a save leaves development.
 */
export interface GameState {
  version: 1;
  tick: number;
  day: number;
  minuteOfDay: number;
  season: Season;
  weather: Weather;
  windDirection: number;
  rng: RngState;
  player: PlayerState;
  npcs: Record<Id, NpcState>;
  markers: Record<Id, MarkerState>;
  clanRelations: Record<ForeignClan, number>;
  freshKill: PreyItem[];
  herbStock: number;
  quests: Record<Id, QuestInstance>;
  world: WorldState;
  tutorial: TutorialState;
  schedule: ScheduleState;
  settings: GameplaySettings;
  checkpoint: CheckpointState;
}

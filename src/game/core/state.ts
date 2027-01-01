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
/** What an animal does. Once startled it takes flight a moment later, whatever happens. */
export const PREY_MODES = ['forage', 'wander', 'alert', 'startled', 'flee'] as const;
export const HERBS = ['marigold', 'cobweb', 'yarrow', 'juniper'] as const;
export const INJURIES = ['none', 'bruised', 'wounded'] as const;
export const SKILLS = ['hunt', 'combat', 'woods'] as const;
export const ADDRESSES = ['female', 'male', 'neutral'] as const;
export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const;
export const GAITS = ['idle', 'walk', 'sprint', 'crouch'] as const;
export const ROLES = [
  'leader',
  'deputy',
  'healer',
  'warrior',
  'apprentice',
  'queen',
  'kit',
  'elder',
] as const;
/** Hunters return twice a day. */
export const SHIFTS = ['morning', 'afternoon'] as const;
export const TUTORIAL_IDS = ['T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08'] as const;

export type ZoneId = (typeof ZONE_IDS)[number];
export type ClanId = (typeof CLAN_IDS)[number];
export type ForeignClan = (typeof FOREIGN_CLANS)[number];
export type Rank = (typeof RANKS)[number];
export type Weather = (typeof WEATHERS)[number];
export type QuestStatus = (typeof QUEST_STATUSES)[number];
export type PreyKind = (typeof PREY_KINDS)[number];
export type PreyMode = (typeof PREY_MODES)[number];
export type Herb = (typeof HERBS)[number];
export type Injury = (typeof INJURIES)[number];
export type Skill = (typeof SKILLS)[number];
export type Address = (typeof ADDRESSES)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type Gait = (typeof GAITS)[number];
export type Role = (typeof ROLES)[number];
export type Shift = (typeof SHIFTS)[number];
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
export type PreySource = (typeof PREY_SOURCES)[number];
export interface PreyItem {
  id: Id;
  kind: PreyKind;
  remainingPortions: number;
  caughtAtTick: number;
  spoilAtTick: number;
  /** Survives splitting, dropping and transfer. */
  rootCatchId: Id;
  source: PreySource;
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
/** Where an animal was at an active step. A nose can follow it for a while. */
export interface TrailPoint extends Vec2 {
  step: number;
}
/** One sample every half second over the last twelve. */
export const MAX_TRAIL = 24;
/** A living animal. Once caught it is gone and leaves a piece of prey with an ID of its own. */
export interface PreyActor {
  id: Id;
  kind: PreyKind;
  pos: Position;
  facing: Vec2;
  mode: PreyMode;
  /** Active step at which it goes on with something else. */
  untilStep: number;
  /** Corners still ahead while it walks or flees. */
  path: Vec2[];
  /** How often it has stopped on its round. */
  stops: number;
  /** How much it suspects, up to 100. */
  alert: number;
  /** Oldest point first. */
  trail: TrailPoint[];
  /** Lesson that it belongs to. Such prey does not count among the animals of its zone. */
  quest?: Id;
}
/** What a cat remembers of the player, for later talks. */
export interface MemoryEntry {
  day: number;
  eventId: Id;
  result: Id;
  intensity: number;
}
/** The oldest one goes first. */
export const MAX_MEMORIES = 12;

/** A deed that takes its time. The next one waits until it is over. */
export type PlayerAction =
  | {
      kind: 'pounce';
      id: Id;
      startStep: number;
      from: Vec2;
      /** Unit vector. */
      direction: Vec2;
      /** As far as a wall allows. After a catch, the way to the prey. */
      length: number;
      outcome?: 'caught' | 'missed';
    }
  | { kind: 'drink'; startStep: number };
/** Whether the player follows their nose. */
export interface ScentState {
  isOn: boolean;
  /** Active step at which it tires. Once it has, the one from which it can begin again. */
  step: number;
  /** It has found something since it began. */
  hasFound?: true;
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
  /** Every kind caught so far, in this order. */
  species: PreyKind[];
  scent: ScentState;
  /** Active step from which water refreshes again. */
  drinkAtStep: number;
  action?: PlayerAction;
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
  role: Role;
  clan: ClanId;
  pos: Position;
  facing: Vec2;
  gait: Gait;
  follow?: FollowState;
  /** Only cats of the own clan have the next five. From a stranger at 0 to a close friend. */
  relationship?: number;
  /** What this day has added to it, which has a limit. */
  bondToday?: number;
  talksToday?: number;
  /** At zero a cat is too weak to hunt. */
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
  /** A quest that comes only once uses the ID of its definition. */
  defId: Id;
  status: QuestStatus;
  stepIndex: number;
  /** Progress on every objective of the quest, up to its target. */
  objectives: Record<Id, number>;
  startedTick?: number;
  expiresTick?: number;
  /** Cats that wait for this quest, by the part they play in it. */
  bindings: Record<string, Id>;
  /** Answers that counted, by dialog node. */
  choices: Record<Id, string>;
  /** Facts that counted. Older ones are covered by `processedThrough`. */
  processedEventIds: Id[];
}

export interface GroundItem {
  item: PreyItem;
  pos: Position;
}
/** A picked herb spot. It leaves the list once a new bundle has grown. */
export interface SpotState {
  id: Id;
  /** First dawn that may bring the next bundle. */
  readyDay: number;
}
export interface ZoneState {
  population: number;
  visited: boolean;
  prey: PreyActor[];
  ground: GroundItem[];
  spots: SpotState[];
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
  /** Quest shown while playing. Without a choice it is the story. */
  pinnedQuest?: Id;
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
/** A hunter's part in the supply of one day. */
export interface Duty {
  npc: Id;
  shift: Shift;
  /** Portions this hunter brings home. Settled on departure, a missing hunter brings none. */
  share: number;
  departed: boolean;
}
/** What one cat of the clan needs today. */
export interface Demand {
  /** Its only portion of the day. Absent while the cat is hungry. */
  meal?: { tick: number; itemId: Id };
}
/**
 * Portions of the running day. In the pile are `opening` and `incoming` less
 * `eaten` and what spoiled there. Everything else never was in the pile.
 */
export interface DailyLedger {
  opening: number;
  incoming: Record<PreySource, number>;
  eaten: { clan: number; player: number };
  /** Straight from the bag, to a hungry cat or into the player's own mouth. */
  direct: { clan: number; player: number };
  spoiled: { pile: number; bag: number; ground: number };
  /** What the hunters could not bring because the pile was full. */
  refused: number;
  /** Reputation at dawn. */
  reputation: number;
  /** The player ate although cats in need went short. Costs reputation once a day. */
  breach: boolean;
  /** How often help for a single cat has raised the reputation. */
  helped: number;
}
export interface ScheduleState {
  due: Scheduled[];
  lastBoundary: number;
  departures: Duty[];
  needs: Record<Id, Demand>;
  /** Day of the last emergency hunt and of the last ration, for their waiting times. */
  emergencyDay?: number;
  lastRationDay?: number;
  daily: DailyLedger;
}
/** A finished day. Kept for the report and for looking back. */
export interface DailyReport extends Omit<DailyLedger, 'reputation' | 'breach' | 'helped'> {
  day: number;
  closing: number;
  cats: number;
  fed: number;
  reputationChange: number;
}
/** The last twenty days, oldest first. */
export const MAX_REPORTS = 20;
export interface Achievement {
  id: Id;
  day: number;
}
export interface ChronicleState {
  reports: DailyReport[];
  /** In the order in which they were earned. */
  achievements: Achievement[];
}
export interface TutorialState {
  stage: TutorialId | 'done';
  clockHeld: boolean;
  /** Jumps of the first hunt that caught nothing. */
  misses: number;
  /** Active step from which the prey of a lesson may come again. */
  preyAtStep: number;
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
  chronicle: ChronicleState;
  settings: GameplaySettings;
  checkpoint: CheckpointState;
}

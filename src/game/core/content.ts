import type { Id } from './ids.ts';
import type {
  Appearance,
  ClanId,
  ForeignClan,
  Herb,
  PreyKind,
  Role,
  Skill,
  Vec2,
  Weather,
  ZoneId,
} from './state.ts';

export type ActivityWindow = 'always' | 'day' | 'twilight' | 'rainOrEvening';

export interface ZoneDef {
  id: ZoneId;
  labelKey: string;
  width: number;
  height: number;
  preyCap: number;
  edges: ZoneId[];
  /** Offline bundle that carries this zone. */
  packId: Id;
  map: ZoneMap;
  /** Strip of another clan along one edge of the map. */
  foreign?: Area & { clan: ForeignClan };
  /** Fingerprint of everything that affects movement. Changes only on purpose. */
  navHash: string;
}
export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** Authored layers, row by row. Collision, cover, water and nav are compiled from them. */
export interface ZoneMap {
  /** Index into `GROUNDS`. */
  ground: Uint8Array;
  /** Index into `DETAILS`. */
  detail: Uint8Array;
}

export const SIDES = ['north', 'east', 'south', 'west'] as const;
export type Side = (typeof SIDES)[number];
/** One end of a passage. The other end is the portal named `to`. */
export interface PortalDef {
  id: Id;
  zone: ZoneId;
  to: Id;
  side: Side;
  /** First tile of the opening, counted along its side. */
  offset: number;
  width: number;
}

export interface Place extends Vec2 {
  id: Id;
  zone: ZoneId;
}
/** Places that food, water and healing depend on. */
export const PILE = 'pile';
export const WATER = 'water';
export const HEALER_DEN = 'healerDen';
/** Here the clan comes together. */
export const HIGH_ROCK = 'highRock';
export const POI_ICONS = [
  'rock',
  'den',
  'pile',
  'water',
  'training',
  'stump',
  'tree',
  'fern',
  'log',
  'feather',
  'herb',
  'reeds',
  'gravel',
  'gorse',
  'hill',
  'fox',
  'root',
  'marsh',
] as const;
export interface PoiDef extends Place {
  labelKey: string;
  textKey: string;
  icon: (typeof POI_ICONS)[number];
}
export type SocketTag =
  | 'sleep'
  | 'waypoint'
  | 'lesson'
  | 'retreat'
  | 'trace'
  | 'quest'
  | 'gate'
  | 'lure'
  | 'seat'
  | 'moss'
  | 'feather'
  | 'ball';
/** A spot that quests and routines refer to. Shares its IDs with the POIs. */
export interface SocketDef extends Place {
  tag: SocketTag;
}
export interface MarkerDef extends Place {
  clan: ForeignClan;
}
export interface HerbSpotDef extends Place {
  herb: Herb;
}
export type SpawnTag = PreyKind | 'patrol' | 'fox' | 'badger';
export interface SpawnDef extends Place {
  /** Owner of the ground it stands on. */
  clan: ClanId;
  tags: SpawnTag[];
}
export interface PreyDef {
  id: PreyKind;
  labelKey: string;
  portions: number;
  radius: number;
  fleeSpeed: number;
  habitats: ZoneId[];
  window: ActivityWindow;
  /** Seldom seen in the season of bare leaves. */
  rareInWinter: boolean;
  /** Stays hidden while snow falls. */
  hidesFromSnow: boolean;
  /** Once it flees it is out of reach for every paw. */
  canFly: boolean;
}
/** What a cat does where it stays. One that sleeps notices nobody. */
export const HABITS = ['idle', 'sit', 'groom', 'sleep'] as const;
export type Habit = (typeof HABITS)[number];
/** Listed by rank. The warriors of the clan take turns hunting in this order. */
export interface NpcDef {
  id: Id;
  nameKey: string;
  /** Rank in words, as shown beside the name. */
  roleKey: string;
  role: Role;
  clan: ClanId;
  look: Appearance;
  mentorOf: Id[];
  /** Sleeping place. */
  nest: Id;
  /** Where this cat spends the day while nothing calls it away. */
  post: Id;
  habit: Habit;
  /** Its place when the clan comes together. The others stay where they are. */
  seat?: Id;
}
/** A cat of another clan. It is met only where a quest or an event brings it. */
export type StrangerDef = Pick<NpcDef, 'id' | 'nameKey' | 'roleKey' | 'role' | 'clan' | 'look'>;
/** A meeting with such a cat. */
export interface EncounterDef {
  id: Id;
  npc: Id;
  /** Where the cat waits. */
  socket: Id;
  /** The question that decides how it ends. */
  node: Id;
  /** Answers that lead to each end. */
  outcomes: Record<Id, Id[]>;
}

/** When a line fits. Everything named must hold. */
export interface Occasion {
  /** Dialog node of a decision that is still ahead, or already made. */
  before?: Id;
  after?: Id;
  fromDay?: number;
  untilDay?: number;
  /** Minutes of the day, the second one not included. */
  from?: number;
  until?: number;
  weather?: Weather[];
  /** Achievement that the player has earned. */
  earned?: Id;
  stock?: 'critical' | 'good';
  herbs?: 'low';
  borders?: 'weak';
  /** The player is hurt or hungry. */
  player?: 'hurt' | 'hungry';
  /** This cat has not eaten today, and the player carries prey. */
  canShare?: true;
  /** What this cat remembers from the last days. */
  remembers?: Id;
}
/** The first group with a fitting line speaks. Lines without one belong to a quest. */
export const LINE_TIERS = ['now', 'memory', 'moment', 'always'] as const;
export type LineTier = (typeof LINE_TIERS)[number];
export interface DialogOption {
  id: Id;
  labelKey: string;
  /** Node that follows. Without one the talk is over. */
  next?: Id;
  /** Offers this cat a portion from the pile. A cat that has eaten today only thanks. */
  deed?: 'offerMeal';
  /** Follows instead if the cat has already eaten. */
  whenFed?: Id;
  /** Shown, but nobody can choose it. The text tells why. */
  closedKey?: string;
}
export interface DialogNode {
  id: Id;
  speaker: Id;
  /** Up to three short pages, in a ceremony six with everything that follows. */
  pages: string[];
  ceremony?: boolean;
  /** Shows the player with name and rank. */
  card?: 'name';
  /** Two to four answers, only where the player decides. */
  options?: DialogOption[];
  /** What is said right after it when nothing has to be decided. */
  next?: Id;
  tier?: LineTier;
  when?: Occasion;
}

export type Proof =
  /** The ball of the quest has been caught up with, or with `isJump` pounced on. */
  | { kind: 'play'; isJump: boolean }
  | { kind: 'visit'; zone: ZoneId; socket?: Id }
  | { kind: 'talk'; npc: Id }
  | { kind: 'follow'; npc: Id; zone: ZoneId }
  | { kind: 'scent' }
  | { kind: 'crouch'; activeMs: number }
  | { kind: 'catch'; prey: PreyKind[] }
  | { kind: 'deposit'; actor: 'player' | 'party'; destination: Id; freshSinceStart: boolean }
  /** A meal for one of these cats, whether it is still hungry or not. */
  | { kind: 'offer'; npcs: Id[] }
  | { kind: 'consume' }
  | { kind: 'drink' }
  | { kind: 'mark'; allowed: Id[]; allowFresh: boolean }
  | { kind: 'inspect'; socket: Id; scentMs: number }
  | { kind: 'encounter'; encounter: Id; outcome: Id }
  | { kind: 'choice'; node: Id; option: Id }
  | { kind: 'sleep' };

export interface Objective {
  id: Id;
  labelKey: string;
  proof: Proof;
  target: number;
  count: 'once' | 'distinctTarget' | 'portions' | 'duration' | 'hits';
  since: 'questStart' | 'stepStart';
  /** Holds nothing up. Once reached it stays open until the quest is over. */
  isOptional?: true;
  /** Follows at once when it is met, even if an earlier step is still open. */
  success?: Effect[];
}
export type Effect =
  | { kind: 'checkpoint' }
  | { kind: 'xp'; skill: Skill; amount: number }
  | { kind: 'reputation'; amount: number }
  | { kind: 'bond'; npc: Id; amount: number }
  | { kind: 'unlock'; quest: Id };
/**
 * What the player learns to use one after another. Until its lesson the display leaves it out,
 * so that nobody meets everything at once. Nothing of it is ever forbidden.
 */
export const FEATURES = [
  ...(['move', 'sneak', 'act', 'interact', 'sprint', 'scent', 'cycle'] as const),
  /** Health, stamina, hunger and energy. */
  'needs',
  /** Clock, map, bag and supplies. */
  'clan',
] as const;
export type Feature = (typeof FEATURES)[number];
/** What cats say about the quest at this point, by cat. */
export type QuestLines = Record<Id, Id>;
export interface Step {
  id: Id;
  hintKey: string;
  /** Instead of the hint on a touch screen, where the controls differ. */
  touchHintKey?: string;
  /** Instead of both for players who have to hold the key or the button to sneak. */
  holdHintKey?: string;
  touchHoldHintKey?: string;
  mode: 'all' | 'any' | 'ordered';
  objectives: Objective[];
  /** Whoever has already met this later objective needs no more practice. */
  endsWith?: Id;
  /** From here on the display shows these. The first one is what the step is about. */
  teaches?: readonly Feature[];
  lines: QuestLines;
  /** This cat walks ahead to another zone and waits whenever the player falls behind. */
  guide?: { npc: Id; zone: ZoneId };
  /** These cats of the quest go with the player. */
  companions?: Id[];
  /** Where cats of the quest wait meanwhile, by cat. The others wait at their post. */
  stations?: Record<Id, Id>;
  success: Effect[];
  /** Missing on the last step. */
  next?: Id;
}
export interface QuestDef {
  id: Id;
  titleKey: string;
  giver: Id;
  requires: Id[];
  /** Cats that wait for the player until the report, by the part they play. */
  binds: Record<string, Id>;
  /** Prey that comes back for as long as the quest needs it, and the stops of its round. */
  prey?: { kind: PreyKind; way: Id[] };
  /** Places of a ball of moss. Every hit sends it on to the next one, and the last one stays. */
  ball?: Id[];
  /** Complete, but some of its rules come later. Until then it is offered and cannot begin. */
  isAhead?: true;
  steps: Step[];
  /** Ends the quest once every step is done. Without one it ends with its last step. */
  report?: { npc: Id; node: Id; hintKey: string; labelKey: string; lines: QuestLines };
  rewards: Effect[];
}
/** Earned once and for show. The rule for each is part of the game. */
export interface AchievementDef {
  id: Id;
  titleKey: string;
  textKey: string;
}

export interface ContentPack {
  /** Rises whenever released definitions change. */
  version: number;
  zones: ZoneDef[];
  prey: PreyDef[];
  npcs: NpcDef[];
  strangers: StrangerDef[];
  quests: QuestDef[];
  portals: PortalDef[];
  pois: PoiDef[];
  sockets: SocketDef[];
  markers: MarkerDef[];
  herbSpots: HerbSpotDef[];
  spawns: SpawnDef[];
  encounters: EncounterDef[];
  achievements: AchievementDef[];
  dialogs: DialogNode[];
  texts: Readonly<Record<string, string>>;
}

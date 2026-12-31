import type { Id } from './ids.ts';
import type { ClanId, ForeignClan, Herb, PreyKind, Role, Skill, Vec2, ZoneId } from './state.ts';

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
/** Places that food and healing depend on. */
export const PILE = 'pile';
export const HEALER_DEN = 'healerDen';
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
  | 'feather';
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
}
/** Listed by rank. The warriors of the clan take turns hunting in this order. */
export interface NpcDef {
  id: Id;
  nameKey: string;
  role: Role;
  clan: ClanId;
  mentorOf: Id[];
  /** Sleeping place, where a new game finds this cat. */
  nest: Id;
}

export type Proof =
  | { kind: 'move'; activeMs: number }
  | { kind: 'visit'; zone: ZoneId; socket?: Id }
  | { kind: 'talk'; npc: Id }
  | { kind: 'follow'; npc: Id; zone: ZoneId }
  | { kind: 'scent' }
  | { kind: 'crouch'; activeMs: number }
  | { kind: 'catch'; prey: PreyKind[] }
  | { kind: 'deposit'; actor: 'player' | 'party'; destination: Id; freshSinceStart: boolean }
  | { kind: 'consume' }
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
}
export type Effect =
  | { kind: 'checkpoint' }
  | { kind: 'xp'; skill: Skill; amount: number }
  | { kind: 'reputation'; amount: number }
  | { kind: 'bond'; npc: Id; amount: number }
  | { kind: 'unlock'; quest: Id };
export interface Step {
  id: Id;
  hintKey: string;
  mode: 'all' | 'any' | 'ordered';
  objectives: Objective[];
  success: Effect[];
  /** Missing on the last step. */
  next?: Id;
}
export interface QuestDef {
  id: Id;
  titleKey: string;
  giver: Id;
  requires: Id[];
  steps: Step[];
}

/** Encounters are listed by ID until their package owns them. */
export interface ContentPack {
  /** Rises whenever released definitions change. */
  version: number;
  zones: ZoneDef[];
  prey: PreyDef[];
  npcs: NpcDef[];
  quests: QuestDef[];
  portals: PortalDef[];
  pois: PoiDef[];
  sockets: SocketDef[];
  markers: MarkerDef[];
  herbSpots: HerbSpotDef[];
  spawns: SpawnDef[];
  encounters: Id[];
  dialogNodes: Record<Id, Id[]>;
  texts: Readonly<Record<string, string>>;
}

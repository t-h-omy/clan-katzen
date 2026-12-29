import type { Id } from './ids.ts';
import type { PreyKind, Skill, ZoneId } from './state.ts';

export type ActivityWindow = 'always' | 'day' | 'twilight' | 'rainOrEvening';

export interface ZoneDef {
  id: ZoneId;
  labelKey: string;
  width: number;
  height: number;
  preyCap: number;
  edges: ZoneId[];
}
export interface PreyDef {
  id: PreyKind;
  labelKey: string;
  portions: number;
  radius: number;
  fleeSpeed: number;
  habitats: ZoneId[];
  window: ActivityWindow;
}
export interface NpcDef {
  id: Id;
  nameKey: string;
  role: string;
  mentorOf: Id[];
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

/** Sockets, markers and encounters are listed by ID until their packages own them. */
export interface ContentPack {
  /** Rises whenever released definitions change. */
  version: number;
  zones: ZoneDef[];
  prey: PreyDef[];
  npcs: NpcDef[];
  quests: QuestDef[];
  sockets: Id[];
  markers: Id[];
  encounters: Id[];
  dialogNodes: Record<Id, Id[]>;
  texts: Readonly<Record<string, string>>;
}

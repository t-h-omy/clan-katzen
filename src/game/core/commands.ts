import type { Id } from './ids.ts';
import type {
  GameplaySettings,
  Herb,
  MapTarget,
  PreyKind,
  QuestStatus,
  SaveReason,
  Skill,
  Vec2,
  ZoneId,
} from './state.ts';

export type Command =
  | { type: 'MoveInput'; vector: Vec2 }
  | { type: 'SetSprint'; on: boolean }
  | { type: 'SetCrouch'; on: boolean }
  | { type: 'ToggleScent' }
  | { type: 'AttackOrPounce'; direction: Vec2 }
  | { type: 'Dodge'; direction: Vec2 }
  | { type: 'Interact'; target: Id; verb: string }
  | { type: 'Mark'; marker: Id }
  | { type: 'Track'; target: MapTarget | undefined }
  | { type: 'Drink' }
  | { type: 'Collect'; item: Id };

/**
 * Full sleep to dawn, a two-hour nap, rest until a gathering begins, or the evening of a
 * training day, for which the cat only waits.
 */
export const REST_MODES = ['night', 'nap', 'gathering', 'evening'] as const;
export type RestMode = (typeof REST_MODES)[number];

export type ModalCommand =
  /** Ends a talk without a decision, once its last page has been shown. */
  | { type: 'Talk'; npc: Id; node: Id }
  | { type: 'ChooseDialog'; node: Id; choice: Id }
  | { type: 'AcceptQuest'; offer: Id }
  | { type: 'Report'; instance: Id }
  | { type: 'DepositPrey'; items: Id[] }
  | { type: 'EatPortion'; item: Id; confirmed: boolean }
  | { type: 'Drop'; item: Id }
  /** One portion from the bag for a cat in reach. */
  | { type: 'Give'; target: Id; item: Id }
  | { type: 'DeliverHerb'; items: Id[] }
  /** The healer's own reserve for a cat that has nothing else. */
  | { type: 'TakeRation' }
  | { type: 'Sleep'; mode: RestMode }
  | { type: 'Track'; target: MapTarget | undefined }
  /** Shows the way to this quest instead of one to a chosen place. */
  | { type: 'Pin'; quest: Id }
  | { type: 'SetGameplay'; options: GameplaySettings }
  | { type: 'Save' };

export interface Envelope {
  generation: number;
  step: number;
  seq: number;
  command: Command;
}
export interface ModalEnvelope {
  generation: number;
  lease: Id;
  expectedRevision: number;
  seq: number;
  command: ModalCommand;
}

/** Owners are `player`, `pile`, `ground` or the ID of a cat. */
export interface Transfer {
  itemId: Id;
  portions: number;
  source: Id;
  destination: Id;
}
export type StockCause =
  'delivery' | 'hunt' | 'emergency' | 'clanMeal' | 'ownMeal' | 'gift' | 'spoilage';
export interface Payloads {
  moved: { distance: number };
  scentChanged: { on: boolean };
  /** The first thing that the nose has found since it began. */
  smelled: { source: Id };
  preyCaught: { preyId: Id; itemId: Id; kind: PreyKind; portions: number };
  missed: { attackId: Id };
  /** A jump has ended on the ball of moss. */
  ballCaught: { attackId: Id };
  /** Paws have sent it from one of its places to the next one. */
  ballRolled: { from: Id; to: Id };
  /** `origin` is the first ID of the catch, which every split and transfer keeps. */
  preyDeposited: Transfer & { caughtAtTick: number; origin: Id };
  preyDropped: Transfer;
  preyCollected: Transfer;
  consumed: Transfer;
  /** What the water gave back. It refreshes only once in a while. */
  drank: { stamina: number };
  handedOver: Transfer;
  preySpoiled: { pile: number; bag: number; ground: number };
  /** Portions in the pile before and after one change. */
  stockChanged: { before: number; after: number; cause: StockCause };
  /** The one meal of this cat today. */
  fed: { npc: Id; itemId: Id };
  /** Asked whether it is hungry. The portion is missing if the cat had already eaten. */
  mealOffered: { npc: Id; itemId?: Id };
  /** A hint, never a duty. `forecast` is what the next common meal is expected to leave. */
  supplyLow: { stock: number; forecast: number };
  /** Decided at dawn, the hunters return at 09:30. */
  emergencyStarted: { day: number };
  rationTaken: { day: number };
  reputationChanged: { before: number; after: number; cause: 'ateFirst' | 'helped' | 'quest' };
  bondChanged: { npc: Id; before: number; after: number };
  /** Total experience before and after. */
  xpGained: { skill: Skill; before: number; after: number };
  herbPicked: { spot: Id; kind: Herb };
  herbsDelivered: { items: Id[]; before: number; after: number };
  treated: { npc: Id; method: 'herb' | 'rest' };
  markerRefreshed: { markerId: Id; before: number; after: number };
  choiceMade: { nodeId: Id; choiceId: Id; instanceId: Id };
  npcTalked: { npcId: Id; nodeId: Id };
  placeFound: { place: Id };
  trackingChanged: { target: MapTarget | undefined };
  zoneEntered: { zone: ZoneId; portalId: Id };
  objectiveMet: { instanceId: Id; objectiveId: Id };
  questChanged: { instanceId: Id; status: QuestStatus };
  /** The state right after this fact should be saved. */
  checkpointRequested: { reason: SaveReason };
  achievementUnlocked: { id: Id };
  dayOpened: { day: number };
  needWarning: { stat: 'hunger' | 'energy'; threshold: number };
  settingsChanged: { options: GameplaySettings };
}
export type FactType = keyof Payloads;
export interface Fact<K extends FactType> {
  eventId: Id;
  tick: number;
  step: number;
  type: K;
  actor: Id;
  payload: Payloads[K];
}
export type DomainFact = { [K in FactType]: Fact<K> }[FactType];

/** What a rule reports. The coordinator adds ID and time. */
export type FactDraft = { [K in FactType]: Pick<Fact<K>, 'type' | 'actor' | 'payload'> }[FactType];

export type Rejection =
  | 'staleSession'
  | 'staleStep'
  | 'staleRevision'
  | 'staleSequence'
  | 'notTopLease'
  | 'paused'
  | 'disposed'
  | 'saving'
  | 'illegal';
/** An applied command lists the facts it caused, once, for feedback. */
export type Outcome =
  { status: 'applied'; facts: readonly DomainFact[] } | { status: 'rejected'; reason: Rejection };
export interface Receipt {
  generation: number;
  seq: number;
  status: 'queued' | Rejection;
}

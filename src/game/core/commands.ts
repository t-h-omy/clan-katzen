import type { Id } from './ids.ts';
import type {
  GameplaySettings,
  Herb,
  MapTarget,
  PreyKind,
  QuestStatus,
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

/** Full sleep to dawn, a two-hour nap, or rest until a gathering begins. */
export const REST_MODES = ['night', 'nap', 'gathering'] as const;
export type RestMode = (typeof REST_MODES)[number];

export type ModalCommand =
  | { type: 'ChooseDialog'; node: Id; choice: Id }
  | { type: 'AcceptQuest'; offer: Id }
  | { type: 'Report'; instance: Id }
  | { type: 'DepositPrey'; items: Id[] }
  | { type: 'EatPortion'; item: Id; confirmed: boolean }
  | { type: 'Drop'; item: Id }
  | { type: 'Sleep'; mode: RestMode }
  | { type: 'Track'; target: MapTarget | undefined }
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

export interface Transfer {
  itemId: Id;
  portions: number;
  source: Id;
  destination: Id;
}
export interface Payloads {
  moved: { distance: number };
  scentChanged: { on: boolean };
  preyCaught: { preyId: Id; itemId: Id; kind: PreyKind; portions: number };
  missed: { attackId: Id };
  preyDeposited: Transfer & { caughtAtTick: number; origin: Id };
  consumed: Transfer;
  herbPicked: { spot: Id; kind: Herb };
  markerRefreshed: { markerId: Id; before: number; after: number };
  choiceMade: { nodeId: Id; choiceId: Id; instanceId: Id };
  npcTalked: { npcId: Id; nodeId: Id };
  placeFound: { place: Id };
  trackingChanged: { target: MapTarget | undefined };
  zoneEntered: { zone: ZoneId; portalId: Id };
  questChanged: { instanceId: Id; status: QuestStatus };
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

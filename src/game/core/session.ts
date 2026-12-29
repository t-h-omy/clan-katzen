import type { Calendar } from './clock.ts';
import type {
  DomainFact,
  Envelope,
  ModalEnvelope,
  Outcome,
  Receipt,
  Rejection,
} from './commands.ts';
import type { LeaseChange, PauseReason } from './leases.ts';
import type { GameState, SaveReason, Weather } from './state.ts';

/** Same object until one of its values changes. */
export interface HudView extends Calendar {
  weather: Weather;
  name: string;
  hp: number;
  stamina: number;
  hunger: number;
  energy: number;
  dead: boolean;
  paused: boolean;
  pauseReasons: readonly PauseReason[];
}
/** The game stands still from a successful capture until its receipt. */
export type Capture =
  { ok: true; operation: number; state: GameState } | { ok: false; reason: Rejection };
export interface BarrierReceipt {
  generation: number;
  operation: number;
  committed: boolean;
}
export interface ReadonlyFrame {
  state: Readonly<GameState>;
  facts: readonly DomainFact[];
  /** False while paused, dead or disposed. */
  advanced: boolean;
}
export interface Session {
  readonly generation: number;
  /** Rises with every step and transaction. Modal commands must quote it. */
  readonly revision: number;
  setLease(change: LeaseChange): boolean;
  enqueue(input: Envelope): Receipt;
  step(): ReadonlyFrame;
  transact(intent: ModalEnvelope): Outcome;
  view(): HudView;
  subscribe(onChange: () => void): () => void;
  snapshot(): GameState;
  /** Copies the state for saving and holds the game. Input is kept, not run. */
  capture(reasons: readonly SaveReason[]): Capture;
  /** False for a receipt of another session or write. */
  settleWrite(receipt: BarrierReceipt): boolean;
  dispose(): void;
}

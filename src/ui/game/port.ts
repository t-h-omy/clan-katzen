import type { RestMode } from '../../game/core/commands.ts';
import type { ContentPack } from '../../game/core/content.ts';
import type { Id } from '../../game/core/ids.ts';
import type { HudView } from '../../game/core/session.ts';
import type { Appearance, GameState, MapTarget, Vec2, ZoneId } from '../../game/core/state.ts';
import type { Action } from '../bindings.ts';
import type { Problem } from '../ports.ts';

/** What the game screen needs from the running game. */

export type Panel = 'pause' | 'settings' | 'map' | 'place' | 'rest';
export type Atlas = Pick<ContentPack, 'zones' | 'portals' | 'pois'>;
export type Goal = MapTarget;

/** What a rest would bring now, or why it is not possible. */
export type RestAnswer =
  | { ok: false; reason: 'unsafe' | 'tooEarly' | 'lesson' }
  | {
      ok: true;
      /** Time of waking up. */
      day: number;
      minuteOfDay: number;
      /** On waking up, rounded as in the HUD. */
      energy: number;
      /** Hunger would cost health, or the cat would not wake up. */
      danger: 'starving' | 'fatal' | undefined;
      /** The cat would sleep through a gathering. */
      missesMeeting: boolean;
    };
export interface RestChoices extends Record<RestMode, RestAnswer> {
  /** Den where the player may lie down. */
  place: Id;
}
/** What the last rest did. */
export interface WakeReport {
  mode: RestMode;
  day: number;
  minuteOfDay: number;
  /** Only values that differ. Rounded as in the HUD. */
  changes: readonly { stat: 'hp' | 'hunger' | 'energy'; before: number; after: number }[];
  /** Hunger on waking up, by its warning thresholds. */
  hunger: 'hungry' | 'veryHungry' | undefined;
  /** The rest crossed 06:00 and a new day began. */
  newDay: boolean;
}

/** Same object until one of its values changes. Every value compares by identity. */
export interface PlayView {
  /** Top panel. Those below it stay open. */
  panel: Panel | undefined;
  /** The page lost its focus and nothing else covers the game. */
  away: boolean;
  zone: ZoneId;
  /** Tile the player stands on. */
  x: number;
  y: number;
  /** Eighths of a turn from north, clockwise. */
  facing: number;
  maxStamina: number;
  /** Pieces of prey carried. */
  bag: number;
  /** Portions. */
  pile: number;
  /** Place that would answer now, and how many are in reach. */
  target: Id | undefined;
  targets: number;
  /** Zone behind the passage that does not let the player through. */
  blocked: ZoneId | undefined;
  /** Presses in a row on places that are not discovered yet. A new goal, zone or find ends it. */
  unknownPresses: number;
  found: Id | undefined;
  warning: readonly { stat: 'hunger' | 'energy'; threshold: number; eventId: Id }[] | undefined;
  zones: GameState['world']['zones'];
  discoveries: readonly Id[];
  goal: Goal | undefined;
  /** Zone behind the next passage of the route. Undefined within the goal's zone. */
  via: ZoneId | undefined;
  /** Passages still ahead on the route. */
  way: readonly Id[];
  /** Eighths of a turn from north, clockwise, and tiles as the crow flies. */
  bearing: number;
  distance: number;
  sprint: boolean;
  sneak: boolean;
  /** The last input came from a finger. */
  touch: boolean;
  save: 'idle' | 'pending' | 'saving' | 'saved' | 'unsaved';
  problem: Problem | undefined;
  canSave: boolean;
  /** Report of the last rest, kept until the next one. */
  wake: WakeReport | undefined;
}

/** The last save, as the way back after death. */
export interface Checkpoint {
  /** Rises with every save in the slot, also from another tab. */
  revision: number;
  day: number;
  minuteOfDay: number;
  zone: ZoneId;
  /** Active play since then. Sleep takes none. Undefined if another tab has saved. */
  lostMs: number | undefined;
}

export interface Play {
  readonly look: Appearance;
  readonly atlas: Atlas;
  view: () => PlayView;
  vitals: () => HudView;
  subscribe: (onChange: () => void) => () => void;
  /** A source is one key or one finger. */
  press(source: string, action: Action): void;
  /** A finger takes the stick. Both answer false when it does not hold the stick. */
  grip(source: string, vector: Vec2): boolean;
  steer(source: string, vector: Vec2): boolean;
  release(source: string): void;
  open(panel: Panel): void;
  /** Does nothing unless this panel is on top. */
  close(panel: Panel): void;
  resume: () => void;
  isOpen(zone: ZoneId): boolean;
  /** False for a goal that the map does not offer or where no way leads. */
  setGoal(goal: Goal | undefined): boolean;
  /** Read while the place panel is open. The game stands still then. */
  restOptions(): RestChoices;
  /** Rests from the open place panel. False when that is not possible now. */
  rest(mode: RestMode): boolean;
  save(): Promise<void>;
  /** Reads the last save again. Undefined if it cannot be loaded as it is. */
  checkpoint(): Promise<Checkpoint | undefined>;
  /** Writes the running game into a file. */
  exportNow(): Promise<Problem | undefined>;
  hasUnsaved(): boolean;
}

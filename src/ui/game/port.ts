import type { ContentPack } from '../../game/core/content.ts';
import type { Id } from '../../game/core/ids.ts';
import type { HudView } from '../../game/core/session.ts';
import type { Appearance, GameState, MapTarget, Vec2, ZoneId } from '../../game/core/state.ts';
import type { Action } from '../bindings.ts';
import type { Problem } from '../ports.ts';

/** What the game screen needs from the running game. */

export type Panel = 'pause' | 'settings' | 'map' | 'place';
export type Atlas = Pick<ContentPack, 'zones' | 'portals' | 'pois'>;
export type Goal = MapTarget;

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
}

export interface Play {
  readonly look: Appearance;
  readonly atlas: Atlas;
  view: () => PlayView;
  vitals: () => HudView;
  subscribe: (onChange: () => void) => () => void;
  /** A source is one key or one finger. */
  press(source: string, action: Action): void;
  steer(source: string, vector: Vec2): void;
  release(source: string): void;
  open(panel: Panel): void;
  /** Does nothing unless this panel is on top. */
  close(panel: Panel): void;
  resume: () => void;
  isOpen(zone: ZoneId): boolean;
  /** False when no way leads there. */
  setGoal(goal: Goal | undefined): boolean;
  save(): Promise<void>;
  /** Writes the running game into a file. */
  exportNow(): Promise<Problem | undefined>;
  hasUnsaved(): boolean;
}

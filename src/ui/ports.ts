import { createContext } from 'react';
import type { SaveEnvelope, SaveProblem, SlotId, StorageProblem } from '../game/core/save.ts';
import type { Volumes } from '../game/core/sound.ts';
import type { Appearance, Herb, PreyKind } from '../game/core/state.ts';
import type { Bindings } from './bindings.ts';

/** What the screens need from the app. The app connects storage and painting. */

export type Problem = SaveProblem | StorageProblem | 'occupied' | 'empty';
export type SlotCard = { slotId: SlotId; revision: number } & (
  { status: 'ready' | 'previous'; envelope: SaveEnvelope } | { status: 'empty' | SlotTrouble }
);
type SlotTrouble = 'older' | 'newer' | 'lost';

export type SlotList =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; cards: readonly SlotCard[]; last: SlotCard | undefined };

/** Resolves with the problem or, on success, with undefined. */
export type Attempt = Promise<Problem | undefined>;
export interface SlotActions {
  importFile(
    card: SlotCard,
    file: File,
    consent: { overwrite: boolean; migrate: boolean },
  ): Attempt;
  exportSlot(card: SlotCard): Attempt;
  remove(card: SlotCard): Attempt;
  migrate(card: SlotCard): Attempt;
}

export const SCALES = [85, 100, 125, 150] as const;
export const ZOOMS = [0.85, 1, 1.2] as const;
export const HOLDS = ['hold', 'toggle'] as const;
export const MOTIONS = ['system', 'full', 'reduced'] as const;
/** At most so many points of every scent trail. */
export const TRAILS = [4, 6, 8] as const;
export interface Preferences {
  scale: (typeof SCALES)[number];
  motion: (typeof MOTIONS)[number];
  contrast: boolean;
  outline: boolean;
  introSeen: boolean;
  zoom: (typeof ZOOMS)[number];
  minimap: boolean;
  trail: (typeof TRAILS)[number];
  /** New achievements show up in the game. */
  awards: boolean;
  /** The banner with the task takes a single line. */
  taskFolded: boolean;
  sprint: (typeof HOLDS)[number];
  sneak: (typeof HOLDS)[number];
  volumes: Volumes;
  bindings: Bindings;
}

export const POSES = ['idle', 'walk', 'crouch'] as const;
export const VIEWS = ['south', 'east', 'north', 'west'] as const;
export interface CatView {
  pose: (typeof POSES)[number];
  direction: (typeof VIEWS)[number];
}
export interface CatArt {
  cat(
    canvas: HTMLCanvasElement,
    look: Appearance,
    view: CatView & { timeMs: number; rim: boolean },
  ): void;
  portrait(canvas: HTMLCanvasElement, look: Appearance, isYoung: boolean): void;
  /** Prey or a herb, the same picture as in the world. Old prey is pale. */
  thing(canvas: HTMLCanvasElement, kind: PreyKind | Herb, isOld: boolean): void;
  /** CSS background of a color choice. */
  fur(color: Appearance['baseColor']): string;
  eye(color: Appearance['leftEye']): string;
  /** Follows the only frame loop. Returns the way to stop. */
  onFrame(listener: (nowMs: number) => void): () => void;
  /** False when motion is reduced. */
  animated: boolean;
  outline: boolean;
}
export const CatArtContext = createContext<CatArt | undefined>(undefined);

export interface SoundAccess {
  /** The browser has refused to play. Another press may help. */
  isFailed: boolean;
  retry: () => void;
}
export const SoundContext = createContext<SoundAccess | undefined>(undefined);

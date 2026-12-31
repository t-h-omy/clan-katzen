import type { ZoneDef } from './content.ts';
import type { Appearance, Gait, Herb, PreyKind, Vec2 } from './state.ts';

/** Port between the app host and a canvas renderer. */
export interface Stage {
  /** Resolves once canvas, textures and frame loop are gone. */
  close(): Promise<void>;
  /** Shows the world as described, or the title picture without a frame. */
  draw(frame: SceneFrame | undefined): void;
  /** Tile position under a point of the page. Undefined while no world is shown. */
  toWorld(clientX: number, clientY: number): Vec2 | undefined;
}

/** What a cat does while it holds still. */
export type Rest = 'sit' | 'groom' | 'sleep' | 'eat';
export interface SceneCat {
  id: string;
  look: Appearance;
  pos: Vec2;
  facing: Vec2;
  gait: Gait;
  /** False while the cat holds still, although it may crouch. */
  moving: boolean;
  /** Without it a cat that holds still just stands. */
  rest?: Rest | undefined;
  /** A kit. Smaller, with a big head. */
  young?: boolean;
  /** The quest goes on with this cat. */
  isSought?: boolean;
}
/** Prey that lies on the ground or a herb to gather. */
export interface SceneThing {
  id: string;
  kind: PreyKind | Herb;
  pos: Vec2;
  /** Spoils at the next dawn, so it looks pale. */
  isOld: boolean;
}
/** Everything visible at one moment. Positions are already interpolated. */
export interface SceneFrame {
  nowMs: number;
  zone: ZoneDef;
  /** The camera follows the first one. */
  cats: readonly SceneCat[];
  things: readonly SceneThing[];
  zoom: number;
  /** Without it the camera neither glides nor looks ahead. */
  motion: boolean;
  /** Bright line around the first cat. */
  outline: boolean;
  /** What would answer to the interaction. */
  target: Vec2 | undefined;
  waypoint: Vec2 | undefined;
  /**
   * Those who talk with each other, and the share of the screen that lies above their words.
   * There the camera shows them, although the player may stand elsewhere.
   */
  focus: { cats: readonly Vec2[]; room: number } | undefined;
}

/** `onFrame` receives a monotonic timestamp in ms. The stage owns the only frame loop. */
export type OpenStage = (
  parent: HTMLElementLike,
  onFrame: (nowMs: number) => void,
) => Promise<Stage>;

/** Structural stand-in, because core compiles without DOM types. */
export interface HTMLElementLike {
  readonly clientWidth: number;
  readonly clientHeight: number;
}

import type { ZoneDef } from './content.ts';
import type { Appearance, Gait, Vec2 } from './state.ts';

/** Port between the app host and a canvas renderer. */
export interface Stage {
  /** Resolves once canvas, textures and frame loop are gone. */
  close(): Promise<void>;
  /** Shows the world as described, or the title picture without a frame. */
  draw(frame: SceneFrame | undefined): void;
  /** Tile position under a point of the page. Undefined while no world is shown. */
  toWorld(clientX: number, clientY: number): Vec2 | undefined;
}

export interface SceneCat {
  id: string;
  look: Appearance;
  pos: Vec2;
  facing: Vec2;
  gait: Gait;
  /** False while the cat holds still, although it may crouch. */
  moving: boolean;
}
/** Everything visible at one moment. Positions are already interpolated. */
export interface SceneFrame {
  nowMs: number;
  zone: ZoneDef;
  /** The camera follows the first one. */
  cats: readonly SceneCat[];
  zoom: number;
  /** Without it the camera neither glides nor looks ahead. */
  motion: boolean;
  /** Bright line around the first cat. */
  outline: boolean;
  /** Place that would answer to the interaction. */
  target: Vec2 | undefined;
  waypoint: Vec2 | undefined;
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

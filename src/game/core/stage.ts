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
/** A jump in progress: the crouch before it, the way through the air and the landing. */
export interface SceneLeap {
  phase: 'coil' | 'air' | 'land';
  /** How much of this phase has passed, from 0 to 1. */
  share: number;
}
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
  leap?: SceneLeap | undefined;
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
/** A living animal that can be hunted. */
export interface ScenePrey {
  id: string;
  kind: PreyKind;
  pos: Vec2;
  facing: Vec2;
  gait: 'still' | 'walk' | 'flee';
  /** 1 once it has noticed something, 2 right before and while it runs away. */
  notice: 0 | 1 | 2;
}
/** Where a jump of the player would catch something. */
export interface SceneAim {
  /** Unit vector from the player. */
  direction: Vec2;
  length: number;
  target: Vec2;
}
/** Something that the player smells. */
export interface SceneSmell {
  id: string;
  kind: 'prey' | 'herb';
  /** Unit vector from the player. */
  direction: Vec2;
  /** Where it is. Unknown until the player is close. */
  pos: Vec2 | undefined;
  /** Oldest first. `age` rises from 0 to 1, then the point is gone. */
  trail: readonly { x: number; y: number; age: number }[];
}
/** Something short that has just happened. It runs by the clock of the frames. */
export interface SceneEffect {
  id: number;
  startMs: number;
  pos: Vec2;
  /** A piece that glides to the pile. */
  glide?: { kind: PreyKind; to: Vec2 };
  kind: 'caught' | 'missed' | 'delivered';
}
/** Everything visible at one moment. Positions are already interpolated. */
export interface SceneFrame {
  nowMs: number;
  zone: ZoneDef;
  /** The camera follows the first one. */
  cats: readonly SceneCat[];
  things: readonly SceneThing[];
  prey: readonly ScenePrey[];
  /** Only while something would be caught. */
  aim: SceneAim | undefined;
  /** Undefined unless the player follows the nose. */
  smells: readonly SceneSmell[] | undefined;
  /** Unit vector: where the air carries every scent. Undefined where nobody hunts. */
  wind: Vec2 | undefined;
  effects: readonly SceneEffect[];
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

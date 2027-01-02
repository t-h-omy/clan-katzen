import type { Season } from './clock.ts';
import type { ZoneDef } from './content.ts';
import type { Footfall } from './sound.ts';
import type { Appearance, Gait, Herb, PreyKind, Vec2 } from './state.ts';

/** Port between the app host and a canvas renderer. */
export interface Stage {
  /** Resolves once canvas, textures and frame loop are gone. */
  close(): Promise<void>;
  /**
   * Shows the world as described, or the title picture without a frame. Then there is time to
   * get ready for a game, as much of it as the app has left of this picture.
   */
  draw(frame: SceneFrame | undefined, spareMs: number): void;
  /** A game may soon begin here, so its floor is painted ahead. */
  prepare(zone: ZoneDef): void;
  /** Tile position under a point of the page. Undefined while no world is shown. */
  toWorld(clientX: number, clientY: number): Vec2 | undefined;
}

/** What a cat does while it holds still. Friends greet each other with their tails up. */
export type Rest = 'sit' | 'listen' | 'groom' | 'sleep' | 'eat' | 'greet';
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
  /** It calls a new name. */
  isCalling?: boolean;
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
/** The ball of moss that the first lesson plays with. */
export interface SceneBall {
  pos: Vec2;
  /** Tiles that it has rolled, to the left below zero. */
  rolled: number;
  /** The player has to go there. */
  isSought: boolean;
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
  /** A piece that glides to the pile, or from the ground to the cat that has caught it. */
  glide?: { kind: PreyKind; to: Vec2 };
  /** The friend, where a friendship has become closer. */
  cat?: string;
  kind: 'caught' | 'missed' | 'delivered' | 'bond' | 'pushed';
}
/** Everything visible at one moment. Positions are already interpolated. */
export interface SceneFrame {
  nowMs: number;
  zone: ZoneDef;
  /** Where the nearest way out leads. The picture gets ready for it. */
  next: ZoneDef | undefined;
  /** They decide what the light is like. */
  minuteOfDay: number;
  season: Season;
  /** Hours pass at once, because the player sleeps or waits. The light runs through them. */
  isResting: boolean;
  /** Where the clan celebrates. Sun falls through the leaves there. */
  feast: Vec2 | undefined;
  /** The camera follows the first one. */
  cats: readonly SceneCat[];
  things: readonly SceneThing[];
  prey: readonly ScenePrey[];
  ball: SceneBall | undefined;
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
  /** Unit vector to something out of sight, for somebody who still learns to find it. */
  heading: Vec2 | undefined;
  /** The player has never moved and does not know which cat is theirs. */
  isNew: boolean;
  /**
   * Those who talk with each other, and the share of the screen that lies above their words.
   * There the camera shows them, although the player may stand elsewhere.
   */
  focus: { cats: readonly Vec2[]; room: number } | undefined;
  /** The camera keeps the first cat out of these. */
  covers: readonly Cover[] | undefined;
}

/** A part of the display that lies over the picture for longer, in CSS pixels. */
export interface Cover {
  /** The edge of the screen it belongs to. The cat gives way to the other side. */
  from: 'top' | 'left' | 'right' | 'bottom';
  /** How far it comes into the picture from there, and how much more should stay free. */
  reach: number;
  spare: number;
  /** Its place along that edge. */
  start: number;
  end: number;
}

export interface StageEvents {
  /** Receives a monotonic timestamp in ms. The stage owns the only frame loop. */
  onFrame: (nowMs: number) => void;
  /** A paw of the first cat touches the ground in the picture. */
  onStep: (step: Footfall) => void;
  /** A picture has failed, and perhaps the next ones as well. The loop goes on. */
  onError: (error: unknown) => void;
  /**
   * The graphics card has been taken away. Comes again instead of every picture until it is
   * back, because nobody can play without seeing anything.
   */
  onLost: () => void;
  /** It is there again, perhaps even after `onGone`. */
  onBack: () => void;
  /** Most likely no picture will come any more until the page starts anew. */
  onGone: (error: unknown) => void;
}
export type OpenStage = (parent: HTMLElementLike, events: StageEvents) => Promise<Stage>;

/** Structural stand-in, because core compiles without DOM types. */
export interface HTMLElementLike {
  readonly clientWidth: number;
  readonly clientHeight: number;
}

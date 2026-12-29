import type { Vec2 } from '../../core/state.ts';

/** Tiles on a 16:9 screen at zoom 1. Other shapes show the same area. */
const VIEW = { width: 24, height: 13.5 };
/** The spawn rules rely on both limits. */
const MAX_VIEW = 30;
const MAX_OFFSET = 3;
const LOOK_AHEAD = 1.5;
const FOLLOW_MS = 120;
/** A longer way between two frames is a passage or a loaded game. */
const JUMP = 2;

export interface Size {
  width: number;
  height: number;
}
export interface CameraFrame {
  zone: string;
  map: Size;
  screen: Size;
  zoom: number;
  player: Vec2;
  /** Unit vector while the player moves. */
  heading: Vec2 | undefined;
  nowMs: number;
  motion: boolean;
}

/** Screen pixels per tile. Whole numbers keep neighbouring tiles equally wide. */
export function tileSize({ width, height }: Size, zoom: number): number {
  const fitting = Math.sqrt((width * height) / (VIEW.width * VIEW.height)) * zoom;
  return Math.max(1, Math.round(fitting), Math.ceil(Math.max(width, height) / MAX_VIEW));
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const within = (center: number, view: number, map: number) =>
  view >= map ? map / 2 : clamp(center, view / 2, map - view / 2);

/** Follows the player without leaving the map. All positions are in tiles. */
export class Camera {
  #offset: Vec2 = { x: 0, y: 0 };
  #last: Pick<CameraFrame, 'zone' | 'player' | 'nowMs'> | undefined;

  update(frame: CameraFrame): Vec2 & { tile: number } {
    const { player, heading, map, screen, motion, nowMs } = frame;
    const last = this.#last;
    this.#last = frame;
    const step = last ? { x: player.x - last.player.x, y: player.y - last.player.y } : undefined;
    const isJump = last?.zone !== frame.zone || !step || Math.hypot(step.x, step.y) > JUMP;
    if (isJump || !motion) this.#offset = { x: 0, y: 0 };
    else {
      const share = 1 - Math.exp(-Math.max(0, nowMs - last.nowMs) / FOLLOW_MS);
      const goal = { x: (heading?.x ?? 0) * LOOK_AHEAD, y: (heading?.y ?? 0) * LOOK_AHEAD };
      // Staying behind the player first, then closing in on the point ahead.
      const x = this.#offset.x - step.x;
      const y = this.#offset.y - step.y;
      this.#offset = {
        x: clamp(x + (goal.x - x) * share, -MAX_OFFSET, MAX_OFFSET),
        y: clamp(y + (goal.y - y) * share, -MAX_OFFSET, MAX_OFFSET),
      };
    }
    const tile = tileSize(screen, frame.zoom);
    const snap = (value: number) => Math.round(value * tile) / tile;
    return {
      x: snap(within(player.x + this.#offset.x, screen.width / tile, map.width)),
      y: snap(within(player.y + this.#offset.y, screen.height / tile, map.height)),
      tile,
    };
  }
}

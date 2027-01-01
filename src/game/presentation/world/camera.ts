import type { Vec2 } from '../../core/state.ts';

/** Tiles on a 16:9 screen at zoom 1. Other shapes show the same area. */
const VIEW = { width: 24, height: 13.5 };
/** The spawn rules rely on both limits. */
const MAX_VIEW = 30;
const MAX_OFFSET = 3;
const LOOK_AHEAD = 1.5;
const FOLLOW_MS = 120;
/** Slower on the way to somebody who speaks and back again, until it is this close. */
const FOCUS_MS = 280;
const BACK = 0.2;
/**
 * With one side as short as this, the words at the top reach the middle of the screen. The
 * player then walks so many pixels below it, so that nothing beside the cat is hidden.
 */
const SMALL = 480;
const LOWER = 40;
/** Tiles that a cat needs above and below its paws. */
const [ABOVE, BELOW] = [1.25, 0.35];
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
  /** Shows these instead, in the share of the screen above their words. The world stands still. */
  focus?: { cats: readonly Vec2[]; room: number } | undefined;
  nowMs: number;
  motion: boolean;
}

/** Screen pixels per tile. Whole numbers keep neighbouring tiles equally wide. */
export function tileSize({ width, height }: Size, zoom: number): number {
  const fitting = Math.sqrt((width * height) / (VIEW.width * VIEW.height)) * zoom;
  return Math.max(1, Math.round(fitting), Math.ceil(Math.max(width, height) / MAX_VIEW));
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const within = (center: number, view: number, map: number, beyond = 0) =>
  view >= map ? map / 2 : clamp(center, view / 2, map - view / 2 + beyond);

/** Centers those who talk in the room above their words. */
function talkView({ cats, room }: NonNullable<CameraFrame['focus']>, view: number, map: number) {
  const [xs, ys] = [cats.map(({ x }) => x), cats.map(({ y }) => y)];
  const [top, bottom] = [Math.min(...ys) - ABOVE, Math.max(...ys) + BELOW];
  const free = room * view;
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (top + bottom - free + view) / 2,
    /** Tiles past the lower edge of the map. The words hide that nothing is there. */
    beyond: Math.max(0, bottom + view / 2 - free - (map - view / 2)),
  };
}

/** Follows the player without leaving the map. All positions are in tiles. */
export class Camera {
  #offset: Vec2 = { x: 0, y: 0 };
  #beyond = 0;
  /** Not yet back from a talk. */
  #isAway = false;
  #last: Pick<CameraFrame, 'zone' | 'player' | 'nowMs'> | undefined;

  update(frame: CameraFrame): Vec2 & { tile: number } {
    const { player, heading, focus, map, screen, motion, nowMs } = frame;
    const tile = tileSize(screen, frame.zoom);
    const last = this.#last;
    this.#last = frame;
    const step = last ? { x: player.x - last.player.x, y: player.y - last.player.y } : undefined;
    const isJump = last?.zone !== frame.zone || !step || Math.hypot(step.x, step.y) > JUMP;
    const talk = focus && talkView(focus, screen.height / tile, map.height);
    const seen = talk && { x: talk.x - player.x, y: talk.y - player.y };
    const beyond = talk?.beyond ?? 0;
    const above = Math.min(screen.width, screen.height) <= SMALL ? LOWER / tile : 0;
    if (isJump || !motion) {
      this.#offset = seen ?? { x: 0, y: -above };
      this.#beyond = beyond;
      this.#isAway = false;
    } else {
      const goal = seen ?? {
        x: (heading?.x ?? 0) * LOOK_AHEAD,
        y: (heading?.y ?? 0) * LOOK_AHEAD - above,
      };
      const { x, y } = this.#offset;
      const left = Math.max(Math.hypot(goal.x - x, goal.y - y), this.#beyond);
      this.#isAway = seen !== undefined || (this.#isAway && left > BACK);
      const ms = this.#isAway ? FOCUS_MS : FOLLOW_MS;
      const share = 1 - Math.exp(-Math.max(0, nowMs - last.nowMs) / ms);
      const near = (from: number, to: number, moved: number) => {
        // Staying behind the player first, then closing in on the point ahead.
        const start = from - moved;
        const value = start + (to - start) * share;
        // On the way back from a focus it is farther off, but never gets farther.
        const limit = seen ? Infinity : Math.max(MAX_OFFSET, Math.abs(from));
        return clamp(value, -limit, limit);
      };
      this.#offset = {
        x: near(this.#offset.x, goal.x, step.x),
        y: near(this.#offset.y, goal.y, step.y),
      };
      this.#beyond += (beyond - this.#beyond) * share;
    }
    const snap = (value: number) => Math.round(value * tile) / tile;
    return {
      x: snap(within(player.x + this.#offset.x, screen.width / tile, map.width)),
      y: snap(within(player.y + this.#offset.y, screen.height / tile, map.height, this.#beyond)),
      tile,
    };
  }
}

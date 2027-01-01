import type { Cover } from '../../core/stage.ts';
import type { Vec2 } from '../../core/state.ts';
import { AROUND } from './ground.ts';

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
/** Tiles that a cat needs above, below and beside its paws. */
const [ABOVE, BELOW, BESIDE] = [1.25, 0.35, 0.75];
/** So many tiles to the left of the cat stay free of a corner that reaches down to it. */
const SIGHT = 6;
/** From so many tiles away the cat begins to give way to what stands at an edge. */
const NEAR = 3;
/** Words never push the paws farther down than this share of the screen. */
const LOWEST = 0.75;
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
  covers?: readonly Cover[] | undefined;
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

/**
 * A corner at the top that leaves the cat no room below it is a side instead, and so is a
 * corner at the bottom that leaves none between both. The cat then stays beside it.
 */
function withSides(covers: readonly Cover[], view: Size, tile: number, lowest: number): Cover[] {
  const middle = (view.width * tile) / 2;
  const isCorner = ({ start, end }: Cover) => end < middle || start > middle;
  const asSide = (cover: Cover): Cover =>
    cover.end < middle
      ? { ...cover, from: 'left', reach: cover.end }
      : { ...cover, from: 'right', reach: 2 * middle - cover.start };
  /** How far down the paws are with the ears right below it. */
  const below = ({ reach }: Cover) => reach / tile + ABOVE;
  const isDeep = (cover: Cover) => below(cover) > lowest;
  const upper = covers.filter(({ from }) => from === 'top');
  const isTight = ({ reach, start, end }: Cover) =>
    upper.some(
      (one) =>
        Math.max(start - one.end, one.start - end) < 2 * BESIDE * tile &&
        below(one) + BELOW > view.height - reach / tile,
    );
  return covers.map((cover) => {
    const isSide = cover.from === 'top' ? isDeep(cover) : cover.from === 'bottom' && isTight(cover);
    return isSide && isCorner(cover) ? asSide(cover) : cover;
  });
}

/**
 * So many tiles to the right and down on the screen nothing covers the cat any more. Where
 * words at the top and buttons below leave too little room between them, it stays below the
 * words.
 */
function giveWay(covers: readonly Cover[], paws: Vec2, view: Size, tile: number): Vec2 {
  const lowest = Math.min(view.height * LOWEST, MAX_VIEW / 2 + MAX_OFFSET);
  const parts = withSides(covers, view, tile, lowest);
  /** How far from this side of the screen nothing stands beside the cat. */
  const besides = (side: 'left' | 'right') =>
    parts.filter(({ from }) => from === side).map(({ reach }) => reach / tile + BESIDE);
  const rightmost = Math.min(...besides('right').map((room) => view.width - room));
  const x = Math.max(Math.min(paws.x, rightmost), ...besides('left'));
  /** A part counts fully over the cat, and less and less the farther it is beside it. */
  const push = (from: Cover['from'], lack: (cover: Cover) => number) =>
    Math.max(
      0,
      ...parts
        .filter((cover) => cover.from === from)
        .map((cover) => {
          const gap = Math.max(cover.start / tile - x, x - cover.end / tile) - BESIDE;
          return lack(cover) * (1 - clamp(gap / NEAR, 0, 1));
        }),
    );
  const below = (pixels: number) => Math.min(pixels / tile + ABOVE, lowest);
  const words = push('top', ({ reach, spare }) => below(reach + spare) - paws.y);
  // Even where nothing stands the ears stay below the edge of the screen.
  const low = Math.max(ABOVE, paws.y + words);
  const up = push('bottom', ({ reach }) => low + BELOW + reach / tile - view.height);
  const highest = Math.max(
    0,
    ...parts.filter(({ spare }) => spare > 0).map(({ reach }) => below(reach)),
  );
  return { x: x - paws.x, y: Math.max(low - up, Math.min(low, highest)) - paws.y };
}

/**
 * Follows the player without leaving the map, unless something would cover the cat. All
 * positions are in tiles.
 */
export class Camera {
  #offset: Vec2 = { x: 0, y: 0 };
  #beyond = 0;
  #covers: readonly Cover[] = [];
  /** Where the last change of the covers has not yet led to. It may come with every new word. */
  #late: Vec2 = { x: 0, y: 0 };
  /** How much the covers count, from 0 to 1. While somebody speaks they do not. */
  #giving = 0;
  /** Not yet back from a talk. */
  #isAway = false;
  #last: Pick<CameraFrame, 'zone' | 'player' | 'nowMs'> | undefined;

  update(frame: CameraFrame): Vec2 & { tile: number } {
    const { player, heading, focus, map, screen, motion, nowMs, covers = [] } = frame;
    const tile = tileSize(screen, frame.zoom);
    const view = { width: screen.width / tile, height: screen.height / tile };
    const last = this.#last;
    this.#last = frame;
    const step = last ? { x: player.x - last.player.x, y: player.y - last.player.y } : undefined;
    const isJump = last?.zone !== frame.zone || !step || Math.hypot(step.x, step.y) > JUMP;
    const talk = focus && talkView(focus, view.height, map.height);
    const seen = talk && { x: talk.x - player.x, y: talk.y - player.y };
    const beyond = talk?.beyond ?? 0;
    const giving = talk ? 0 : 1;
    const above = Math.min(screen.width, screen.height) <= SMALL ? LOWER / tile : 0;
    // What stands at the left and reaches down to the cat would hide prey beside it.
    const ears = view.height / 2 + above - ABOVE;
    const beside = covers.filter(
      ({ from, reach, end }) => from === 'top' && reach / tile > ears && end < screen.width / 2,
    );
    const aside = Math.max(0, ...beside.map(({ end }) => SIGHT - view.width / 2 + end / tile));
    /** So much of what is still to go the view makes good now. */
    let share = 1;
    if (isJump || !motion) {
      this.#offset = seen ?? { x: -aside, y: -above };
      this.#beyond = beyond;
      this.#giving = giving;
      this.#isAway = false;
    } else {
      const goal = seen ?? {
        x: (heading?.x ?? 0) * LOOK_AHEAD - aside,
        y: (heading?.y ?? 0) * LOOK_AHEAD - above,
      };
      const { x, y } = this.#offset;
      const left = Math.max(Math.hypot(goal.x - x, goal.y - y), this.#beyond);
      this.#isAway = seen !== undefined || (this.#isAway && left > BACK);
      const ms = this.#isAway ? FOCUS_MS : FOLLOW_MS;
      share = 1 - Math.exp(-Math.max(0, nowMs - last.nowMs) / ms);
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
      this.#giving += (giving - this.#giving) * share;
    }
    const x = within(player.x + this.#offset.x, view.width, map.width);
    const y = within(player.y + this.#offset.y, view.height, map.height, this.#beyond);
    const paws = { x: player.x - x + view.width / 2, y: player.y - y + view.height / 2 };
    const give = giveWay(covers, paws, view, tile);
    const before = covers === this.#covers ? give : giveWay(this.#covers, paws, view, tile);
    this.#covers = covers;
    this.#late = {
      x: (this.#late.x + before.x - give.x) * (1 - share),
      y: (this.#late.y + before.y - give.y) * (1 - share),
    };
    // Squared, because on the way back from a talk the offset already goes the same way.
    const part = this.#giving ** 2;
    const left = x - part * (give.x + this.#late.x);
    const top = y - part * (give.y + this.#late.y);
    const snap = (value: number) => Math.round(value * tile) / tile;
    const [across, down] = [view.width / 2, view.height / 2];
    // As far beside the map as the ground goes on. Below it the words of a talk may hide more.
    const lowest = Math.max(y, map.height - down + AROUND.below);
    return {
      x: snap(clamp(left, across - AROUND.left, map.width - across + AROUND.right)),
      y: snap(clamp(top, down - AROUND.above, lowest)),
      tile,
    };
  }
}

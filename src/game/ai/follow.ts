import type { Balance } from '../core/balance.ts';
import { quantize, STEP_MS } from '../core/clock.ts';
import type { FollowState, GameState, NpcState, Vec2 } from '../core/state.ts';
import type { Grid } from '../world/grid.ts';
import { tileAt } from '../world/grid.ts';
import { findPath, isLineClear } from '../world/path.ts';
import { isLegal } from '../world/recover.ts';
import { slide } from '../world/slide.ts';
import { isHidden } from '../world/visibility.ts';
import type { World } from '../world/world.ts';

const SECONDS = STEP_MS / 1000;
const HALF = 0.707107;
const AROUND: readonly Vec2[] = [
  { x: 0, y: -1 },
  { x: HALF, y: -HALF },
  { x: 1, y: 0 },
  { x: HALF, y: HALF },
  { x: 0, y: 1 },
  { x: -HALF, y: HALF },
  { x: -1, y: 0 },
  { x: -HALF, y: -HALF },
];

const between = (a: Vec2, b: Vec2) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  return Math.sqrt(dx * dx + dy * dy);
};
/** Unit vector from a to b. Points at the same place part along a fixed direction. */
const toward = (a: Vec2, b: Vec2): Vec2 => {
  const distance = between(a, b);
  if (distance === 0) return { x: 1, y: 0 };
  return { x: quantize((b.x - a.x) / distance), y: quantize((b.y - a.y) / distance) };
};
const scaled = ({ x, y }: Vec2, length: number): Vec2 => ({ x: x * length, y: y * length });
const isDry = (grid: Grid) => (tile: number) => grid.thorns[tile] !== 1;

/** Moves companions after the player and lets every cat give way softly. */
export function createFollowing(world: World, { movement, companions }: Balance) {
  const { radius } = movement;
  const steps = (ms: number) => ms / STEP_MS;

  /** Free point near the player, behind them if possible. */
  const warpPoint = (state: Readonly<GameState>, others: readonly NpcState[]) => {
    const { pos, facing } = state.player;
    const grid = world.grids[pos.zone];
    const front = ({ x, y }: Vec2) => x * facing.x + y * facing.y;
    return [...AROUND]
      .sort((a, b) => front(a) - front(b))
      .map((direction) => ({
        x: quantize(pos.x + direction.x * companions.warpDistance),
        y: quantize(pos.y + direction.y * companions.warpDistance),
      }))
      .find(
        (point) =>
          isLegal(world, { zone: pos.zone, ...point }, radius) &&
          isLineClear(grid, point, pos, radius, isDry(grid)) &&
          others.every((other) => between(other.pos, point) >= 2 * radius),
      );
  };

  const follow = (state: Readonly<GameState>, npc: NpcState, others: NpcState[]): NpcState => {
    const { player } = state;
    const now = state.world.activeStep;
    const grid = world.grids[player.pos.zone];
    const distance = between(npc.pos, player.pos);
    const known: FollowState = npc.follow ?? {
      moving: false,
      path: [],
      goal: -1,
      repathAtStep: 0,
      farSteps: 0,
      stuckSteps: 0,
    };
    const farSteps = distance > companions.warpFrom ? known.farSteps + 1 : 0;
    if (farSteps >= steps(companions.warpAfterMs) && isHidden(grid, player.pos, npc.pos)) {
      const point = warpPoint(state, others);
      if (point) {
        const warped: NpcState = {
          ...npc,
          pos: { zone: player.pos.zone, ...point },
          facing: toward(point, player.pos),
          gait: 'idle',
        };
        delete warped.follow;
        return warped;
      }
    }

    const { gait: pace } = player;
    const rest = pace === 'crouch' ? 'crouch' : 'idle';
    const move = (direction: Vec2, speed: number, limit: number) => {
      const water = grid.shallow[tileAt(grid, npc.pos)] === 1 ? movement.shallowWater : 1;
      const length = Math.min(limit, speed * water * SECONDS);
      return { length, pos: slide(grid, npc.pos, scaled(direction, length), radius) };
    };

    if (distance < companions.near) {
      const away = toward(player.pos, npc.pos);
      const speed = pace === 'crouch' ? movement.crouch : movement.walk;
      const { pos } = move(away, speed, companions.near - distance);
      const hasMoved = between(pos, npc.pos) > 0;
      return {
        ...npc,
        pos: { ...npc.pos, ...pos },
        gait: hasMoved && pace !== 'crouch' ? 'walk' : rest,
        follow: { ...known, moving: false, path: [], goal: -1, farSteps, stuckSteps: 0 },
      };
    }

    const isStraight = isLineClear(grid, npc.pos, player.pos, radius, isDry(grid));
    const settled = (companions.near + companions.far) / 2;
    const moving = distance > companions.far || !isStraight || (known.moving && distance > settled);
    if (!moving) {
      const still = { ...known, moving, path: [], goal: -1, farSteps, stuckSteps: 0 };
      return { ...npc, gait: rest, facing: toward(npc.pos, player.pos), follow: still };
    }

    let { path, goal, repathAtStep, stuckSteps } = known;
    if (isStraight) {
      path = [];
      goal = -1;
    } else {
      const wanted = tileAt(grid, player.pos);
      const isStuck = stuckSteps > steps(companions.repathMs);
      if (now >= repathAtStep && (goal !== wanted || isStuck || path.length === 0)) {
        const found = findPath(grid, npc.pos, player.pos, radius, { foreign: true });
        path = found?.points ?? [];
        goal = wanted;
        repathAtStep = now + steps(companions.repathMs);
        stuckSteps = 0;
      }
    }
    const target = isStraight ? player.pos : path[0];
    if (!target) {
      return {
        ...npc,
        gait: rest,
        follow: { moving, path, goal, repathAtStep, farSteps, stuckSteps: 0 },
      };
    }

    // Staying quiet matters more than keeping up.
    const gait =
      pace === 'crouch'
        ? 'crouch'
        : pace === 'sprint' || distance > companions.hurry
          ? 'sprint'
          : 'walk';
    const direction = toward(npc.pos, target);
    const limit = between(npc.pos, target);
    const { length, pos } = move(direction, movement[gait], limit);
    if (path.length > 0 && between(pos, target) < 0.02) path = path.slice(1);
    stuckSteps = between(pos, npc.pos) < length / 4 ? stuckSteps + 1 : 0;
    return {
      ...npc,
      pos: { ...npc.pos, ...pos },
      facing: direction,
      gait,
      follow: { moving, path, goal, repathAtStep, farSteps, stuckSteps },
    };
  };

  /** Cats that overlap part slowly. The player is never held up. */
  const giveWay = (npc: NpcState, others: readonly Vec2[]): NpcState => {
    const grid = world.grids[npc.pos.zone];
    let pos: Vec2 = npc.pos;
    for (const other of others) {
      const overlap = 2 * radius - between(pos, other);
      if (overlap <= 0.001) continue;
      const length = Math.min(overlap, movement.walk * SECONDS);
      pos = slide(grid, pos, scaled(toward(other, pos), length), radius);
    }
    return pos === npc.pos ? npc : { ...npc, pos: { ...npc.pos, ...pos } };
  };

  return (state: Readonly<GameState>): { patch: Partial<GameState> } | undefined => {
    const { zone } = state.player.pos;
    const present = Object.values(state.npcs)
      .filter(({ pos }) => pos.zone === zone)
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    if (present.length === 0) return undefined;
    const npcs = { ...state.npcs };
    present.forEach((npc, index) => {
      const others = present.filter((other) => other !== npc).map(({ id }) => npcs[id] ?? npc);
      const moved = npc.binding?.kind === 'companion' ? follow(state, npc, others) : npc;
      // Of two overlapping cats only the later one moves.
      const firm = present.slice(0, index).map(({ id }) => (npcs[id] ?? npc).pos);
      npcs[npc.id] = giveWay(moved, [state.player.pos, ...firm]);
    });
    return { patch: { npcs } };
  };
}

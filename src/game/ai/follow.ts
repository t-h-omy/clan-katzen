import type { Balance } from '../core/balance.ts';
import { quantize, STEP_MS } from '../core/clock.ts';
import { COMPASS } from '../core/compass.ts';
import type { FollowState, GameState, NpcState, Vec2 } from '../core/state.ts';
import { isOpenZone } from '../core/tracking.ts';
import { tileAt } from '../world/grid.ts';
import { findPath, isLineClear } from '../world/path.ts';
import { isLegal } from '../world/recover.ts';
import { slide } from '../world/slide.ts';
import { isHidden } from '../world/visibility.ts';
import type { World } from '../world/world.ts';
import type { CampLife } from './camp.ts';
import { between, isDry, NO_WAY, scaled, SECONDS, toward } from './steering.ts';

/** Out of everybody's way. */
const GONE: Vec2 = { x: Infinity, y: Infinity };

/**
 * Moves every cat: companions after the player, the others about their day. Where
 * they rest they give way softly, so nobody stands in anybody. On its way through
 * the camp a cat may brush past, or whoever stands in a passage would lock it.
 */
export function createFollowing(world: World, { movement, companions }: Balance, camp?: CampLife) {
  const { radius } = movement;
  const steps = (ms: number) => ms / STEP_MS;

  /** Free point near the player, behind them if possible. */
  const warpPoint = (state: Readonly<GameState>, others: readonly Vec2[]) => {
    const { pos, facing } = state.player;
    const grid = world.grids[pos.zone];
    const front = ({ x, y }: Vec2) => x * facing.x + y * facing.y;
    return [...COMPASS]
      .sort((a, b) => front(a) - front(b))
      .map((direction) => ({
        x: quantize(pos.x + direction.x * companions.warpDistance),
        y: quantize(pos.y + direction.y * companions.warpDistance),
      }))
      .find(
        (point) =>
          isLegal(world, { zone: pos.zone, ...point }, radius) &&
          isLineClear(grid, point, pos, radius, isDry(grid)) &&
          others.every((other) => between(other, point) >= 2 * radius),
      );
  };

  const follow = (state: Readonly<GameState>, npc: NpcState, others: readonly Vec2[]): NpcState => {
    const { player } = state;
    const now = state.world.activeStep;
    const grid = world.grids[player.pos.zone];
    const distance = between(npc.pos, player.pos);
    const known: FollowState = npc.follow ?? NO_WAY;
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

  /** One wrong step would spoil the jump of the player. */
  const hold = (npc: NpcState): NpcState =>
    npc.gait === 'idle' || npc.gait === 'crouch' ? npc : { ...npc, gait: 'idle' };

  /** Cats that overlap part slowly. The player is never held up. */
  const giveWay = (npc: NpcState, firm: readonly Vec2[]): NpcState => {
    const grid = world.grids[npc.pos.zone];
    let pos: Vec2 = npc.pos;
    for (const other of firm) {
      const overlap = 2 * radius - between(pos, other);
      if (overlap <= 0.001) continue;
      const length = Math.min(overlap, movement.walk * SECONDS);
      pos = slide(grid, pos, scaled(toward(other, pos), length), radius);
    }
    return pos === npc.pos ? npc : { ...npc, pos: { ...npc.pos, ...pos } };
  };

  return (state: Readonly<GameState>): { patch: Partial<GameState> } | undefined => {
    const { zone } = state.player.pos;
    const day = camp?.(state);
    const isJumping = state.player.action?.kind === 'pounce';
    const isCompanion = ({ binding }: NpcState) => binding?.kind === 'companion';
    const npcs = { ...state.npcs };
    // A loaded game may know its cats in another order. Nothing may depend on that.
    const everybody = Object.values(state.npcs).sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const npc of everybody) {
      // A companion waits where the player has left it, but nobody could fetch it from
      // behind a closed passage. It may have been hunting there when its quest began.
      const isWaiting = isCompanion(npc) && isOpenZone(state, npc.pos.zone);
      if (day && npc.pos.zone !== zone && !isWaiting) npcs[npc.id] = day.unseen(npc);
    }
    const present = everybody
      .map((npc) => npcs[npc.id] ?? npc)
      .filter(({ pos }) => pos.zone === zone);
    /** Where everybody stands, kept current while one after the other moves. */
    const spots: Vec2[] = [state.player.pos, ...present.map(({ pos }) => pos)];
    present.forEach((npc, index) => {
      const own = index + 1;
      const isWith = isCompanion(npc);
      const lead = () => (isJumping ? hold(npc) : day?.leading(npc, spots));
      const led = isWith ? lead() : day?.seen(npc, spots);
      let moved = led ?? (isWith ? follow(state, npc, spots) : npc);
      const isHere = moved.pos.zone === zone;
      const isPassing = led !== undefined && (moved.gait === 'walk' || moved.gait === 'sprint');
      // Of two overlapping cats only the later one moves.
      if (isHere && !isPassing) moved = giveWay(moved, spots.slice(0, own));
      spots[own] = isHere ? moved.pos : GONE;
      npcs[npc.id] = moved;
    });
    const isSame = Object.values(npcs).every((npc) => npc === state.npcs[npc.id]);
    return isSame ? undefined : { patch: { npcs } };
  };
}

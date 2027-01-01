import type { Balance } from '../core/balance.ts';
import { quantize, STEP_MS } from '../core/clock.ts';
import { HALF } from '../core/compass.ts';
import type { ContentPack, Habit } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import type { FollowState, GameState, NpcState, Position, Vec2, ZoneId } from '../core/state.ts';
import { HUNTS } from '../world/calendar.ts';
import type { Grid } from '../world/grid.ts';
import { centerOf, fits, tileAt } from '../world/grid.ts';
import { findPath, isLineClear } from '../world/path.ts';
import { exitOf, isInTrigger, NORMALS, seatsOf } from '../world/portals.ts';
import { slide } from '../world/slide.ts';
import type { World } from '../world/world.ts';
import { between, isDry, NO_WAY, scaled, SECONDS, toward } from './steering.ts';

type State = Readonly<GameState>;

const HOUR = 60;
const BEDTIME = 21 * HOUR;
const DAYBREAK = 5 * HOUR + 30;
/** Minutes from one cat to the next, so that nobody gets up or lies down in step. */
const APART = 4;
/** Hunters start for home so many minutes before the pile grows. */
const WAY_HOME = 12;
/** A cat that was pushed aside a little does not care. One on its way arrives exactly. */
const [NEARLY, THERE] = [0.4, 0.05];
/** Close enough when somebody else stands on the spot. */
const BESIDE = 1.6;
/** An awake cat looks at a player who is this close. */
export const NOTICE = 2.5;
/** Looks this far ahead for somebody to walk around. */
const AHEAD = 1.1;
const LEAVES = 0.7;
const REPATH_STEPS = 500 / STEP_MS;
/** A guide that has stopped goes on once the player is this close again. */
const WAITS = 3.5;
type Pace = 'stroll' | 'walk' | 'sprint';

export interface Goal {
  pos: Position;
  /** What the cat does there. */
  habit: Habit | 'stalk';
  /** It has to be there in time. */
  isUrgent: boolean;
  /** Where it looks unless the player comes close. */
  watches: Vec2 | undefined;
}
export interface CampRules {
  /** The cat that is about to speak before the clan. */
  speaker: (state: State) => Id | undefined;
  /** Where the hunters of this day go, one after the other. */
  huntingGrounds: (day: number) => readonly ZoneId[];
  /** Zone to which this cat leads the player. */
  leads: (state: State, cat: Id) => ZoneId | undefined;
  /** Where a cat that waits for the player does so, unless it is at its post. */
  station: (state: State, cat: Id) => Id | undefined;
}
/** What each cat does now, for one step. */
export interface CampDay {
  goalOf: (cat: NpcState) => Goal | undefined;
  /** Moves a cat in the zone of the player. The points where all stand include its own. */
  seen: (cat: NpcState, spots: readonly Vec2[]) => NpcState;
  /** Cats elsewhere are where they want to be. Those that come from there arrive. */
  unseen: (cat: NpcState) => NpcState;
  /** Walks ahead of the player to a passage. Undefined for a cat that leads nowhere from here. */
  leading: (cat: NpcState, spots: readonly Vec2[]) => NpcState | undefined;
}
export type CampLife = (state: State) => CampDay;

const standing = (cat: NpcState, pos: Position, facing: Vec2): NpcState => {
  const still: NpcState = { ...cat, pos: { ...pos }, facing, gait: 'idle' };
  delete still.follow;
  return still;
};
/** Turned so that its face can be seen. */
const open = ({ x, y }: Vec2): Vec2 => ({ x, y: Math.abs(y) });

/**
 * Where the cats of the clan are through the day: at their posts, around the high
 * rock, on the hunt and in their nests. Cats that a quest needs wait at their post.
 */
export function createCampLife(
  { npcs, sockets }: Pick<ContentPack, 'npcs' | 'sockets'>,
  world: World,
  { movement, companions }: Balance,
  { speaker, huntingGrounds, leads, station }: CampRules,
): CampLife {
  const { radius } = movement;
  const places = new Map(sockets.map(({ id, zone, x, y }) => [id, { zone, x, y }]));
  const placeOf = (id: Id): Position => {
    const place = places.get(id);
    if (!place) throw new Error(`Missing place ${id}`);
    return place;
  };
  const at = (id: Id, habit: Goal['habit']): Goal => ({
    pos: placeOf(id),
    habit,
    isUrgent: false,
    watches: undefined,
  });
  const homes = new Map(
    npcs.map((def, index) => {
      const { id, nest, post, habit } = def;
      return [id, { def, late: index * APART, nest: at(nest, 'sleep'), post: at(post, habit) }];
    }),
  );
  const waysOf = (zone: ZoneId) =>
    sockets.filter((socket) => socket.zone === zone && socket.tag === 'waypoint');
  const nearPile = ['campRest1', 'campRest4'].map((id): Goal => ({
    ...at(id, 'idle'),
    isUrgent: true,
  }));
  /** The passage behind which another zone lies, or else the first one on the way there. */
  const passage = (from: Position, target: ZoneId) => {
    const { portals, grids } = world;
    const landings = portals.filter(({ zone }) => zone === target);
    const beside = portals.find(
      ({ zone, to }) => zone === from.zone && landings.some(({ id }) => id === to),
    );
    if (beside) return beside;
    const [best] = landings
      .flatMap((landing) => {
        const [seat] = seatsOf(landing, grids[target]);
        return world.route(from, { zone: target, ...seat }) ?? [];
      })
      .sort((a, b) => a.tiles - b.tiles);
    return portals.find(({ id }) => id === best?.portals[0]);
  };
  const isExit = (grid: Grid, tile: number) =>
    tile >= 0 &&
    world.portals.some(
      (portal) => portal.zone === grid.zone && isInTrigger(portal, grid, centerOf(grid, tile)),
    );

  /** Away with the hunters, or just back with what they caught. */
  const huntOf = ({ day, minuteOfDay, schedule }: State, id: Id): Goal | undefined => {
    const index = schedule.departures.findIndex((duty) => {
      const [from, until] = HUNTS[duty.shift];
      const isOut = minuteOfDay >= from && minuteOfDay < until;
      return isOut && duty.npc === id && duty.departed && duty.share > 0;
    });
    const duty = schedule.departures[index];
    if (!duty) return undefined;
    if (minuteOfDay >= HUNTS[duty.shift][1] - WAY_HOME) return nearPile[index % nearPile.length];
    const grounds = huntingGrounds(day);
    const ground = grounds[index % grounds.length];
    const ways = ground === undefined ? [] : waysOf(ground);
    const way = ways[index % ways.length];
    return way && { ...at(way.id, 'stalk'), isUrgent: true };
  };

  const goalFor = (state: State, speaking: Id | undefined, { id, activity, binding }: NpcState) => {
    const home = homes.get(id);
    if (!home) return undefined;
    const { def, late, nest, post } = home;
    if (activity === 'recovering') return nest;
    const stage = speaking === undefined ? undefined : homes.get(speaking)?.def.seat;
    if (def.seat !== undefined && stage !== undefined) {
      const isSpeaker = id === speaking;
      const seat = at(def.seat, isSpeaker ? 'idle' : 'sit');
      return { ...seat, watches: isSpeaker ? undefined : placeOf(stage) };
    }
    if (binding?.kind === 'quest') {
      const spot = station(state, id);
      return spot === undefined ? post : { ...at(spot, 'sit'), isUrgent: true };
    }
    // It neither hunts nor sleeps. The player finds it at its post.
    if (binding?.kind === 'companion') return post;
    const { minuteOfDay } = state;
    const isNight = minuteOfDay >= BEDTIME + late || minuteOfDay < DAYBREAK + late;
    return huntOf(state, id) ?? (isNight ? nest : post);
  };

  /** Everybody steps to their own right, so two cats pass each other. Along a wall to the left. */
  const around = (grid: Grid, pos: Vec2, direction: Vec2, spots: readonly Vec2[]): Vec2 => {
    const ahead = spots.find((other) => {
      const distance = between(pos, other);
      if (distance === 0 || distance > AHEAD) return false;
      const to = toward(pos, other);
      return to.x * direction.x + to.y * direction.y > 0.6;
    });
    if (!ahead) return direction;
    const { x, y } = direction;
    const hasRoom = (side: 1 | -1) => {
      const beside = 2 * radius * side;
      return fits(grid, { x: ahead.x - y * beside, y: ahead.y + x * beside }, radius);
    };
    const side = hasRoom(1) || !hasRoom(-1) ? 1 : -1;
    return { x: quantize((x - side * y) * HALF), y: quantize((y + side * x) * HALF) };
  };

  return (state) => {
    const { player } = state;
    const { zone } = player.pos;
    const now = state.world.activeStep;
    const grid = world.grids[zone];
    const speaking = speaker(state);
    // One long way is planned per step. The others wait for a moment.
    let plans = 1;
    const occupied: Vec2[] = [player.pos, ...Object.values(state.npcs).map(({ pos }) => pos)];

    const walk = (cat: NpcState, to: Vec2, pace: Pace, spots: readonly Vec2[]) => {
      const tile = tileAt(grid, to);
      let { path, goal, repathAtStep, stuckSteps } = cat.follow ?? NO_WAY;
      const isStraight = isLineClear(grid, cat.pos, to, radius, isDry(grid));
      if (isStraight) {
        path = [];
        goal = tile;
      } else if (
        plans > 0 &&
        now >= repathAtStep &&
        (goal !== tile || path.length === 0 || stuckSteps > REPATH_STEPS)
      ) {
        plans -= 1;
        path = findPath(grid, cat.pos, to, radius, { foreign: true })?.points ?? [];
        goal = tile;
        repathAtStep = now + REPATH_STEPS;
        stuckSteps = 0;
      }
      const next = isStraight ? to : goal === tile ? path[0] : undefined;
      const follow: FollowState = { ...NO_WAY, moving: true, path, goal, repathAtStep, stuckSteps };
      if (!next) return { ...cat, gait: 'idle' as const, follow };

      const direction = around(grid, cat.pos, toward(cat.pos, next), spots);
      const water = grid.shallow[tileAt(grid, cat.pos)] === 1 ? movement.shallowWater : 1;
      const length = Math.min(between(cat.pos, next), movement[pace] * water * SECONDS);
      const pos = slide(grid, cat.pos, scaled(direction, length), radius);
      const isStuck = between(pos, cat.pos) < length / 4;
      return {
        ...cat,
        pos: { zone, ...pos },
        facing: direction,
        gait: pace === 'sprint' ? pace : ('walk' as const),
        follow: {
          ...follow,
          path: path.length > 0 && between(pos, next) < THERE ? path.slice(1) : path,
          stuckSteps: isStuck ? stuckSteps + 1 : 0,
        },
      };
    };

    const rest = (cat: NpcState, { habit, watches }: Goal): NpcState => {
      const isNoticed = between(cat.pos, player.pos) <= NOTICE;
      const seen = isNoticed ? player.pos : watches;
      const facing = seen ? toward(cat.pos, seen) : open(cat.facing);
      const isAwake = habit !== 'sleep';
      const { x, y } = cat.facing;
      const isSame = !isAwake || (facing.x === x && facing.y === y);
      if (isSame && cat.follow === undefined && cat.gait === 'idle') return cat;
      return standing(cat, cat.pos, isAwake ? facing : cat.facing);
    };

    const goalOf = (cat: NpcState) => goalFor(state, speaking, cat);
    return {
      goalOf,
      seen(cat, spots) {
        const goal = goalOf(cat);
        if (!goal) return cat;
        if (goal.pos.zone === zone) {
          const distance = between(cat.pos, goal.pos);
          const isTaken = () =>
            spots.some((spot) => spot !== cat.pos && between(spot, goal.pos) < 2 * radius);
          const isThere =
            distance <= (cat.follow ? THERE : NEARLY) || (distance <= BESIDE && isTaken());
          const pace = goal.isUrgent ? 'walk' : 'stroll';
          return isThere ? rest(cat, goal) : walk(cat, goal.pos, pace, spots);
        }
        // Out of sight behind the passage it is where it wanted to go.
        const known = cat.follow?.goal ?? -1;
        if (isExit(grid, known)) {
          const exit = centerOf(grid, known);
          if (between(cat.pos, exit) < LEAVES) return standing(cat, goal.pos, open(cat.facing));
          return walk(cat, exit, 'walk', spots);
        }
        const [first] = world.route(cat.pos, goal.pos)?.portals ?? [];
        const portal = world.portals.find(({ id }) => id === first);
        return portal ? walk(cat, exitOf(portal, grid), 'walk', spots) : cat;
      },
      unseen(cat) {
        const goal = goalOf(cat);
        if (!goal) return cat;
        const { pos } = goal;
        if (pos.zone !== zone) {
          const isThere = cat.pos.zone === pos.zone && between(cat.pos, pos) === 0;
          return isThere && !cat.follow ? cat : standing(cat, pos, open(cat.facing));
        }
        const last = world.route(cat.pos, pos)?.portals.at(-1);
        const landing = world.portals.find(({ to }) => to === last);
        if (!landing) return standing(cat, pos, open(cat.facing));
        const outward = NORMALS[landing.side];
        const seats = seatsOf(landing, grid);
        const free = seats.find((seat) =>
          occupied.every((other) => between(other, seat) > 2 * radius),
        );
        const seat = free ?? seats[0];
        occupied.push(seat);
        const inward = { x: 0 - outward.x, y: 0 - outward.y };
        return standing(cat, { zone, ...seat }, inward);
      },
      leading(cat, spots) {
        const target = leads(state, cat.id);
        const portal = target !== undefined && target !== zone && passage(cat.pos, target);
        if (!portal) return undefined;
        // Beside the opening, so that the player can pass.
        const pos = { zone, ...seatsOf(portal, grid)[1] };
        const waits: Goal = { pos, habit: 'idle', isUrgent: true, watches: player.pos };
        const [own, distance] = [between(cat.pos, pos), between(cat.pos, player.pos)];
        const isBehind = between(player.pos, pos) > own;
        const patience = cat.follow?.moving ? companions.hurry : WAITS;
        const isThere = own <= (cat.follow ? THERE : NEARLY);
        if (isThere || (isBehind && distance > patience)) return rest(cat, waits);
        const isLate = !isBehind && distance > WAITS;
        return walk(cat, pos, isLate ? 'sprint' : 'walk', spots);
      },
    };
  };
}

/** While the player slept, the others did not stand still. All are where this hour finds them. */
export function settleCats(state: State, campLife: CampLife): GameState {
  const { goalOf } = campLife(state);
  const settled = (cat: NpcState): NpcState => {
    const goal = cat.binding?.kind === 'companion' ? undefined : goalOf(cat);
    return goal ? standing(cat, goal.pos, open(cat.facing)) : cat;
  };
  const npcs = Object.entries(state.npcs).map(([id, cat]) => [id, settled(cat)] as const);
  return { ...state, npcs: Object.fromEntries(npcs) };
}

/** Whether a cat does what it came for, instead of walking or making room. */
export const isSettled = (cat: NpcState, goal: Goal): boolean =>
  cat.follow === undefined &&
  cat.pos.zone === goal.pos.zone &&
  between(cat.pos, goal.pos) <= NEARLY;

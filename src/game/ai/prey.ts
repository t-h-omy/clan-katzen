import type { Balance } from '../core/balance.ts';
import { quantize, STEP_MS } from '../core/clock.ts';
import { COMPASS, HALF } from '../core/compass.ts';
import type { PreyDef } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import { allocateId } from '../core/ids.ts';
import { reached } from '../core/levels.ts';
import type { GameState, PlayerState, Position, PreyActor, PreyKind, Vec2 } from '../core/state.ts';
import { ZONE_IDS } from '../core/state.ts';
import type { Grid } from '../world/grid.ts';
import { centerOf, PREY_RADIUS, tileAt } from '../world/grid.ts';
import { costsFrom, findPath, isLineClear, STRAIGHT } from '../world/path.ts';
import type { World } from '../world/world.ts';
import { between, scaled, SECONDS, toward } from './steering.ts';

type State = Readonly<GameState>;

/** One point of its trail each half second, unless it has hardly moved. */
const SAMPLE_STEPS = 500 / STEP_MS;
const SAMPLE_DISTANCE = 0.2;

/** The prey of a lesson: where it goes its round, and whether another one has to come. */
export interface LessonPrey {
  quest: Id;
  kind: PreyKind;
  /** Stops of the round, in order. It turns back at the last one. */
  way: readonly Position[];
  isNeeded: boolean;
}

/** What an animal notices of the player. */
export interface Impression {
  distance: number;
  /** How far this kind of animal perceives anything. */
  radius: number;
  stir: keyof Balance['hunt']['movement'];
  isCovered: boolean;
  wind: keyof Balance['hunt']['wind'];
  /** Hunting skill of the player, from one to five. */
  level: number;
}

/** GDD §6.2. Points per second before difficulty and assistance. */
export function alertRate(
  { distance, radius, stir, isCovered, wind, level }: Impression,
  { hunt }: Pick<Balance, 'hunt'>,
): number {
  const { offset, min, max } = hunt.distance;
  const nearness = Math.min(max, Math.max(min, offset - distance / radius));
  const skill = 1 - hunt.alertPerLevel * (level - 1);
  const cover = isCovered ? hunt.cover : 1;
  return hunt.alertRate * hunt.movement[stir] * cover * hunt.wind[wind] * nearness * skill;
}

/** Whether the wind carries the scent of one to the other. A quarter of the compass counts. */
export function windBetween(direction: number, from: Vec2, to: Vec2): Impression['wind'] {
  const wind = COMPASS[direction];
  if (!wind) throw new RangeError('Unknown wind');
  const { x, y } = toward(from, to);
  const along = x * wind.x + y * wind.y;
  if (along >= HALF) return 'toward';
  return along <= -HALF ? 'away' : 'across';
}

/** How much the player stirs. A jump is as quiet as sneaking, unless it went wrong. */
function stirOf({ action, gait }: PlayerState, move: Vec2, deadzone: number): Impression['stir'] {
  if (action?.kind === 'pounce') return action.outcome === 'missed' ? 'sprint' : 'crouch';
  const isMoving = move.x * move.x + move.y * move.y >= deadzone * deadzone;
  return isMoving ? gait : 'idle';
}

/** Stop of a round that goes there and back again. */
const stopOf = (way: readonly Position[], count: number): Position | undefined => {
  const turn = Math.max(1, 2 * (way.length - 1));
  const at = count % turn;
  return way[at < way.length ? at : turn - at];
};

/** Goes on along its corners, however many one step passes. */
function advance(animal: PreyActor, speed: number): PreyActor {
  let left = speed * SECONDS;
  let { facing } = animal;
  let at: Vec2 = animal.pos;
  const path = [...animal.path];
  for (let next = path[0]; next && left > 0; next = path[0]) {
    const distance = between(at, next);
    if (distance > 0) facing = toward(at, next);
    if (distance > left) {
      const move = scaled(facing, left);
      at = { x: quantize(at.x + move.x), y: quantize(at.y + move.y) };
      break;
    }
    at = next;
    left -= distance;
    path.shift();
  }
  return { ...animal, pos: { zone: animal.pos.zone, x: at.x, y: at.y }, facing, path };
}

/** Where the prey of a lesson shows up: at the start of its round, or at its other end. */
export function arrivalOf(
  way: readonly Position[],
  player: Vec2,
  distance: number,
): Position | undefined {
  const [first, last] = [way[0], way.at(-1)];
  if (!first || !last) return undefined;
  const toFirst = between(player, first);
  // Not right in front of a player who is there already.
  return toFirst >= distance || toFirst >= between(player, last) ? first : last;
}

/**
 * Living prey in the zone of the player. It goes its round, becomes suspicious and
 * flees into the nearest cover. The prey of a lesson comes back for as long as it is
 * needed, never counts among the animals of its zone and takes no random number.
 */
export function createPrey(
  world: World,
  balance: Balance,
  species: readonly PreyDef[],
  lessonOf: (state: State) => LessonPrey | undefined,
) {
  const { hunt, movement, spawns, profiles, assists, progress } = balance;
  const { thresholds, calm } = hunt;
  const steps = (ms: number) => ms / STEP_MS;
  const defs = new Map(species.map((def) => [def.id, def]));
  const defOf = (kind: PreyKind): PreyDef => {
    const def = defs.get(kind);
    if (!def) throw new Error(`Unknown prey ${kind}`);
    return def;
  };

  /** Way into the nearest cover that the player cannot reach first. */
  const escape = (grid: Grid, { pos, kind }: PreyActor, player: Vec2): Vec2[] => {
    const costs = costsFrom(grid, pos, { foreign: true });
    const limit = defOf(kind).fleeSpeed * (hunt.maxFlightMs / 1000) * STRAIGHT;
    let best: { tile: number; cost: number; lead: number } | undefined;
    for (const [tile, cost] of costs.entries()) {
      if (grid.cover[tile] !== 1 || cost > limit) continue;
      const lead = between(player, centerOf(grid, tile)) - cost / STRAIGHT;
      const isSafe = lead > 0;
      const isBetter =
        !best || (isSafe ? best.lead <= 0 || cost < best.cost : best.lead <= 0 && lead > best.lead);
      if (isBetter) best = { tile, cost, lead };
    }
    const goal = best && centerOf(grid, best.tile);
    return goal ? (findPath(grid, pos, goal, PREY_RADIUS, { foreign: true })?.points ?? []) : [];
  };

  /** Suspicion after one check, from 0 to 100. */
  const suspicion = (state: State, animal: PreyActor, move: Vec2): number => {
    const { player, settings, windDirection } = state;
    const { pos, quest } = animal;
    const grid = world.grids[pos.zone];
    const { radius } = defOf(animal.kind);
    const distance = between(player.pos, pos);
    const stir = stirOf(player, move, movement.deadzone);
    const isHeard = stir === 'sprint' && distance <= radius * hunt.hearing;
    const isNoticed = distance <= radius && (isHeard || isLineClear(grid, player.pos, pos, 0));
    const rate = isNoticed
      ? alertRate(
          {
            distance,
            radius,
            stir,
            isCovered: grid.cover[tileAt(grid, player.pos)] === 1,
            wind: windBetween(windDirection, player.pos, pos),
            level: reached(player.skills.hunt.xp, progress.xpLevels),
          },
          balance,
        ) *
        profiles[settings.difficulty].alert *
        (settings.huntAssist ? assists.hunt.alert : 1) *
        (quest === undefined ? 1 : hunt.lesson.alert)
      : -hunt.alertDecay;
    const alert = animal.alert + (rate * hunt.checkMs) / 1000;
    return quantize(Math.min(100, Math.max(0, alert)));
  };

  /** One step of its life. Undefined once it is out of reach for good. */
  const live = (
    state: State,
    animal: PreyActor,
    move: Vec2,
    way: readonly Position[],
  ): PreyActor | undefined => {
    const now = state.world.activeStep;
    const { player } = state;
    const isOver = now >= animal.untilStep;
    if (animal.mode === 'flee') {
      const moved = advance(animal, defOf(animal.kind).fleeSpeed);
      return isOver || moved.path.length === 0 ? undefined : moved;
    }
    const flee = (): PreyActor => ({
      ...animal,
      mode: 'flee',
      alert: 100,
      path: escape(world.grids[animal.pos.zone], animal, player.pos),
      untilStep: now + steps(hunt.maxFlightMs),
    });
    if (animal.mode === 'startled' && isOver) return flee();

    let { alert } = animal;
    if (now % steps(hunt.checkMs) === 0) {
      alert = suspicion(state, animal, move);
      const isTouched = between(player.pos, animal.pos) <= hunt.instantFlight;
      if (isTouched || alert >= thresholds.flee) return flee();
    }
    if (animal.mode === 'startled') return { ...animal, alert };
    const facing = toward(animal.pos, player.pos);
    if (alert >= thresholds.prepare) {
      const untilStep = now + steps(hunt.escapeDelayMs);
      return { ...animal, alert, facing, mode: 'startled', path: [], untilStep };
    }
    if (alert >= thresholds.alert) return { ...animal, alert, facing, mode: 'alert', path: [] };

    const forage = (ms: number) => ({ mode: 'forage' as const, untilStep: now + steps(ms) });
    if (animal.mode === 'alert') return { ...animal, alert, ...forage(calm.forageMs / 2) };
    if (animal.mode === 'wander') {
      const moved = { ...advance(animal, calm.pace), alert };
      if (moved.path.length > 0) return moved;
      return { ...moved, stops: animal.stops + 1, ...forage(calm.forageMs) };
    }
    const next = isOver ? stopOf(way, animal.stops + 1) : undefined;
    const path = next && findPath(world.grids[animal.pos.zone], animal.pos, next, PREY_RADIUS);
    return path ? { ...animal, alert, mode: 'wander', path: path.points } : { ...animal, alert };
  };

  /** Where it has been, for a nose that comes later. */
  const leaveTrail = (animal: PreyActor, now: number): PreyActor => {
    if (now % SAMPLE_STEPS !== 0) return animal;
    const { x, y } = animal.pos;
    const recent = animal.trail.filter(({ step }) => now - step < steps(hunt.scent.trailMs));
    const last = recent.at(-1);
    const hasMoved = !last || between(last, animal.pos) >= SAMPLE_DISTANCE;
    if (!hasMoved && recent.length === animal.trail.length) return animal;
    return { ...animal, trail: hasMoved ? [...recent, { x, y, step: now }] : recent };
  };

  const appear = (
    { player, world: { activeStep: now } }: State,
    { quest, kind, way }: LessonPrey,
    id: Id,
  ): PreyActor | undefined => {
    const place = arrivalOf(way, player.pos, hunt.lesson.distance);
    if (!place) return undefined;
    const { zone, x, y } = place;
    return {
      id,
      kind,
      pos: { zone, x, y },
      facing: { x: 0, y: 1 },
      mode: 'forage',
      untilStep: now + steps(calm.forageMs),
      path: [],
      stops: place === way[0] ? 0 : way.length - 1,
      alert: 0,
      trail: [],
      quest,
    };
  };

  return (
    state: State,
    { held: { move } }: { held: Readonly<{ move: Vec2 }> },
  ): { patch: Partial<GameState> } | undefined => {
    const now = state.world.activeStep;
    const { zone } = state.player.pos;
    const lesson = lessonOf(state);
    const zones = { ...state.world.zones };
    const ids = { nextId: state.world.nextId };
    let { preyAtStep } = state.tutorial;

    const { prey } = zones[zone];
    const alive: PreyActor[] = [];
    for (const animal of prey) {
      const lived = live(state, animal, move, lesson?.way ?? []);
      if (lived) alive.push(leaveTrail(lived, now));
      else if (animal.quest !== undefined) preyAtStep = now + steps(spawns.respawnDelayMs);
    }
    const isAbsent = !alive.some(({ quest }) => quest !== undefined);
    if (lesson?.isNeeded && isAbsent && lesson.way[0]?.zone === zone && now >= preyAtStep) {
      const animal = appear(state, lesson, allocateId(ids, 'animal'));
      if (animal) alive.push(leaveTrail(animal, now));
    }
    let hasChanged = alive.length !== prey.length || alive.some((one, at) => one !== prey[at]);
    if (hasChanged) zones[zone] = { ...zones[zone], prey: alive };
    // Nobody follows the prey of a lesson once the player has left.
    for (const other of ZONE_IDS) {
      if (other === zone || !zones[other].prey.some(({ quest }) => quest !== undefined)) continue;
      const wild = zones[other].prey.filter(({ quest }) => quest === undefined);
      zones[other] = { ...zones[other], prey: wild };
      hasChanged = true;
    }
    if (!hasChanged) return undefined;
    return {
      patch: {
        world: { ...state.world, zones, nextId: ids.nextId },
        tutorial: { ...state.tutorial, preyAtStep },
      },
    };
  };
}

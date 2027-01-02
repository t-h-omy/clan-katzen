import type { Balance } from '../core/balance.ts';
import { quantize, STEP_MS, TICKS_PER_DAY } from '../core/clock.ts';
import type { FactDraft } from '../core/commands.ts';
import type { Turn } from '../core/compass.ts';
import { turnBy } from '../core/compass.ts';
import type { PreyDef } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import { allocateId } from '../core/ids.ts';
import { reached } from '../core/levels.ts';
import type { GameState, PlayerAction, PreyActor, PreyItem, Vec2 } from '../core/state.ts';
import { tileAt } from '../world/grid.ts';
import { isLineClear } from '../world/path.ts';
import { shortOf } from '../world/portals.ts';
import { sweepCircle, throughCircle } from '../world/sweep.ts';
import type { World } from '../world/world.ts';
import type { FindBall } from './ball.ts';
import { BALL } from './ball.ts';
import { inOrder } from './compose.ts';
import { freeSpot, MAX_ON_GROUND } from './ground.ts';
import { gainXp } from './progression.ts';
import type { Phase, StepInput } from './session.ts';

type State = Readonly<GameState>;
type Pounce = Extract<PlayerAction, { kind: 'pounce' }>;

/** A cat jumps at prey that is up to so many times farther away than it can reach. */
const TEMPTED = 2;

/** What a jump would do now. */
export interface Aim {
  /** Unit vector. */
  direction: Vec2;
  /** As far as walls and passages allow. */
  length: number;
  /** The animal that it would catch where it stands now, or the ball of moss. */
  target: Id | undefined;
  /** The only prey in sight stands on the land of another clan. */
  isForeign: boolean;
}
/** Why the cat cannot jump now. */
export type HuntRefusal = 'busy' | 'exhausted' | 'tired';
export interface Hunting {
  /** Jumps, catches and misses. Belongs behind the movement of all animals. */
  phase: Phase;
  /** Without a direction that the player holds, the cat jumps where it looks. */
  aim: (state: State, held: Vec2) => Aim;
  refusal: (state: State) => HuntRefusal | undefined;
}

const at = (from: Vec2, direction: Vec2, distance: number): Vec2 => ({
  x: quantize(from.x + direction.x * distance),
  y: quantize(from.y + direction.y * distance),
});
const lengthOf = ({ x, y }: Vec2) => Math.sqrt(x * x + y * y);
const unit = (vector: Vec2, length: number): Vec2 => ({
  x: quantize(vector.x / length),
  y: quantize(vector.y / length),
});

/** Turns a direction toward another one, but never further than allowed. */
function turned(from: Vec2, to: Vec2, { cos, sin }: Turn): Vec2 {
  if (from.x * to.x + from.y * to.y >= cos) return to;
  const side = from.x * to.y - from.y * to.x >= 0 ? sin : -sin;
  return {
    x: quantize(from.x * cos - from.y * side),
    y: quantize(from.x * side + from.y * cos),
  };
}

/**
 * The hunting jump of GDD §6.3. It hits what its body reaches before any wall, without
 * chance. An animal and the piece it becomes change in one step, and its experience
 * comes with it. `isPractice` tells whether a miss belongs to the first hunt. The ball of
 * moss is hit like prey. Nobody has to take aim at it, and it also tells whether a jump is
 * still free.
 */
export function createHunt(
  world: World,
  balance: Balance,
  species: readonly PreyDef[],
  isPractice: (state: State) => boolean,
  ballOf: FindBall = () => undefined,
): Hunting {
  const { hunt, needs, movement, food, assists, progress, spawns } = balance;
  const { pounce } = hunt;
  const steps = (ms: number) => ms / STEP_MS;
  const duration = steps(pounce.windupMs + pounce.leapMs + pounce.recoveryMs);
  const cone = turnBy(pounce.coneDegrees);
  const none = turnBy(0);
  const usual = turnBy(pounce.correctionDegrees);
  const wide = turnBy(assists.hunt.aimDegrees);

  const birds = new Set(species.filter(({ canFly }) => canFly).map(({ id }) => id));
  const isInAir = ({ kind, mode }: PreyActor) => mode === 'flee' && birds.has(kind);
  const isOwnLand = ({ pos }: PreyActor) => {
    const grid = world.grids[pos.zone];
    return grid.foreign[tileAt(grid, pos)] !== 1;
  };
  /** Way along the jump until it touches what is there. Undefined if it passes by. */
  const contact = (from: Vec2, direction: Vec2, there: Vec2, since = 0) => {
    const span = throughCircle(from, direction, there, pounce.width / 2);
    return span && span[1] >= since ? Math.max(since, span[0]) : undefined;
  };
  /** The ball of moss, if it lies in this zone. */
  const ballIn = (state: State) => {
    const ball = ballOf(state);
    return ball?.pos.zone === state.player.pos.zone ? ball : undefined;
  };
  /** While a jump at it counts. */
  const toyIn = (state: State): Vec2 | undefined => {
    const ball = ballIn(state);
    return ball?.isQuarry ? ball.pos : undefined;
  };

  const aim: Hunting['aim'] = (state, held) => {
    const { player, settings } = state;
    const { pos } = player;
    const grid = world.grids[pos.zone];
    const strength = lengthOf(held);
    const wanted = strength >= movement.deadzone ? unit(held, strength) : player.facing;
    const level = reached(player.skills.hunt.xp, progress.xpLevels);
    const reach =
      pounce.range +
      pounce.rangePerLevel * (level - 1) +
      (settings.huntAssist ? assists.hunt.range : 0);

    const seen = state.world.zones[pos.zone].prey
      .filter((animal) => !isInAir(animal))
      .map((animal) => {
        const way = { x: animal.pos.x - pos.x, y: animal.pos.y - pos.y };
        const distance = lengthOf(way);
        return { animal, distance, to: distance > 0 ? unit(way, distance) : wanted };
      })
      .filter(
        ({ animal, distance, to }) =>
          distance <= reach * TEMPTED &&
          to.x * wanted.x + to.y * wanted.y >= cone.cos &&
          isLineClear(grid, pos, animal.pos, 0),
      )
      .sort((a, b) => a.distance - b.distance || (a.animal.id < b.animal.id ? -1 : 1));
    const prey = seen.find(({ animal }) => isOwnLand(animal));
    const help = !settings.aimAssist ? none : settings.huntAssist ? wide : usual;
    /** A cat turns to the ball by itself, unless the player holds another way. */
    const toBall = (ball: Vec2 | undefined): Vec2 | undefined => {
      const way = ball && { x: ball.x - pos.x, y: ball.y - pos.y };
      const distance = way ? lengthOf(way) : 0;
      if (!way || distance > reach * TEMPTED || !isLineClear(grid, pos, ball, 0)) return undefined;
      const to = distance > 0 ? unit(way, distance) : wanted;
      const isAway = strength >= movement.deadzone && to.x * wanted.x + to.y * wanted.y < 0;
      return isAway ? undefined : to;
    };
    const ball = prey ? undefined : toyIn(state);
    const play = toBall(ball);
    const direction = prey ? turned(wanted, prey.to, help) : (play ?? wanted);

    let length = sweepCircle(
      grid,
      pos,
      direction,
      prey || play ? reach : pounce.freeRange,
      movement.radius,
    );
    for (const portal of world.portals) {
      if (portal.zone === pos.zone) length = shortOf(portal, grid, pos, direction, length);
    }
    const mark = prey ? prey.animal.pos : ball;
    const touch = mark && contact(pos, direction, mark);
    return {
      direction,
      length: quantize(length),
      target: touch !== undefined && touch < length ? (prey?.animal.id ?? BALL) : undefined,
      isForeign: !prey && !play && seen.length > 0,
    };
  };

  const costOf = (state: State) => (ballIn(state)?.isFree ? 0 : needs.pounceCost);
  const refusal: Hunting['refusal'] = (state) => {
    const { action, energy, stamina } = state.player;
    if (action) return 'busy';
    if (energy <= 0) return 'exhausted';
    return stamina < costOf(state) ? 'tired' : undefined;
  };

  const start: Phase = (state, { commands }) => {
    const command = commands.find(({ type }) => type === 'AttackOrPounce');
    if (command?.type !== 'AttackOrPounce' || refusal(state)) return undefined;
    const { player } = state;
    const { direction, length } = aim(state, command.direction);
    const ids = { ...state.world };
    const { x, y } = player.pos;
    const action: Pounce = {
      kind: 'pounce',
      id: allocateId(ids, 'attack'),
      startStep: ids.activeStep,
      from: { x, y },
      direction,
      length,
    };
    return {
      patch: {
        world: ids,
        player: {
          ...player,
          action,
          facing: direction,
          stamina: quantize(player.stamina - costOf(state)),
          regenAtStep: ids.activeStep + steps(needs.regenDelayMs),
        },
      },
    };
  };

  /** The animal becomes a piece of prey, in the bag or where it was caught. */
  const seize = (state: State, animal: PreyActor): ReturnType<Phase> => {
    const { player, tick, day } = state;
    const { kind, pos } = animal;
    const ids = { ...state.world };
    const id = allocateId(ids, 'prey');
    const portions = species.find((def) => def.id === kind)?.portions ?? 1;
    const item: PreyItem = {
      id,
      kind,
      remainingPortions: portions,
      caughtAtTick: tick,
      spoilAtTick: (day - 1 + food.spoilDays) * TICKS_PER_DAY,
      rootCatchId: id,
      source: 'player',
      actorId: 'player',
    };
    const here = ids.zones[pos.zone];
    const isCarried = player.prey.length < food.preySlots;
    const lying = isCarried
      ? []
      : [{ item, pos: freeSpot(world, movement.radius, pos, here.ground) }];
    ids.zones = {
      ...ids.zones,
      [pos.zone]: {
        ...here,
        prey: here.prey.filter((other) => other !== animal),
        ground: [...here.ground, ...lying],
      },
    };
    const isNew = !player.species.includes(kind);
    const preyAtStep = ids.activeStep + steps(spawns.respawnDelayMs);
    return inOrder<undefined>(
      () => ({
        patch: {
          world: ids,
          player: {
            ...player,
            prey: isCarried ? [...player.prey, item] : player.prey,
            species: isNew ? [...player.species, kind] : player.species,
          },
          ...(animal.quest !== undefined && { tutorial: { ...state.tutorial, preyAtStep } }),
        },
        facts: [
          {
            type: 'preyCaught',
            actor: 'player',
            payload: { preyId: animal.id, itemId: id, kind, portions },
          },
        ],
      }),
      (now) =>
        gainXp(now, 'hunt', progress.xpFromCatch + (isNew ? progress.xpFromSpecies : 0), balance),
    )(state, undefined);
  };

  const leap: Phase = (state) => {
    const { player, world: here, tutorial } = state;
    const { action } = player;
    if (action?.kind !== 'pounce' || action.outcome) return undefined;
    const { from, direction, length } = action;
    const since = (here.activeStep - action.startStep) * STEP_MS;
    const share = (ms: number) => Math.min(1, Math.max(0, (ms - pounce.windupMs) / pounce.leapMs));
    const [before, after] = [share(since) * length, share(since + STEP_MS) * length];
    const isDown = since + STEP_MS >= pounce.windupMs + pounce.leapMs;
    if (since + STEP_MS <= pounce.windupMs) return undefined;

    const { prey, ground } = here.zones[player.pos.zone];
    const hasRoom = player.prey.length < food.preySlots || ground.length < MAX_ON_GROUND;
    // The end of an interval belongs to the next one, so a wall at the same distance wins.
    const hits = prey
      .filter((animal) => hasRoom && isOwnLand(animal) && !isInAir(animal))
      .flatMap((animal) => {
        const way = contact(from, direction, animal.pos, before);
        return way !== undefined && way < after ? [{ animal, way }] : [];
      })
      .sort((a, b) => a.way - b.way || (a.animal.id < b.animal.id ? -1 : 1));
    const [hit] = hits;
    const ball = hit ? undefined : toyIn(state);
    const play = ball && contact(from, direction, ball, before);
    const isPlay = play !== undefined && play < after;
    const end = hit ? hit.way : isPlay ? play : undefined;
    const way = end === undefined ? after : quantize(end);
    const outcome = end !== undefined ? 'caught' : isDown ? 'missed' : undefined;
    const facts: FactDraft[] =
      way > before
        ? [{ type: 'moved', actor: 'player', payload: { distance: quantize(way - before) } }]
        : [];
    if (outcome === 'missed' || isPlay) {
      const type = isPlay ? 'ballCaught' : 'missed';
      facts.push({ type, actor: 'player', payload: { attackId: action.id } });
    }
    const misses = tutorial.misses + (outcome === 'missed' && isPractice(state) ? 1 : 0);
    return inOrder<undefined>(
      () => ({
        patch: {
          player: {
            ...player,
            pos: { zone: player.pos.zone, ...at(from, direction, way) },
            action: {
              ...action,
              ...(outcome && { outcome }),
              ...(end !== undefined && { length: way }),
            },
          },
          ...(misses > tutorial.misses && { tutorial: { ...tutorial, misses } }),
        },
        facts,
      }),
      (now) => hit && seize(now, hit.animal),
    )(state, undefined);
  };

  /** The paws answer again with the first step after the last one of the jump. */
  const finish: Phase = (state) => {
    const { action, ...player } = state.player;
    if (action?.kind !== 'pounce') return undefined;
    const passed = state.world.activeStep + 1 - action.startStep;
    return passed < duration ? undefined : { patch: { player } };
  };

  return { aim, refusal, phase: inOrder<StepInput>(start, leap, finish) };
}

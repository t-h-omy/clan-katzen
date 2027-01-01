import type { Balance } from '../game/core/balance.ts';
import { STEP_MS } from '../game/core/clock.ts';
import type { DomainFact } from '../game/core/commands.ts';
import { COMPASS } from '../game/core/compass.ts';
import type { ContentPack } from '../game/core/content.ts';
import { PILE } from '../game/core/content.ts';
import type { Id } from '../game/core/ids.ts';
import type {
  SceneEffect,
  SceneFrame,
  SceneLeap,
  ScenePrey,
  SceneSmell,
} from '../game/core/stage.ts';
import type { GameState, PreyActor, PreyKind, Vec2 } from '../game/core/state.ts';
import type { Aim, Hunting } from '../game/systems/hunt.ts';
import type { Scent, Smell } from '../game/systems/scent.ts';
import { spread } from '../game/systems/scent.ts';
import type { Moment } from './cast.ts';

type State = Readonly<GameState>;
type Seen = Pick<SceneFrame, 'prey' | 'aim' | 'smells' | 'wind' | 'effects'>;

/** So long something short can be seen at most. */
const KEEP_MS = { caught: 600, missed: 600, delivered: 600, bond: 1600 };
/** Several pieces glide to the pile one after another. */
const NEXT_MS = 90;
/** This close to an animal in sight a point of its trail would only cover it, in tiles. */
const BESIDE = 0.7;
/** Longer ways between two steps are no walk. */
const JUMP = 1;
/** Here nobody hunts, so nobody has to watch the wind. */
const PEACEFUL = ['camp', 'clearing'];
const SMELLS = {
  none: [],
  prey: ['prey'],
  herb: ['herb'],
  both: ['prey', 'herb'],
} as const satisfies Record<string, readonly Smell['kind'][]>;

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const NOTICE = { forage: 0, wander: 0, alert: 1, startled: 2, flee: 2 } as const;

export interface HuntView {
  show: (moment: Moment & { nowMs: number }) => Seen;
  /** Undefined unless the player jumps. */
  leapOf: (moment: Pick<Moment, 'state' | 'was' | 'share'>) => SceneLeap | undefined;
  /** The animal that a jump would catch, also while the cat is too tired for one. */
  quarry: (state: State) => PreyKind | undefined;
  /** Kinds of what the player smells now. The same list for the same kinds. */
  smelled: (state: State) => readonly Smell['kind'][];
  /** Keeps what has just happened for as long as it can be seen. */
  hear: (facts: readonly DomainFact[], state: State, was: State) => void;
}

/** Turns what the simulation knows about the hunt into what can be seen of it. */
export function createHuntView({
  hunting,
  scent,
  content,
  balance: {
    hunt,
    weather,
    progress: { bondTiers },
  },
  held,
  points,
}: {
  hunting: Pick<Hunting, 'aim' | 'refusal'>;
  scent: Pick<Scent, 'smells'>;
  content: Pick<ContentPack, 'herbSpots' | 'pois'>;
  balance: Pick<Balance, 'hunt' | 'weather' | 'progress'>;
  /** The direction that the player holds. */
  held: () => Vec2;
  /** How many points of a trail the player wants to see. */
  points: () => number;
}): HuntView {
  const { windupMs, leapMs, recoveryMs } = hunt.pounce;
  const pile = content.pois.find(({ id }) => id === PILE);
  const tierOf = (bond: number) => bondTiers.filter((from) => bond >= from).length;
  let last = 0;
  let effects: (Omit<SceneEffect, 'startMs'> & { startMs: number | undefined })[] = [];

  /** Both are asked several times about the same moment. */
  let aimed: { state: State; x: number; y: number; aim: Aim } | undefined;
  /** Nothing during a jump. */
  const aimOf = (state: State): Aim | undefined => {
    if (state.player.action) return undefined;
    const { x, y } = held();
    if (aimed?.state !== state || aimed.x !== x || aimed.y !== y) {
      aimed = { state, x, y, aim: hunting.aim(state, { x, y }) };
    }
    return aimed.aim;
  };
  let sniffed: { state: State; smells: readonly Smell[] } | undefined;
  const smellsOf = (state: State): readonly Smell[] => {
    if (sniffed?.state !== state) sniffed = { state, smells: scent.smells(state) };
    return sniffed.smells;
  };

  const animals = ({ player, world }: State): readonly PreyActor[] =>
    world.zones[player.pos.zone].prey;
  const preyAt = ({ state, was, share, isStill }: Moment): ScenePrey[] =>
    animals(state).map(({ id, kind, pos, facing, mode }) => {
      const before = was.world.zones[pos.zone].prey.find((other) => other.id === id)?.pos ?? pos;
      const isWalk = Math.hypot(pos.x - before.x, pos.y - before.y) < JUMP;
      const from = isWalk ? before : pos;
      const isMoving = !isStill && (from.x !== pos.x || from.y !== pos.y);
      return {
        id,
        kind,
        pos: { x: mix(from.x, pos.x, share), y: mix(from.y, pos.y, share) },
        facing,
        gait: !isMoving ? 'still' : mode === 'flee' ? 'flee' : 'walk',
        notice: NOTICE[mode],
      };
    });
  const scentAt = (state: State, prey: readonly ScenePrey[]): SceneSmell[] | undefined => {
    if (!state.player.scent.isOn) return undefined;
    const lastingSteps = (hunt.scent.trailMs * weather[state.weather].trail) / STEP_MS;
    const placeOf = (id: Id): Vec2 | undefined => {
      const { x, y } =
        prey.find((animal) => animal.id === id)?.pos ??
        content.herbSpots.find((spot) => spot.id === id) ??
        {};
      return x === undefined || y === undefined ? undefined : { x, y };
    };
    return smellsOf(state).map(({ id, kind, direction, isClose, trail }) => {
      const pos = isClose ? placeOf(id) : undefined;
      const behind = pos
        ? trail.filter(({ x, y }) => Math.hypot(x - pos.x, y - pos.y) >= BESIDE)
        : trail;
      return {
        id,
        kind,
        direction,
        pos,
        trail: spread(behind, points()).map(({ x, y, step }) => ({
          x,
          y,
          age: Math.min(1, (state.world.activeStep - step) / lastingSteps),
        })),
      };
    });
  };

  return {
    quarry(state) {
      const target = aimOf(state)?.target;
      return animals(state).find(({ id }) => id === target)?.kind;
    },
    smelled(state) {
      const kinds = new Set(smellsOf(state).map(({ kind }) => kind));
      if (kinds.size > 1) return SMELLS.both;
      if (kinds.has('prey')) return SMELLS.prey;
      return kinds.has('herb') ? SMELLS.herb : SMELLS.none;
    },
    leapOf({ state, was, share }) {
      const action = state.player.action ?? was.player.action;
      if (action?.kind !== 'pounce') return undefined;
      const step = mix(was.world.activeStep, state.world.activeStep, share);
      const passedMs = (step - action.startStep) * STEP_MS;
      if (passedMs < windupMs) return { phase: 'coil', share: passedMs / windupMs };
      const [flownMs, before] = [passedMs - windupMs, was.player.action];
      // Whoever has caught something comes down at once.
      const isDown = before?.kind === 'pounce' && before.outcome !== undefined;
      if (!isDown && flownMs < leapMs) return { phase: 'air', share: flownMs / leapMs };
      return { phase: 'land', share: Math.min(1, Math.max(0, (flownMs - leapMs) / recoveryMs)) };
    },
    hear(facts, state, was) {
      const { x, y } = state.player.pos;
      const add = (effect: Omit<SceneEffect, 'id' | 'startMs'>) => {
        last += 1;
        effects.push({ id: last, startMs: undefined, ...effect });
      };
      for (const { type, payload } of facts) {
        if (type === 'preyCaught') {
          const animal = animals(was).find(({ id }) => id === payload.preyId);
          const isTaken = state.player.prey.some(({ id }) => id === payload.itemId);
          // With a full bag it stays where it is, as a thing of its own.
          const glide = { kind: payload.kind, to: { x, y } };
          add({ kind: 'caught', pos: animal?.pos ?? { x, y }, ...(isTaken && { glide }) });
        }
        if (type === 'missed') add({ kind: 'missed', pos: { x, y } });
        if (type === 'bondChanged' && tierOf(payload.after) > tierOf(payload.before)) {
          const friend = state.npcs[payload.npc];
          if (friend?.pos.zone === state.player.pos.zone) {
            add({ kind: 'bond', pos: friend.pos, cat: friend.id });
          }
        }
        if (type === 'preyDeposited' && payload.source === 'player' && pile) {
          const kind = was.player.prey.find(({ id }) => id === payload.itemId)?.kind;
          if (kind) add({ kind: 'delivered', pos: { x, y }, glide: { kind, to: pile } });
        }
      }
    },
    show(moment) {
      const { state, nowMs, isStill } = moment;
      const { zone } = state.player.pos;
      // Nothing begins behind a panel. A jump reaches its end one step after it is known.
      if (!isStill) {
        let startMs = nowMs + STEP_MS;
        effects = effects.map((effect) => {
          if (effect.startMs !== undefined) return effect;
          const next = { ...effect, startMs };
          if (effect.kind === 'delivered') startMs += NEXT_MS;
          return next;
        });
      }
      effects = effects.filter(({ kind, startMs = nowMs }) => nowMs - startMs < KEEP_MS[kind]);
      const prey = preyAt(moment);
      const isAble = !isStill && hunting.refusal(state) === undefined;
      const aimAt = isAble ? aimOf(state) : undefined;
      const target = prey.find(({ id }) => id === aimAt?.target);
      return {
        prey,
        aim: aimAt &&
          target && { direction: aimAt.direction, length: aimAt.length, target: target.pos },
        smells: scentAt(state, prey),
        wind: PEACEFUL.includes(zone) ? undefined : COMPASS[state.windDirection],
        effects: effects.flatMap(({ startMs, ...effect }) =>
          startMs === undefined ? [] : [{ ...effect, startMs }],
        ),
      };
    },
  };
}

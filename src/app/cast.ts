import type { CampLife, Goal } from '../game/ai/camp.ts';
import { isSettled, NOTICE } from '../game/ai/camp.ts';
import { STEP_MS } from '../game/core/clock.ts';
import type { NpcDef } from '../game/core/content.ts';
import type { Id } from '../game/core/ids.ts';
import { offsetOf } from '../game/core/ids.ts';
import type { Rest, SceneCat } from '../game/core/stage.ts';
import type { GameState, NpcState, Vec2 } from '../game/core/state.ts';

type State = Readonly<GameState>;

const seconds = (count: number) => (count * 1000) / STEP_MS;
const MEAL = seconds(4);
/** A round of washing. Those who like it wash for half of the time, the others now and then. */
const WASH = { every: seconds(26), much: seconds(13), little: seconds(5) };
/** GDD §16.3: after so long without anything to do the own cat washes itself or turns its ears. */
const BORED_MS = 8000;
const PASTIME: readonly (readonly [rest: Rest, ms: number])[] = [
  ['sit', 1200],
  ['groom', 4200],
  ['sit', 2400],
  ['listen', 2000],
  ['sit', 3200],
];
const PASTIME_MS = PASTIME.reduce((sum, [, ms]) => sum + ms, 0);
/** Longer ways between two steps are no walk. */
const JUMP = 1;

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const between = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
export const facingTo = (from: Vec2, to: Vec2): Vec2 => {
  const distance = between(from, to) || 1;
  return { x: (to.x - from.x) / distance, y: (to.y - from.y) / distance };
};

/** What the own cat does by itself. It stops as soon as the player does anything. */
export function pastimeAfter(idleMs: number): Rest | undefined {
  if (idleMs < BORED_MS) return undefined;
  let leftMs = (idleMs - BORED_MS) % PASTIME_MS;
  return PASTIME.find(([, ms]) => (leftMs -= ms) < 0)?.[0];
}

export interface Moment {
  state: State;
  /** One step earlier. */
  was: State;
  /** How much of that step has passed. */
  share: number;
  /** The game is paused or over. */
  isStill: boolean;
  /** Who listens or speaks to the player. */
  partner: Id | undefined;
}
export interface Cast {
  /** All cats of the clan around the player, as they are seen at this moment. */
  show: (moment: Moment) => SceneCat[];
  /** A cat has just got its meal and eats for a while. */
  feed: (npc: Id, step: number) => void;
}

/** Turns what the simulation knows about the cats into what can be seen of them. */
export function createCast(campLife: CampLife, npcs: readonly NpcDef[]): Cast {
  const meals = new Map<Id, number>();

  const restOf = (state: State, cat: NpcState, goal: Goal | undefined): Rest | undefined => {
    const { activeStep } = state.world;
    if (activeStep < (meals.get(cat.id) ?? 0) + MEAL && meals.has(cat.id)) return 'eat';
    if (!goal || !isSettled(cat, goal)) return undefined;
    const { habit, watches } = goal;
    if (habit === 'sleep') return 'sleep';
    const isAlone = !watches && between(cat.pos, state.player.pos) > NOTICE;
    const isWashing =
      (activeStep + offsetOf(cat.id, WASH.every)) % WASH.every <
      (habit === 'groom' ? WASH.much : WASH.little);
    if (isAlone && isWashing) return 'groom';
    return habit === 'sit' || habit === 'groom' ? 'sit' : undefined;
  };

  return {
    show({ state, was, share, isStill, partner }) {
      const { zone } = state.player.pos;
      const day = campLife(state);
      // In the order of the catalog, because a loaded game knows its cats in another one.
      return npcs.flatMap((def): SceneCat[] => {
        const cat = state.npcs[def.id];
        if (cat?.pos.zone !== zone) return [];
        const before = was.npcs[cat.id]?.pos ?? cat.pos;
        const isWalk = before.zone === zone && between(before, cat.pos) < JUMP;
        const from = isWalk ? before : cat.pos;
        const goal = cat.binding?.kind === 'companion' ? undefined : day.goalOf(cat);
        const pos = { x: mix(from.x, cat.pos.x, share), y: mix(from.y, cat.pos.y, share) };
        const isPartner = cat.id === partner;
        const moving = !isStill && between(from, cat.pos) > 0;
        const rest = restOf(state, cat, goal);
        const isStalking = goal?.habit === 'stalk' && isSettled(cat, goal);
        return [
          {
            id: cat.id,
            look: def.look,
            pos,
            // Whoever is spoken to wakes up and turns around.
            facing: isPartner ? facingTo(pos, state.player.pos) : cat.facing,
            gait: isStalking && !isPartner ? 'crouch' : cat.gait,
            moving: moving && !isPartner,
            rest: isPartner && rest === 'sleep' ? 'sit' : rest,
            young: def.role === 'kit',
          },
        ];
      });
    },
    feed: (npc, step) => {
      meals.set(npc, step);
    },
  };
}

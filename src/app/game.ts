import { balance } from '../game/balance/config.ts';
import { content } from '../game/content/index.ts';
import { CAST_NAMES } from '../game/content/names.ts';
import type { CreatorDraft } from '../game/core/creator.ts';
import type { GameState } from '../game/core/state.ts';
import { createFollowing } from '../game/ai/follow.ts';
import { createClock } from '../game/systems/calendar.ts';
import { createDiscovery } from '../game/systems/discovery.ts';
import { createMotion, isOpenZone } from '../game/systems/motion.ts';
import { createNeeds } from '../game/systems/needs.ts';
import { newGame } from '../game/systems/new-game.ts';
import { createSession } from '../game/systems/session.ts';
import { createTracking } from '../game/systems/tracking.ts';
import { createWorld } from '../game/world/world.ts';
import type { PlaySetup, RunningPlay } from './play.ts';
import { createPlay } from './play.ts';
import { randomSeed } from './random.ts';

/** Open sand between the gate and the high rock. */
const START = { zone: 'camp', x: 24, y: 20 } as const;

export const firstState = (draft: CreatorDraft): GameState =>
  newGame({ draft, seed: randomSeed(), start: START, takenNames: CAST_NAMES }, balance, content);

const world = createWorld(content);
const movement = createMotion(world, balance, isOpenZone);
const ai = createFollowing(world, balance);
const clock = createClock(balance);
const needs = createNeeds(balance);
const interactions = createDiscovery(content.pois, balance.movement.discoveryRange);
const tracking = createTracking(content, balance.movement.interactionRange);

let generations = 0;
export function startPlay(
  state: GameState,
  setup: Omit<PlaySetup, 'session' | 'world' | 'content' | 'balance'>,
): RunningPlay {
  generations += 1;
  const versions = { catalogVersion: content.version, balanceVersion: balance.version };
  const rules = { versions, movement, ai, interactions, clock, needs, ...tracking };
  const session = createSession(state, rules, generations);
  return createPlay({ ...setup, session, world, content, balance });
}

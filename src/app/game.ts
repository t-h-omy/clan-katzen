import { balance } from '../game/balance/config.ts';
import { content } from '../game/content/index.ts';
import { CAST_NAMES } from '../game/content/names.ts';
import type { CreatorDraft } from '../game/core/creator.ts';
import type { GameState } from '../game/core/state.ts';
import { createFollowing } from '../game/ai/follow.ts';
import { createBoundary, createClock } from '../game/systems/calendar.ts';
import { createDiscovery } from '../game/systems/discovery.ts';
import { createMotion, isOpenZone } from '../game/systems/motion.ts';
import { createNeeds } from '../game/systems/needs.ts';
import { newGame } from '../game/systems/new-game.ts';
import { createResting } from '../game/systems/rest.ts';
import type { Rules } from '../game/systems/session.ts';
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
const boundary = createBoundary(balance);
const clock = createClock(boundary);
const needs = createNeeds(balance);
const interactions = createDiscovery(content.pois, balance.movement.discoveryRange);
const tracking = createTracking(content, balance.movement.interactionRange);
// No lesson can be ready before the quest engine exists, so tutorial nights stay locked.
const resting = createResting(balance, content.pois);

/** The rules of the running game, shared with headless tests. */
export const gameRules: Readonly<Rules> = {
  versions: { catalogVersion: content.version, balanceVersion: balance.version },
  movement,
  ai,
  interactions,
  clock,
  needs,
  boundary,
  rest: resting.rule,
  ...tracking,
};

let generations = 0;
export function startPlay(
  state: GameState,
  setup: Omit<PlaySetup, 'session' | 'world' | 'content' | 'balance' | 'resting'>,
): RunningPlay {
  generations += 1;
  const session = createSession(state, gameRules, generations);
  return createPlay({ ...setup, session, world, content, balance, resting });
}

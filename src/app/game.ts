import { balance } from '../game/balance/config.ts';
import { content } from '../game/content/index.ts';
import { CAST_NAMES } from '../game/content/names.ts';
import type { CreatorDraft } from '../game/core/creator.ts';
import type { Session } from '../game/core/session.ts';
import type { GameState } from '../game/core/state.ts';
import { createFollowing } from '../game/ai/follow.ts';
import { createDiscovery } from '../game/systems/discovery.ts';
import { createMotion, isOpenZone } from '../game/systems/motion.ts';
import { newGame } from '../game/systems/new-game.ts';
import { createSession } from '../game/systems/session.ts';
import { createWorld } from '../game/world/world.ts';
import { randomSeed } from './random.ts';

/** Open sand between the gate and the high rock. */
const START = { zone: 'camp', x: 24, y: 20 } as const;

export const firstState = (draft: CreatorDraft): GameState =>
  newGame({ draft, seed: randomSeed(), start: START, takenNames: CAST_NAMES }, balance, content);

export const world = createWorld(content);
const movement = createMotion(world, balance, isOpenZone);
const ai = createFollowing(world, balance);
const interactions = createDiscovery(content.pois, balance.movement.discoveryRange);

let generations = 0;
export function startSession(state: GameState): Session {
  generations += 1;
  const versions = { catalogVersion: content.version, balanceVersion: balance.version };
  return createSession(state, { versions, movement, ai, interactions }, generations);
}

import { balance } from '../game/balance/config.ts';
import { content } from '../game/content/index.ts';
import { CAST_NAMES } from '../game/content/names.ts';
import type { ZoneDef } from '../game/core/content.ts';
import type { CreatorDraft } from '../game/core/creator.ts';
import type { GameState, ZoneId } from '../game/core/state.ts';
import { newGame } from '../game/systems/new-game.ts';
import { createSession } from '../game/systems/session.ts';
import { zonePicture } from '../ui/game/terrain.ts';
import type { PlaySetup, RunningPlay } from './play.ts';
import { createPlay } from './play.ts';
import { randomSeed } from './random.ts';
import {
  campLife,
  collecting,
  drinking,
  food,
  forecast,
  gameRules,
  hunting,
  resting,
  scent,
  talks,
  world,
} from './rules.ts';

/** Open sand between the gate and the high rock. */
const START = { zone: 'camp', x: 24, y: 20 } as const;

export const firstState = (draft: CreatorDraft): GameState =>
  newGame({ draft, seed: randomSeed(), start: START, takenNames: CAST_NAMES }, balance, content);

/** Where a new game begins, and where the last one goes on. */
export const firstZones = (last?: ZoneId): ZoneDef[] =>
  content.zones.filter(({ id }) => id === START.zone || id === last);
const maps = [...content.zones];
/** Does the next piece of what every game needs. Every picture of the title has time for one. */
export function prepareNext(): void {
  if (world.prepareNext()) return;
  const zone = maps.shift();
  if (zone) zonePicture(zone);
}

/** What every game shares. */
const shared = {
  world,
  content,
  balance,
  resting,
  food,
  collecting,
  forecast,
  campLife,
  talks,
  hunting,
  scent,
  drinking,
};
let generations = 0;
export function startPlay(
  state: GameState,
  setup: Omit<PlaySetup, 'session' | keyof typeof shared>,
): RunningPlay {
  generations += 1;
  // Nobody notices this moment while a game loads. During play it would freeze the picture.
  world.prepare();
  const session = createSession(state, gameRules, generations);
  return createPlay({ ...setup, ...shared, session });
}

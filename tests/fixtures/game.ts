import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { emptyDraft } from '../../src/game/core/creator.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { newGame, stateRules } from '../../src/game/systems/new-game.ts';

export const rulesForState = stateRules(balance, content);

/** Slice fixture: seed 41, normal difficulty, "Mondpfote". */
export function sliceGame(): GameState {
  const draft = { ...emptyDraft(), name: 'Mond' };
  draft.settings.aimAssist = false;
  const start = { zone: 'camp', x: 24, y: 20 } as const;
  return newGame({ draft, seed: 41, start, takenNames: [] }, balance, content);
}

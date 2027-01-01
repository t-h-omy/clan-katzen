import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { calendarAt, tickAt, TICKS_PER_DAY } from '../../src/game/core/clock.ts';
import { emptyDraft } from '../../src/game/core/creator.ts';
import { allocateId } from '../../src/game/core/ids.ts';
import { openLedger } from '../../src/game/core/ledger.ts';
import type { GameState, Position, PreyItem, PreyKind, Vec2 } from '../../src/game/core/state.ts';
import { newGame, stateRules } from '../../src/game/systems/new-game.ts';
import { joinLessons } from '../../src/game/systems/quests.ts';

export const rulesForState = stateRules(balance, content);

/** Slice fixture: seed 41, normal difficulty, "Mondpfote". */
export function sliceGame(): GameState {
  const draft = { ...emptyDraft(), name: 'Mond' };
  draft.settings.aimAssist = false;
  const start = { zone: 'camp', x: 24, y: 20 } as const;
  return newGame({ draft, seed: 41, start, takenNames: [] }, balance, content);
}

/** The training is over and nobody waits for the player any more. */
export function finishTraining(state: GameState, stage: GameState['tutorial']['stage'] = 'done') {
  state.tutorial.stage = stage;
  state.quests = {};
  Object.assign(state, joinLessons(state, content.quests));
  // Every game earns this one with its first steps.
  state.chronicle.achievements = [{ id: 'A05', day: 1 }];
}

/** Free play at this moment. Nothing that the day should have brought has happened yet. */
export function freeGame(day: number, minute: number): GameState {
  const state = sliceGame();
  finishTraining(state);
  state.tick = tickAt(day, minute);
  return Object.assign(state, calendarAt(state.tick));
}

/** An intact piece of prey that the player caught just now. */
export function caught(
  state: GameState,
  kind: PreyKind = 'mouse',
  changes: Partial<PreyItem> = {},
): PreyItem {
  const id = allocateId(state.world, 'prey');
  return {
    id,
    kind,
    remainingPortions: rulesForState.preyPortions[kind],
    caughtAtTick: state.tick,
    spoilAtTick: (state.day - 1 + rulesForState.spoilDays) * TICKS_PER_DAY,
    rootCatchId: id,
    source: 'player',
    actorId: 'player',
    ...changes,
  };
}

/** Puts a piece on the ground, so many tiles beside the cat. */
export function lay(
  state: GameState,
  kind: PreyKind,
  by: Vec2,
  changes: Partial<PreyItem> = {},
): { item: PreyItem; pos: Position } {
  const item = caught(state, kind, changes);
  const { zone, x, y } = state.player.pos;
  const pos = { zone, x: x + by.x, y: y + by.y };
  state.world.zones[zone].ground.push({ item, pos });
  return { item, pos };
}

/** Puts that many mice of today into the pile, as if the day had begun with them. */
export function stock(state: GameState, portions: number): void {
  state.freshKill = Array.from({ length: portions }, () => caught(state, 'mouse'));
  state.schedule.daily = openLedger(portions, state.player.reputation);
}

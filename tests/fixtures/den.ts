import { campLife, withSupply } from '../../src/app/rules.ts';
import { settleCats } from '../../src/game/ai/camp.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import type { GameState, Position } from '../../src/game/core/state.ts';
import { standsAt } from '../../src/game/world/validate-maps.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { finishTraining, sliceGame } from './game.ts';

const STEPS_PER_HOUR = 750;
const world = createWorld(content);

/** A free spot in reach of this place. */
export function spotAt(id: string): Position {
  const place = content.pois.find((poi) => poi.id === id);
  if (!place) throw new Error(`no place ${id}`);
  const [spot] = standsAt(world, place, balance.movement.interactionRange);
  if (!spot) throw new Error(`nobody can stand at ${id}`);
  return { zone: place.zone, ...spot };
}

/**
 * The same day at this time. The clan has eaten so far, and all are where this time finds
 * them, so none of them walks through a test.
 */
export function laterToday(state: GameState, minute: number): GameState {
  state.tick = tickAt(state.day, minute);
  Object.assign(state, calendarAt(state.tick));
  state.schedule.lastBoundary = state.tick - (state.tick % STEPS_PER_HOUR);
  return settleCats(withSupply(state), campLife);
}
/** Free play after the tutorial, standing at the apprentice den. */
export function atDen(day: number, minute: number, place = 'apprenticeDen'): GameState {
  const state = sliceGame();
  finishTraining(state);
  state.player.pos = spotAt(place);
  state.day = day;
  return laterToday(state, minute);
}

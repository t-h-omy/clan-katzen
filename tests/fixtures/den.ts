import { withSupply } from '../../src/app/rules.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import type { GameState, Position } from '../../src/game/core/state.ts';
import { standsAt } from '../../src/game/world/validate-maps.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { sliceGame } from './game.ts';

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

/** Free play after the tutorial, standing at the apprentice den. The clan has eaten so far. */
export function atDen(day: number, minute: number, place = 'apprenticeDen'): GameState {
  const state = sliceGame();
  state.tutorial.stage = 'done';
  state.player.pos = spotAt(place);
  state.tick = tickAt(day, minute);
  Object.assign(state, calendarAt(state.tick));
  state.schedule.lastBoundary = state.tick - (state.tick % STEPS_PER_HOUR);
  return withSupply(state);
}

import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { standsAt } from '../../src/game/world/validate-maps.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { sliceGame } from './game.ts';

const STEPS_PER_HOUR = 750;
const world = createWorld(content);

/** Free play after the tutorial, standing at the apprentice den. */
export function atDen(day: number, minute: number): GameState {
  const state = sliceGame();
  state.tutorial.stage = 'done';
  const den = content.pois.find(({ id }) => id === 'apprenticeDen');
  if (!den) throw new Error('den missing');
  const [spot] = standsAt(world, den, balance.movement.interactionRange);
  if (!spot) throw new Error('no place to stand at the den');
  state.player.pos = { zone: 'camp', ...spot };
  state.tick = tickAt(day, minute);
  Object.assign(state, calendarAt(state.tick));
  state.schedule.lastBoundary = state.tick - (state.tick % STEPS_PER_HOUR);
  return state;
}

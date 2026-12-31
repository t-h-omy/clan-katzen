import { content } from '../../src/game/content/index.ts';
import { TICKS_PER_DAY } from '../../src/game/core/clock.ts';
import { allocateId } from '../../src/game/core/ids.ts';
import type { GameState, PreyItem } from '../../src/game/core/state.ts';
import { atDen } from './den.ts';
import { caught } from './game.ts';

/** Prey from the day before. It spoils with the next morning. */
export const ofYesterday = ({ day, tick }: GameState): Partial<PreyItem> => ({
  caughtAtTick: tick - TICKS_PER_DAY,
  spoilAtTick: day * TICKS_PER_DAY,
});

/** At this place with a full bag: four pieces with seven portions, and two herbs. */
export function loaded(place: string, day: number, minute: number): GameState {
  const state = atDen(day, minute, place);
  state.player.prey = [
    caught(state, 'rabbit'),
    caught(state, 'mouse', ofYesterday(state)),
    caught(state, 'thrush', { remainingPortions: 1 }),
    caught(state, 'squirrel'),
  ];
  state.player.herbs = ['cobweb1', 'marigold1'].map((spotId) => {
    const spot = content.herbSpots.find(({ id }) => id === spotId);
    if (!spot) throw new Error(`no herb at ${spotId}`);
    const zone = state.world.zones[spot.zone];
    zone.visited = true;
    zone.spots.push({ id: spotId, readyDay: day + 2 });
    const id = allocateId(state.world, 'herb');
    return { id, kind: spot.herb, spotId, gatheredTick: state.tick };
  });
  return state;
}

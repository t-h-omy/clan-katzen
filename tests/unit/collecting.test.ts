import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import type { Command, FactDraft, ModalCommand } from '../../src/game/core/commands.ts';
import type { GameState, NpcState } from '../../src/game/core/state.ts';
import { createBoundary } from '../../src/game/systems/calendar.ts';
import { createCollecting, GATHER } from '../../src/game/systems/collecting.ts';
import { createHerbs } from '../../src/game/systems/herbs.ts';
import { calendarIntervals } from '../../src/game/world/calendar.ts';
import { standsAt } from '../../src/game/world/validate-maps.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { caught, freeGame, rulesForState } from '../fixtures/game.ts';

const world = createWorld(content);
const collecting = createCollecting(balance, content);
const herbs = createHerbs(balance, content);
const handle = createBoundary(herbs.tasks);
const reach = balance.movement.interactionRange;
const still = { move: { x: 0, y: 0 }, sprint: false, crouch: false };

function act(state: GameState, ...commands: Command[]): { state: GameState; facts: FactDraft[] } {
  const before = structuredClone(state);
  const change = collecting.phase(state, { held: still, commands });
  expect(state).toEqual(before);
  const next = { ...state, ...change?.patch };
  const checked = checkState(structuredClone(next), rulesForState);
  expect(checked.ok ? [] : checked.problems).toEqual([]);
  return { state: next, facts: change?.facts ?? [] };
}
function until(from: GameState, day: number, minute: number): GameState {
  let state = from;
  for (const { end, boundary } of calendarIntervals(from.tick, tickAt(day, minute))) {
    state = { ...state, tick: end, ...calendarAt(end) };
    if (boundary) state = { ...state, ...handle(state, boundary)?.patch };
  }
  return state;
}
const fresh = (state: GameState) => {
  state.freshKill = [];
  state.schedule.daily.opening = 0;
  return state;
};
const pick = (target: string): Command => ({ type: 'Interact', target, verb: GATHER });

describe('FOOD-01 picking up prey', () => {
  const beside = (offset: number, bag = 0) => {
    const state = fresh(freeGame(6, 600));
    state.player.pos = { zone: 'camp', x: 24, y: 20 };
    const item = caught(state, 'rabbit', { remainingPortions: 2 });
    state.world.zones.camp.ground = [{ item, pos: { zone: 'camp', x: 24 + offset, y: 20 } }];
    state.player.prey = Array.from({ length: bag }, () => caught(state));
    return { state, item };
  };

  it('takes the very same piece back into the bag', () => {
    const { state, item } = beside(reach);
    const { state: next, facts } = act(state, { type: 'Collect', item: item.id });
    expect(next.player.prey).toEqual([item]);
    expect(next.world.zones.camp.ground).toEqual([]);
    expect(facts).toEqual([
      {
        type: 'preyCollected',
        actor: 'player',
        payload: { itemId: item.id, portions: 2, source: 'ground', destination: 'player' },
      },
    ]);
    // Asked twice within one step, it is still only one piece.
    const twice = act(
      state,
      { type: 'Collect', item: item.id },
      { type: 'Collect', item: item.id },
    );
    expect(twice.state).toEqual(next);
  });

  it('needs a free place in the bag, some reach and a piece that is still there', () => {
    const far = beside(reach + 0.01);
    expect(collecting.refusal(far.state, far.item.id)).toBe('tooFar');
    expect(act(far.state, { type: 'Collect', item: far.item.id }).state).toEqual(far.state);
    const full = beside(0.5, balance.food.preySlots);
    expect(collecting.refusal(full.state, full.item.id)).toBe('bagFull');
    expect(act(full.state, { type: 'Collect', item: full.item.id }).state).toEqual(full.state);
    const last = beside(0.5, balance.food.preySlots - 1);
    expect(collecting.refusal(last.state, last.item.id)).toBeUndefined();
    expect(act(last.state, { type: 'Collect', item: last.item.id }).state.player.prey).toHaveLength(
      4,
    );
    expect(collecting.refusal(last.state, 'prey/9999')).toBe('gone');
  });
});

describe('herbs', () => {
  const spot = content.herbSpots.find(({ zone }) => zone === 'pine');
  if (!spot) throw new Error('no herbs in the pines');
  const besideSpot = (day = 6) => {
    const state = fresh(freeGame(day, 600));
    const [stand] = standsAt(world, spot, reach);
    if (!stand) throw new Error('out of reach');
    state.player.pos = { zone: spot.zone, ...stand };
    return state;
  };

  it('grow one bundle per spot, which is gone once picked', () => {
    const state = besideSpot();
    expect(collecting.spots(state).map(({ id }) => id)).toContain(spot.id);
    const { state: next, facts } = act(state, pick(spot.id));
    expect(next.player.herbs).toEqual([
      {
        id: expect.stringMatching(/^herb\//) as string,
        kind: spot.herb,
        spotId: spot.id,
        gatheredTick: state.tick,
      },
    ]);
    expect(next.world.zones.pine.spots).toEqual([{ id: spot.id, readyDay: 8 }]);
    expect(facts).toEqual([
      { type: 'herbPicked', actor: 'player', payload: { spot: spot.id, kind: spot.herb } },
    ]);
    expect(collecting.spots(next).map(({ id }) => id)).not.toContain(spot.id);
    expect(collecting.refusal(next, spot.id)).toBe('gone');
    expect(act(next, pick(spot.id)).state).toEqual(next);
    // Too far away nothing is picked.
    const far = structuredClone(state);
    far.player.pos = { zone: 'pine', x: spot.x + reach + 0.5, y: spot.y };
    expect(collecting.spots(far).map(({ id }) => id)).toContain(spot.id);
    expect(collecting.refusal(far, spot.id)).toBe('tooFar');
    expect(act(far, pick(spot.id)).state).toEqual(far);
    // Another verb is no gathering.
    expect(act(state, { type: 'Interact', target: spot.id, verb: 'look' }).state).toEqual(state);
  });

  it('need one of three places and never replace prey', () => {
    const state = besideSpot();
    const taken = content.herbSpots.filter(({ id }) => id !== spot.id).slice(0, 3);
    state.player.herbs = taken.map(({ id, herb }) => ({
      id: `herb/${state.world.nextId++}`,
      kind: herb,
      spotId: id,
      gatheredTick: state.tick,
    }));
    expect(collecting.refusal(state, spot.id)).toBe('herbsFull');
    expect(act(state, pick(spot.id)).state).toEqual(state);
    state.player.herbs.pop();
    state.player.prey = Array.from({ length: balance.food.preySlots }, () => caught(state));
    expect(collecting.refusal(state, spot.id)).toBeUndefined();
    expect(act(state, pick(spot.id)).state.player.herbs).toHaveLength(3);
  });

  it('grow again on the second morning, without any chance outside the bare season', () => {
    const { state } = act(besideSpot(), pick(spot.id));
    const nextDay = until(state, 7, 360);
    expect(nextDay.world.zones.pine.spots).toHaveLength(1);
    const ready = until(nextDay, 8, 360);
    expect(ready.world.zones.pine.spots).toEqual([]);
    expect(ready.rng).toEqual(state.rng);
  });

  it('grow in the bare season with three chances in four each morning, until they do', () => {
    const waits: number[] = [];
    for (let seed = 1; seed <= 400; seed++) {
      let { state } = act(besideSpot(33), pick(spot.id));
      state.rng.world = (seed * 2_654_435_761) >>> 0;
      let mornings = 0;
      for (let day = 34; state.world.zones.pine.spots.length > 0; day++) {
        state = until(state, day, 360);
        if (day >= 35) mornings += 1;
        const [left] = state.world.zones.pine.spots;
        if (left && day >= 35) expect(left.readyDay).toBe(day + 1);
      }
      waits.push(mornings);
    }
    const first = waits.filter((mornings) => mornings === 1).length / waits.length;
    expect(first).toBeGreaterThan(0.68);
    expect(first).toBeLessThan(0.82);
    expect(Math.max(...waits)).toBeGreaterThan(1);
  });
});

describe('the healer', () => {
  const cat = (state: GameState, id: string): NpcState => {
    const found = state.npcs[id];
    if (!found) throw new Error(`no cat ${id}`);
    return found;
  };
  const atDen = (stock: number, bundles: number) => {
    const state = fresh(freeGame(6, 600));
    const den = content.pois.find(({ id }) => id === 'healerDen');
    const [stand] = den ? standsAt(world, den, reach) : [];
    if (!stand) throw new Error('out of reach');
    state.player.pos = { zone: 'camp', ...stand };
    state.herbStock = stock;
    state.player.herbs = content.herbSpots.slice(0, bundles).map(({ id, herb }) => ({
      id: `herb/${state.world.nextId++}`,
      kind: herb,
      spotId: id,
      gatheredTick: state.tick,
    }));
    return state;
  };
  const deliver = (state: GameState, items = state.player.herbs.map(({ id }) => id)) => {
    const command: ModalCommand = { type: 'DeliverHerb', items };
    return herbs.modal(state, command);
  };

  it('takes every bundle up to twelve and leaves the rest with the player', () => {
    const state = atDen(10, 3);
    const [, , third] = state.player.herbs;
    const change = deliver(state);
    expect(change?.patch).toMatchObject({ herbStock: 12, player: { herbs: [third] } });
    expect(change?.facts).toMatchObject([
      { type: 'herbsDelivered', payload: { before: 10, after: 12 } },
    ]);
    expect(deliver(atDen(12, 2))).toBeUndefined();
    expect(deliver(atDen(5, 0))).toBeUndefined();
    const one = state.player.herbs[1]?.id ?? '';
    expect(deliver(state, [one])?.patch?.herbStock).toBe(11);
    expect(deliver(state, [one, one])).toBeUndefined();
    expect(deliver(state, ['herb/9999'])).toBeUndefined();
    state.player.pos.x += reach + 1;
    expect(deliver(state)).toBeUndefined();
  });

  it('adds one bundle a day herself, but only up to eight', () => {
    expect(until(atDen(5, 0), 6, 960).herbStock).toBe(6);
    expect(until(atDen(7, 0), 6, 960).herbStock).toBe(8);
    expect(until(atDen(8, 0), 6, 960).herbStock).toBe(8);
    const away = atDen(5, 0);
    cat(away, 'healer').binding = { kind: 'event', id: 'away' };
    expect(until(away, 6, 960).herbStock).toBe(5);
    // Hurt, she gathers nothing either and is her own patient.
    const hurt = atDen(5, 0);
    cat(hurt, 'healer').injury = 'bruised';
    const next = until(hurt, 6, 960);
    expect(next.herbStock).toBe(4);
    expect(cat(next, 'healer').injury).toBe('none');
  });

  it('uses the bundle of the day at once if it is the only one', () => {
    const state = atDen(0, 0);
    cat(state, 'birch').injury = 'wounded';
    const next = until(state, 6, 960);
    expect(cat(next, 'birch')).toMatchObject({ injury: 'none', activity: 'idle' });
    expect(next.herbStock).toBe(0);
  });

  it('treats one cat a day with one bundle, the worst injury first', () => {
    const state = atDen(8, 0);
    cat(state, 'birch').injury = 'bruised';
    cat(state, 'thorn').injury = 'wounded';
    const next = until(state, 6, 960);
    expect([cat(next, 'birch').injury, cat(next, 'thorn').injury]).toEqual(['bruised', 'none']);
    expect(next.herbStock).toBe(7);
    // The next day she gathers one and uses it at once.
    const later = until(next, 7, 960);
    expect(cat(later, 'birch').injury).toBe('none');
    expect(later.herbStock).toBe(7);
  });

  it('lets a cat rest until the next morning when no herb is left', () => {
    const state = atDen(0, 0);
    Object.assign(cat(state, 'healer'), { binding: { kind: 'event', id: 'away' } });
    cat(state, 'birch').injury = 'wounded';
    cat(state, 'thorn').injury = 'bruised';
    const next = until(state, 6, 960);
    expect(cat(next, 'birch')).toMatchObject({ injury: 'wounded', activity: 'recovering' });
    // The one that already rests is not chosen again.
    expect(cat(until(next, 7, 960), 'thorn')).toMatchObject({ activity: 'recovering' });
  });
});

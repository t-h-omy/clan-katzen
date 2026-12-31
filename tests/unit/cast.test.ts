import { describe, expect, it } from 'vitest';
import type { Moment } from '../../src/app/cast.ts';
import { createCast } from '../../src/app/cast.ts';
import { campLife } from '../../src/app/rules.ts';
import { content } from '../../src/game/content/index.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { atDen } from '../fixtures/den.ts';

/** Everybody is where the day wants them, far from the player at the gate. */
function settled(minute = 780): GameState {
  const state = atDen(4, minute);
  state.player.pos = { zone: 'camp', x: 6.5, y: 24.5 };
  const day = campLife(state);
  for (const cat of Object.values(state.npcs)) {
    const goal = day.goalOf(cat);
    if (goal) cat.pos = { ...goal.pos };
  }
  return state;
}
const catIn = (state: GameState, id: string) => {
  const cat = state.npcs[id];
  if (!cat) throw new Error(`no cat ${id}`);
  return cat;
};
const seen = (
  state: GameState,
  moment: Partial<Moment> = {},
  cast = createCast(campLife, content.npcs),
) => {
  const cats = cast.show({
    state,
    was: state,
    share: 1,
    isStill: false,
    partner: undefined,
    ...moment,
  });
  return (id: string) => cats.find((cat) => cat.id === id);
};
/** The first step from now on at which the cat washes, or undefined within half a minute. */
const washes = (state: GameState, id: string) => {
  for (let step = 0; step < 600; step += 1) {
    const at = { ...state, world: { ...state.world, activeStep: step } };
    if (seen(at)(id)?.rest === 'groom') return step;
  }
  return undefined;
};

describe('the cats in the picture', () => {
  it('are those around the player, each in its own coat', () => {
    const state = settled();
    catIn(state, 'reed').pos = { zone: 'sand', x: 42.5, y: 25.5 };
    const cats = createCast(campLife, content.npcs).show({
      state,
      was: state,
      share: 1,
      isStill: false,
      partner: undefined,
    });
    expect(cats).toHaveLength(15);
    expect(cats.some(({ id }) => id === 'reed')).toBe(false);
    for (const { id, look, young } of cats) {
      const def = content.npcs.find((npc) => npc.id === id);
      expect(look).toBe(def?.look);
      expect(young, id).toBe(id.startsWith('kit'));
    }
  });

  it('are drawn between their last two places while they walk', () => {
    const was = settled();
    const state = structuredClone(was);
    const thorn = catIn(state, 'thorn');
    thorn.pos = { ...thorn.pos, x: thorn.pos.x + 0.2 };
    thorn.gait = 'walk';
    thorn.follow = { moving: true, path: [], goal: 1, repathAtStep: 0, farSteps: 0, stuckSteps: 0 };
    const half = seen(state, { was, share: 0.5 })('thorn');
    expect(half?.pos.x).toBeCloseTo(thorn.pos.x - 0.1);
    expect(half).toMatchObject({ moving: true, gait: 'walk', rest: undefined });
    // The picture stands still with the game.
    expect(seen(state, { was, share: 0.5, isStill: true })('thorn')?.moving).toBe(false);
    // Nobody glides across the camp after a night or through a passage.
    catIn(was, 'thorn').pos = { zone: 'camp', x: 10.5, y: 24.5 };
    expect(seen(state, { was, share: 0.5 })('thorn')).toMatchObject({
      pos: { x: thorn.pos.x, y: thorn.pos.y },
      moving: false,
    });
    catIn(was, 'thorn').pos = { ...thorn.pos, zone: 'sand' };
    expect(seen(state, { was, share: 0.5 })('thorn')?.moving).toBe(false);
  });

  it('do what they like at their place, and nothing of it elsewhere', () => {
    const state = settled();
    // Nobody washes in the first moment of this step.
    const quiet = Array.from({ length: 520 }, (_, step) => step).find((step) => {
      const at = { ...state, world: { ...state.world, activeStep: step } };
      return ['reed', 'healer', 'amber'].every((id) => seen(at)(id)?.rest !== 'groom');
    });
    state.world.activeStep = quiet ?? 0;
    const look = seen(state);
    expect(look('reed')?.rest).toBeUndefined();
    expect(look('healer')?.rest).toBe('sit');
    expect(look('amber')?.rest).toBe('sit');
    expect(look('elder2')?.rest).toBe('sleep');
    const healer = catIn(state, 'healer');
    healer.pos = { ...healer.pos, x: healer.pos.x + 1 };
    expect(seen(state)('healer')?.rest).toBeUndefined();
    expect(seen(settled(1380))('healer')?.rest).toBe('sleep');
  });

  it('wash now and then, but not all at once and not before the player', () => {
    const state = settled();
    const starts = ['amber', 'healer', 'reed', 'birch'].map((id) => washes(state, id));
    expect(starts).not.toContain(undefined);
    expect(new Set(starts).size).toBeGreaterThan(1);
    expect(washes(state, 'elder2')).toBeUndefined();
    const healer = catIn(state, 'healer');
    state.player.pos = { ...healer.pos, x: healer.pos.x + 2 };
    expect(washes(state, 'healer')).toBeUndefined();
  });

  it('eat for four seconds, also when the game was paused in between', () => {
    const state = settled();
    const cast = createCast(campLife, content.npcs);
    const restAt = (step: number) => {
      const at = { ...state, world: { ...state.world, activeStep: step } };
      return seen(at, {}, cast)('fern')?.rest;
    };
    cast.feed('fern', 1000);
    expect([1000, 1079].map(restAt)).toEqual(['eat', 'eat']);
    expect(restAt(1080)).not.toBe('eat');
    expect(seen(state, {}, cast)('ash')?.rest).not.toBe('eat');
  });

  it('wake up and turn around when they are spoken to', () => {
    const state = settled();
    const linden = catIn(state, 'elder2');
    linden.facing = { x: 1, y: 0 };
    state.player.pos = { ...linden.pos, x: linden.pos.x - 1 };
    expect(seen(state)('elder2')).toMatchObject({ rest: 'sleep', facing: { x: 1, y: 0 } });
    const partner = seen(state, { partner: 'elder2', isStill: true })('elder2');
    expect(partner).toMatchObject({ rest: 'sit', facing: { x: -1, y: 0 }, moving: false });
  });

  it('crouch where they hunt and follow the player without sitting down', () => {
    const state = settled(510);
    const [first] = state.schedule.departures.filter(({ departed }) => departed);
    const hunter = catIn(state, first?.npc ?? '');
    state.player.pos = { ...hunter.pos, x: hunter.pos.x + 4 };
    expect(seen(state)(hunter.id)).toMatchObject({ gait: 'crouch', moving: false });
    expect(seen(state, { partner: hunter.id })(hunter.id)?.gait).toBe('idle');

    const free = settled();
    const healer = catIn(free, 'healer');
    healer.binding = { kind: 'companion', id: 'player' };
    expect(seen(free)('healer')?.rest).toBeUndefined();
  });
});

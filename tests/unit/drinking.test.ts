import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import type { FactDraft } from '../../src/game/core/commands.ts';
import type { Vec2 } from '../../src/game/core/state.ts';
import { createDrinking } from '../../src/game/systems/drinking.ts';
import { canCheckpoint, canSaveByHand } from '../../src/game/systems/saving.ts';
import { spotAt } from '../fixtures/den.ts';
import { freeGame } from '../fixtures/game.ts';

const waters = content.pois.filter(({ id }) => id === 'water');
const STILL = { x: 0, y: 0 };

function thirsty(stamina = 50, place = 'water') {
  let state = freeGame(1, 9 * 60);
  state.player.pos = spotAt(place);
  state.player.stamina = stamina;
  state.world.activeStep = 500;
  const drinking = createDrinking(balance, waters);
  const facts: FactDraft[] = [];
  const step = (drink = false, move: Vec2 = STILL) => {
    const commands = drink ? [{ type: 'Drink' as const }] : [];
    const change = drinking.phase(state, {
      held: { move, sprint: false, crouch: false },
      commands,
    });
    state = { ...state, ...change?.patch };
    facts.push(...(change?.facts ?? []));
    state = { ...state, world: { ...state.world, activeStep: state.world.activeStep + 1 } };
  };
  const run = (steps: number, move?: Vec2) => {
    for (let count = 0; count < steps; count += 1) step(false, move);
  };
  return { drinking, facts, step, run, now: () => state };
}

describe('GDD §7 drinking', () => {
  it('takes two quiet seconds and gives ten stamina once a minute', () => {
    const game = thirsty();
    game.step(true);
    expect(game.now().player.action).toEqual({ kind: 'drink', startStep: 500 });
    // No save falls into the middle of it.
    expect(canSaveByHand(game.now())).toBe(false);
    expect(canCheckpoint(game.now(), ['return'])).toBe(false);
    game.run(38);
    expect(game.facts).toEqual([]);
    game.run(1);
    expect(game.facts).toEqual([{ type: 'drank', actor: 'player', payload: { stamina: 10 } }]);
    expect(game.now().player).toMatchObject({ stamina: 60 });
    expect(game.now().player).not.toHaveProperty('action');

    // Drinking again is allowed, but refreshes only after a minute.
    game.step(true);
    game.run(39);
    expect(game.facts.at(-1)?.payload).toEqual({ stamina: 0 });
    expect(game.now().player.stamina).toBe(60);
    // A minute after the first time, however often it has drunk since.
    game.run(1120);
    game.step(true);
    game.run(39);
    expect(game.facts.at(-1)?.payload).toEqual({ stamina: 10 });
  });

  it('never fills more than there is room for', () => {
    const game = thirsty(96);
    game.step(true);
    game.run(39);
    expect(game.facts[0]?.payload).toEqual({ stamina: 4 });
    expect(game.now().player.stamina).toBe(100);
  });

  it('ends without any effect for whoever walks on', () => {
    const game = thirsty();
    game.step(true);
    game.run(20);
    // A finger that only rests on the stick is no step.
    game.run(1, { x: 0.05, y: 0 });
    expect(game.now().player.action).toBeDefined();
    game.run(1, { x: 1, y: 0 });
    expect(game.now().player).not.toHaveProperty('action');
    game.run(40);
    expect(game.facts).toEqual([]);
    expect(game.now().player.stamina).toBe(50);
  });

  it('is only possible at the water and not in the middle of a jump', () => {
    const away = thirsty(50, 'pile');
    expect(away.drinking.refusal(away.now())).toBe('tooFar');
    away.step(true);
    expect(away.now().player).not.toHaveProperty('action');
    const busy = thirsty();
    expect(busy.drinking.refusal(busy.now())).toBeUndefined();
    busy.step(true);
    expect(busy.drinking.refusal(busy.now())).toBe('busy');
  });
});

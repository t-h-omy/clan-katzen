import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { createNeeds } from '../../src/game/systems/needs.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { sliceGame } from '../fixtures/game.ts';

describe('needs in a running session', () => {
  it('halts processing on lethal starvation and refuses a checkpoint', () => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    state.player.hunger = 0;
    state.player.hp = 2;
    state.player.starvingTicks = 749;
    let cleanupRan = false;
    const session = createSession(
      state,
      {
        needs: createNeeds(balance),
        cleanup: () => {
          cleanupRan = true;
          return undefined;
        },
      },
      1,
    );
    expect(session.capture(['manual'])).toEqual({ ok: false, reason: 'illegal' });
    const result = session.step();
    expect(result.state.player.hp).toBe(0);
    expect(cleanupRan).toBe(false);
    expect(session.capture(['day'])).toEqual({ ok: false, reason: 'illegal' });
    expect(session.step().advanced).toBe(false);
  });

  it('keeps needs frozen when tutorial time is held at 20:00', () => {
    const state = sliceGame();
    state.tick = 10500;
    state.minuteOfDay = 1200;
    state.tutorial.clockHeld = true;
    const session = createSession(state, { needs: createNeeds(balance) }, 1);
    const after = session.step().state;
    expect(after.player.hunger).toBe(state.player.hunger);
    expect(after.player.energy).toBe(state.player.energy);
    expect(after.tick).toBe(state.tick);
    expect(after.world.activeStep).toBe(state.world.activeStep + 1);
  });
});

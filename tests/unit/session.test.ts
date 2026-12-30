import { describe, expect, it, vi } from 'vitest';
import { quantize } from '../../src/game/core/clock.ts';
import type { Command, DomainFact, ModalCommand } from '../../src/game/core/commands.ts';
import { sample } from '../../src/game/core/rng.ts';
import type { Session } from '../../src/game/core/session.ts';
import type { GameState } from '../../src/game/core/state.ts';
import type { Rules } from '../../src/game/systems/session.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { sliceGame } from '../fixtures/game.ts';

/** Small rules that touch RNG, positions, IDs and quests. */
const testRules: Rules = {
  movement: (state, { held }) => {
    if (held.move.x === 0 && held.move.y === 0) return undefined;
    const { pos } = state.player;
    const x = quantize(pos.x + held.move.x * 0.21);
    const y = quantize(pos.y + held.move.y * 0.21);
    return {
      patch: { player: { ...state.player, pos: { ...pos, x, y } } },
      facts: [{ type: 'moved', actor: 'player', payload: { distance: 0.21 } }],
    };
  },
  interactions: (state, { commands }) => {
    if (!commands.some(({ type }) => type === 'ToggleScent')) return undefined;
    const rng = { ...state.rng };
    const on = sample(rng, 'prey') < 0.5;
    return {
      patch: { rng },
      facts: [{ type: 'scentChanged', actor: 'player', payload: { on } }],
    };
  },
  modal: (_, command) =>
    command.type === 'SetGameplay' ? { patch: { settings: command.options } } : undefined,
};

function driver(session: Session) {
  let seq = 0;
  const send = (command: Command) => {
    const step = session.snapshot().world.activeStep;
    return session.enqueue({ generation: session.generation, step, seq: (seq += 1), command })
      .status;
  };
  const modal = (lease: string, command: ModalCommand, expectedRevision = session.revision) =>
    session.transact({
      generation: session.generation,
      lease,
      expectedRevision,
      seq: (seq += 1),
      command,
    });
  return { send, modal };
}

const hurt = (state: Readonly<GameState>): { patch: Partial<GameState> } => ({
  patch: { player: { ...state.player, hp: 0 } },
});

describe('SIM-01 session', () => {
  it('replays the same commands to the same state', () => {
    const play = () => {
      const session = createSession(sliceGame(), testRules, 1);
      const { send, modal } = driver(session);
      const facts: DomainFact[] = [];
      for (let i = 0; i < 400; i += 1) {
        if (i % 40 === 0) send({ type: 'MoveInput', vector: { x: (i % 3) - 1, y: 0.3 } });
        if (i % 7 === 0) send({ type: 'ToggleScent' });
        if (i === 200) {
          session.setLease({ type: 'acquire', owner: 'menu', reason: 'user' });
          const options = { ...sliceGame().settings, huntAssist: true };
          expect(modal('menu', { type: 'SetGameplay', options })).toEqual({
            status: 'applied',
            facts: [],
          });
          session.setLease({ type: 'release', owner: 'menu' });
        }
        facts.push(...session.step().facts);
      }
      return { state: session.snapshot(), facts };
    };
    const first = play();
    expect(play()).toEqual(first);
    expect(first.state.tick).toBe(400);
    expect(first.state.world).toMatchObject({ activeStep: 400, playedTime: 20_000 });
    expect(new Set(first.facts.map(({ eventId }) => eventId)).size).toBe(first.facts.length);
  });

  it('continues from a snapshot exactly like the original', () => {
    const run = (session: Session, steps: number) => {
      const { send } = driver(session);
      for (let i = 0; i < steps; i += 1) {
        send({ type: 'ToggleScent' });
        session.step();
      }
      return session.snapshot();
    };
    const whole = run(createSession(sliceGame(), testRules, 1), 60);
    const half = run(createSession(sliceGame(), testRules, 1), 30);
    expect(run(createSession(half, testRules, 2), 30)).toEqual(whole);
  });

  it('runs phases in the contracted order', () => {
    const calls: string[] = [];
    const log = (name: string) => (state: Readonly<GameState>) => {
      calls.push(`${name}@${state.tick}`);
      return undefined;
    };
    const session = createSession(
      sliceGame(),
      {
        cleanup: log('cleanup'),
        needs: log('needs'),
        clock: log('clock'),
        interactions: log('interactions'),
        attacks: log('attacks'),
        ai: log('ai'),
        movement: log('movement'),
      },
      1,
    );
    session.step();
    expect(calls).toEqual([
      'movement@0',
      'ai@0',
      'attacks@0',
      'interactions@0',
      'clock@1',
      'needs@1',
      'cleanup@1',
    ]);
  });

  it('delivers every fact once and in order, including caused facts', () => {
    const seen: string[] = [];
    const session = createSession(
      sliceGame(),
      {
        movement: () => ({
          facts: [{ type: 'moved', actor: 'player', payload: { distance: 1 } }],
        }),
        quests: (_, fact) => {
          seen.push(fact.eventId);
          return fact.type === 'moved'
            ? { facts: [{ type: 'dayOpened', actor: 'clock', payload: { day: 1 } }] }
            : undefined;
        },
      },
      1,
    );
    session.step();
    session.step();
    const first = sliceGame().world.nextId;
    expect(seen).toEqual([0, 1, 2, 3].map((offset) => `fact/${first + offset}`));
    expect(session.snapshot().world.processedThrough).toBe(first + 3);
  });

  it('stops a rule set whose facts never settle', () => {
    const loop: Rules = {
      movement: () => ({ facts: [{ type: 'dayOpened', actor: 'clock', payload: { day: 1 } }] }),
      quests: () => ({ facts: [{ type: 'dayOpened', actor: 'clock', payload: { day: 1 } }] }),
    };
    expect(() => createSession(sliceGame(), loop, 1).step()).toThrow('endlessly');
  });

  it('stops at death and accepts nothing afterwards', () => {
    const needs = vi.fn();
    const session = createSession(sliceGame(), { attacks: hurt, needs }, 1);
    const { send } = driver(session);
    session.step();
    expect(needs).not.toHaveBeenCalled();
    expect(session.view().dead).toBe(true);
    expect(session.snapshot().tick).toBe(0);
    expect(session.step().advanced).toBe(false);
    expect(send({ type: 'Drink' })).toBe('illegal');
  });

  it('freezes under a lease and forgets held input', () => {
    const session = createSession(sliceGame(), testRules, 1);
    const { send } = driver(session);
    send({ type: 'MoveInput', vector: { x: 1, y: 0 } });
    session.step();
    session.setLease({ type: 'acquire', owner: 'tab', reason: 'background' });
    const before = session.snapshot();
    expect(session.step().advanced).toBe(false);
    expect(send({ type: 'MoveInput', vector: { x: 1, y: 0 } })).toBe('paused');
    expect(session.snapshot()).toEqual(before);
    session.setLease({ type: 'release', owner: 'tab' });
    session.step();
    expect(session.snapshot().player.pos).toEqual(before.player.pos);
  });

  it('holds the calendar but not the active clock during a held tutorial', () => {
    const game = sliceGame();
    game.tutorial.clockHeld = true;
    const session = createSession(game, {}, 1);
    session.step();
    expect(session.snapshot()).toMatchObject({ tick: 0, world: { activeStep: 1 } });
  });

  it('rejects stale, foreign and malformed commands', () => {
    const session = createSession(sliceGame(), testRules, 3);
    const command: Command = { type: 'Drink' };
    const send = (generation: number, step: number, seq: number) =>
      session.enqueue({ generation, step, seq, command }).status;
    expect(send(2, 0, 1)).toBe('staleSession');
    expect(send(3, 0, 1)).toBe('queued');
    expect(send(3, 0, 1)).toBe('staleSequence');
    session.step();
    expect(send(3, 0, 2)).toBe('staleStep');
    const vector = { x: Number.NaN, y: 0 };
    expect(
      session.enqueue({ generation: 3, step: 1, seq: 3, command: { type: 'MoveInput', vector } })
        .status,
    ).toBe('illegal');
    session.dispose();
    expect(send(3, 1, 4)).toBe('disposed');
  });

  it('limits diagonal input to unit length', () => {
    const session = createSession(sliceGame(), testRules, 1);
    driver(session).send({ type: 'MoveInput', vector: { x: 1, y: 1 } });
    session.step();
    expect(session.snapshot().player.pos.x).toBeCloseTo(24 + 0.21 * Math.SQRT1_2, 5);
  });

  it('takes modal commands only from the top lease at the current revision', () => {
    const session = createSession(sliceGame(), testRules, 1);
    const { modal } = driver(session);
    const options = { ...sliceGame().settings, combatAssist: true };
    const command: ModalCommand = { type: 'SetGameplay', options };
    expect(modal('menu', command)).toMatchObject({ reason: 'notTopLease' });
    session.setLease({ type: 'acquire', owner: 'menu', reason: 'user' });
    session.setLease({ type: 'acquire', owner: 'tab', reason: 'background' });
    expect(modal('menu', command)).toMatchObject({ reason: 'notTopLease' });
    session.setLease({ type: 'release', owner: 'tab' });
    expect(modal('menu', command, 7)).toMatchObject({ reason: 'staleRevision' });
    expect(modal('menu', { type: 'Save' })).toMatchObject({ reason: 'illegal' });
    expect(modal('menu', command)).toEqual({ status: 'applied', facts: [] });
    expect(session.snapshot().settings.combatAssist).toBe(true);
  });

  it('keeps the view object until a shown value changes', () => {
    const session = createSession(sliceGame(), {}, 1);
    const onChange = vi.fn();
    const unsubscribe = session.subscribe(onChange);
    const view = session.view();
    session.step();
    expect(session.view()).toBe(view);
    expect(onChange).not.toHaveBeenCalled();
    session.setLease({ type: 'acquire', owner: 'menu', reason: 'user' });
    expect(session.view()).not.toBe(view);
    expect(onChange).toHaveBeenCalledTimes(1);
    unsubscribe();
    session.setLease({ type: 'release', owner: 'menu' });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('isolates the caller from its state', () => {
    const game = sliceGame();
    const session = createSession(game, {}, 1);
    game.player.hp = 1;
    session.snapshot().player.hp = 2;
    expect(session.snapshot().player.hp).toBe(100);
  });
});

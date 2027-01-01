import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import type { FactDraft } from '../../src/game/core/commands.ts';
import type { HerbSpotDef } from '../../src/game/core/content.ts';
import type { GameState, TrailPoint } from '../../src/game/core/state.ts';
import { createScent, spread } from '../../src/game/systems/scent.ts';
import { lessonStep, mouseAt, pointOf } from '../fixtures/hunt.ts';

const HERE = pointOf('lessonStart');
const herb = (id: string, x: number): HerbSpotDef => ({
  id,
  herb: 'marigold',
  zone: 'sand',
  x,
  y: HERE.y,
});

function nose(
  change: (state: GameState) => void = () => undefined,
  herbs: readonly HerbSpotDef[] = [],
) {
  let state = lessonStep('T02', 'scent');
  state.world.activeStep = 1000;
  change(state);
  const scent = createScent(balance, () => herbs);
  const facts: FactDraft[] = [];
  const step = (presses = 0) => {
    const commands = Array.from({ length: presses }, () => ({ type: 'ToggleScent' as const }));
    const held = { move: { x: 0, y: 0 }, sprint: false, crouch: false };
    const before = structuredClone(state);
    const change = scent.phase(state, { held, commands });
    expect(state).toEqual(before);
    state = { ...state, ...change?.patch };
    facts.push(...(change?.facts ?? []));
    state = { ...state, world: { ...state.world, activeStep: state.world.activeStep + 1 } };
  };
  return {
    scent,
    facts,
    step,
    now: () => state,
    set: (change: (state: GameState) => void) => {
      state = structuredClone(state);
      change(state);
    },
    found: () => facts.filter(({ type }) => type === 'smelled').map(({ payload }) => payload),
    isOn: () => state.player.scent.isOn,
    run: (steps: number) => {
      for (let count = 0; count < steps; count += 1) step();
    },
    smells: () => scent.smells(state),
  };
}
const smelling = (state: GameState) => void (state.player.scent = { isOn: true, step: 9000 });
const mice =
  (...distances: number[]) =>
  (state: GameState) => {
    smelling(state);
    state.world.zones.sand.prey = distances.map((distance, index) => ({
      ...mouseAt({ x: HERE.x - distance, y: HERE.y }),
      id: `animal/${index + 1}`,
    }));
  };

describe('the nose', () => {
  it('works for eight seconds and then needs one and a half', () => {
    const game = nose();
    expect(game.scent.isReady(game.now())).toBe(true);
    game.step(1);
    expect(game.isOn()).toBe(true);
    expect(game.facts).toEqual([{ type: 'scentChanged', actor: 'player', payload: { on: true } }]);
    game.run(159);
    expect(game.isOn()).toBe(true);
    game.run(1);
    expect(game.isOn()).toBe(false);
    expect(game.facts.at(-1)?.payload).toEqual({ on: false });
    expect(game.scent.isReady(game.now())).toBe(false);
    game.step(1);
    expect(game.isOn()).toBe(false);
    game.run(28);
    expect(game.scent.isReady(game.now())).toBe(true);
    game.step(1);
    expect(game.isOn()).toBe(true);
    // It costs no stamina.
    expect(game.now().player.stamina).toBe(lessonStep('T02', 'scent').player.stamina);
  });

  it('can be put to rest early, and a double press changes nothing', () => {
    const game = nose();
    game.step(2);
    expect(game.isOn()).toBe(false);
    expect(game.facts).toEqual([]);
    game.step(1);
    game.run(10);
    game.step(1);
    expect(game.isOn()).toBe(false);
    game.step(1);
    expect(game.isOn()).toBe(false);
  });
});

describe('what it finds', () => {
  const near = (...distances: number[]) => {
    const add = mice(...distances);
    return (state: GameState) => {
      add(state);
      state.player.scent = { isOn: false, step: 0 };
    };
  };

  it('is told once for each use, with the nearest source', () => {
    const game = nose(near(4, 2));
    game.step(1);
    expect(game.facts).toEqual([
      { type: 'scentChanged', actor: 'player', payload: { on: true } },
      { type: 'smelled', actor: 'player', payload: { source: 'animal/2' } },
    ]);
    game.run(100);
    expect(game.found()).toHaveLength(1);
    expect(game.now().player.scent.hasFound).toBe(true);
    game.step(1);
    expect(game.now().player.scent).not.toHaveProperty('hasFound');
    game.run(30);
    game.step(1);
    expect(game.found()).toHaveLength(2);
  });

  it('may come near only while it works, or never', () => {
    const game = nose();
    game.step(1);
    game.run(50);
    expect(game.found()).toEqual([]);
    game.set((state) => {
      state.world.zones.sand.prey = [mouseAt({ x: HERE.x - 8, y: HERE.y })];
    });
    game.step();
    expect(game.found()).toEqual([{ source: 'animal/1' }]);

    const alone = nose();
    alone.step(1);
    alone.run(200);
    expect(alone.isOn()).toBe(false);
    expect(alone.found()).toEqual([]);
  });
});

describe('the points of a trail', () => {
  const kept = (length: number, max: number) => {
    const trail = Array.from({ length }, (_, step): TrailPoint => ({ x: 1, y: 1, step }));
    return spread(trail, max).map(({ step }) => step);
  };

  it('are spread over the whole way and end with the freshest', () => {
    expect(kept(24, 8)).toEqual([2, 5, 8, 11, 14, 17, 20, 23]);
    expect(kept(24, 4)).toEqual([5, 11, 17, 23]);
    expect(kept(5, 8)).toEqual([0, 1, 2, 3, 4]);
    expect(kept(0, 8)).toEqual([]);
    for (let length = 1; length <= 30; length += 1) {
      const steps = kept(length, 8);
      expect(steps).toHaveLength(Math.min(8, length));
      expect(steps.at(-1)).toBe(length - 1);
      const gaps = steps.slice(1).map((step, index) => step - (steps[index] ?? 0));
      if (gaps.length) expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
    }
  });
});

describe('what it smells', () => {
  it('is nothing while it rests', () => {
    const state = nose((state) => {
      mice(2)(state);
      state.player.scent = { isOn: false, step: 0 };
    });
    expect(state.smells()).toEqual([]);
  });

  it('is the three nearest sources within nine tiles, by distance and then by name', () => {
    const ids = (game: ReturnType<typeof nose>) => game.smells().map(({ id }) => id);
    expect(ids(nose(mice(8, 3, 3, 5, 1)))).toEqual(['animal/5', 'animal/2', 'animal/3']);
    expect(ids(nose(mice(9, 9.1)))).toEqual(['animal/1']);
    const herbs = [herb('far', HERE.x + 9.2), herb('near', HERE.x + 2)];
    expect(ids(nose(mice(3), herbs))).toEqual(['near', 'animal/1']);
    // Half a tile more for each level of woodcraft, and less in the fog.
    const keen = nose((state) => {
      mice(9.4)(state);
      state.player.skills.woods.xp = balance.progress.xpLevels[1] ?? 0;
    });
    expect(ids(keen)).toEqual(['animal/1']);
    const fog = nose((state) => {
      mice(7, 7.3)(state);
      state.weather = 'fog';
    });
    expect(ids(fog)).toEqual(['animal/1']);
  });

  it('has a direction and a kind, but no exact place far away', () => {
    const [near, far, leaf] = nose(mice(2, 7), [herb('leaf', HERE.x + 8)]).smells();
    expect(near).toMatchObject({ kind: 'prey', direction: { x: -1, y: 0 }, isClose: true });
    expect(far).toMatchObject({ kind: 'prey', direction: { x: -1, y: 0 }, isClose: false });
    expect(leaf).toMatchObject({ kind: 'herb', direction: { x: 1, y: 0 }, trail: [] });
    const both = nose(mice(5, 5.01)).smells();
    expect(both.map(({ isClose }) => isClose)).toEqual([true, false]);
  });

  it('follows four to eight points of the way that the animal has really gone', () => {
    const steps = Array.from({ length: 24 }, (_, index): TrailPoint => {
      return { x: HERE.x - 8 + index * 0.25, y: HERE.y, step: 770 + index * 10 };
    });
    const trail = (distance: number, more: (state: GameState) => void = () => undefined) =>
      nose((state) => {
        mice(distance)(state);
        Object.assign(state.world.zones.sand.prey[0] ?? {}, { trail: steps });
        more(state);
      }).smells()[0]?.trail ?? [];
    const near = trail(2);
    expect(near.length).toBeGreaterThanOrEqual(4);
    expect(near.length).toBeLessThanOrEqual(8);
    for (const point of near) expect(steps).toContainEqual(point);
    expect(near.map(({ step }) => step)).toEqual(
      near.map(({ step }) => step).sort((a, b) => a - b),
    );
    expect(near.at(-1)).toEqual(steps.at(-1));
    // The last two seconds would give a distant animal away.
    const far = trail(7);
    expect(Math.max(...far.map(({ step }) => step))).toBeLessThanOrEqual(960);
    expect(far.length).toBeGreaterThanOrEqual(4);
    // Rain washes the older part off.
    const wet = trail(2, (state) => void (state.weather = 'rain'));
    expect(Math.min(...wet.map(({ step }) => step))).toBeGreaterThan(1000 - 240 * 0.65);
  });
});

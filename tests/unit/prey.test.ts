import { describe, expect, it } from 'vitest';
import type { Impression, LessonPrey } from '../../src/game/ai/prey.ts';
import { alertRate, createPrey, windBetween } from '../../src/game/ai/prey.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import type { GameState, PreyActor, Vec2 } from '../../src/game/core/state.ts';
import { MAX_TRAIL } from '../../src/game/core/state.ts';
import { tileAt } from '../../src/game/world/grid.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { rulesForState } from '../fixtures/game.ts';
import { lessonStep, mouseAt, pointOf } from '../fixtures/hunt.ts';
import { until } from '../fixtures/walk.ts';

const world = createWorld(content);
const WAY = ['lessonMouse1', 'lessonMouse2', 'lessonMouse3'].map(pointOf);
const lesson = (isNeeded = true): LessonPrey => ({
  quest: 'T02',
  kind: 'mouse',
  way: WAY,
  isNeeded,
});
const STILL = { x: 0, y: 0 };
/** East of the round, five tiles away. */
const START = pointOf('lessonStart');
const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Only the prey lives. The player does nothing but what the test says. */
function habitat(
  change: (state: GameState) => void = () => undefined,
  isNeeded = true,
  place = world,
) {
  let state = lessonStep('T02', 'hunt');
  // Across the way of every scent, so it changes nothing.
  state.windDirection = 0;
  change(state);
  let needed = isNeeded;
  const live = createPrey(place, balance, content.prey, () => lesson(needed));
  const step = (move: Vec2 = STILL) => {
    const before = structuredClone(state);
    const patch = live(state, { held: { move } })?.patch;
    expect(state).toEqual(before);
    state = { ...state, ...patch };
    state = { ...state, world: { ...state.world, activeStep: state.world.activeStep + 1 } };
  };
  return {
    now: () => state,
    mouse: (): PreyActor | undefined => state.world.zones.sand.prey[0],
    need: (isIt: boolean) => (needed = isIt),
    set: (changed: (state: GameState) => void) => {
      state = structuredClone(state);
      changed(state);
    },
    run(steps: number, move?: Vec2, each: () => void = () => undefined) {
      for (let count = 0; count < steps; count += 1) {
        step(move);
        each();
      }
    },
  };
}
/** A mouse that stays where it is, so many tiles west of the player. */
const watching = (distance: number, more: (state: GameState) => void = () => undefined) =>
  habitat((state) => {
    const at = { x: START.x - distance, y: START.y };
    state.world.zones.sand.prey = [mouseAt(at)];
    state.world.nextId = 2;
    more(state);
  });

describe('HUNT-01 what prey notices', () => {
  const near: Impression = {
    distance: 2,
    radius: 4,
    stir: 'crouch',
    isCovered: false,
    wind: 'away',
    level: 1,
  };

  it('has the numbers of the design', () => {
    // Two tiles away, against the wind: 34 × 0.25 × 0.7 × 0.8 and 34 × 2.4 × 0.7 × 0.8.
    expect(alertRate(near, balance)).toBeCloseTo(4.76, 9);
    expect(alertRate({ ...near, stir: 'sprint' }, balance)).toBeCloseTo(45.696, 9);
    expect(alertRate({ ...near, stir: 'idle' }, balance)).toBeCloseTo(3.4272, 9);
    expect(alertRate({ ...near, stir: 'walk' }, balance)).toBeCloseTo(19.04, 9);
  });

  it('is less from a bush, more with the wind and less for a good hunter', () => {
    const across = alertRate({ ...near, wind: 'across' }, balance);
    expect(alertRate({ ...near, wind: 'toward' }, balance)).toBeCloseTo(across * 1.5, 9);
    expect(alertRate({ ...near, wind: 'across', isCovered: true }, balance)).toBeCloseTo(
      across * 0.45,
      9,
    );
    expect(alertRate({ ...near, wind: 'across', level: 5 }, balance)).toBeCloseTo(across * 0.84, 9);
  });

  it('grows the nearer the cat comes, between fixed limits', () => {
    const at = (distance: number) => alertRate({ ...near, distance, wind: 'across' }, balance);
    expect(at(0)).toBeCloseTo(34 * 0.25 * 1.3, 9);
    expect(at(4)).toBeCloseTo(34 * 0.25 * 0.3, 9);
    expect(at(40)).toBeCloseTo(34 * 0.25 * 0.3, 9);
  });

  it('knows whether the wind carries the scent to it', () => {
    const [cat, west] = [
      { x: 5, y: 5 },
      { x: 2, y: 5 },
    ];
    expect(windBetween(6, cat, west)).toBe('toward');
    expect(windBetween(2, cat, west)).toBe('away');
    expect(windBetween(0, cat, west)).toBe('across');
    // A quarter of the compass counts, up to its edge.
    expect(windBetween(5, cat, west)).toBe('toward');
    expect(windBetween(7, cat, { x: 2, y: 5.1 })).toBe('across');
    expect(() => windBetween(8, cat, west)).toThrow('wind');
  });
});

describe('a mouse in the sand', () => {
  it('comes to its round, forages and goes on, without any random number', () => {
    const game = habitat();
    const { rng } = game.now();
    const { nextId } = game.now().world;
    expect(game.mouse()).toBeUndefined();
    game.run(1);
    expect(game.mouse()).toMatchObject({
      id: `animal/${nextId}`,
      kind: 'mouse',
      pos: WAY[0],
      mode: 'forage',
      alert: 0,
      quest: 'T02',
    });
    const modes = new Set<string>();
    const xs: number[] = [];
    game.set((state) => (state.player.pos = { zone: 'sand', x: 50.5, y: 32.5 }));
    game.run(700, STILL, () => {
      const mouse = game.mouse();
      if (!mouse) throw new Error('gone');
      modes.add(mouse.mode);
      xs.push(mouse.pos.x);
      expect(checkState(structuredClone(game.now()), rulesForState)).toMatchObject({ ok: true });
    });
    expect([...modes]).toEqual(['forage', 'wander']);
    // Three stops on six tiles, and back again.
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([30.5, 36.5]);
    expect(xs.lastIndexOf(36.5)).toBeGreaterThan(xs.indexOf(30.5));
    // Never faster than a mouse that feels safe.
    const steps = xs.slice(1).map((x, index) => Math.abs(x - (xs[index] ?? x)));
    expect(Math.max(...steps)).toBeCloseTo(0.04, 5);
    expect(game.now().rng).toEqual(rng);
  });

  it('stays calm while nobody is near, and calms down again', () => {
    const game = watching(4.5);
    game.run(100, { x: -1, y: 0 });
    expect(game.mouse()?.alert).toBe(0);
    const uneasy = watching(4.5, ({ world: { zones } }) => {
      Object.assign(zones.sand.prey[0] ?? {}, { alert: 60, mode: 'alert' });
    });
    // 22 points each second.
    uneasy.run(20);
    expect(uneasy.mouse()).toMatchObject({ alert: 38, mode: 'forage' });
    // It soon goes on, after a second instead of two.
    const { untilStep = 0 } = uneasy.mouse() ?? {};
    const left = untilStep - uneasy.now().world.activeStep;
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(20);
    uneasy.run(40);
    expect(uneasy.mouse()?.alert).toBe(0);
  });

  it('becomes suspicious as the design says, and more slowly in a lesson', () => {
    const rateOf = (more: (state: GameState) => void, move = STILL) => {
      const game = watching(2, more);
      // The wind blows to the east, away from the mouse.
      game.set((state) => (state.windDirection = 2));
      game.run(20, move);
      return game.mouse()?.alert;
    };
    const wild = ({ world: { zones } }: GameState) => {
      delete zones.sand.prey[0]?.quest;
    };
    const sneaking = (state: GameState) => {
      wild(state);
      state.player.gait = 'crouch';
    };
    expect(rateOf(sneaking, { x: -1, y: 0 })).toBeCloseTo(4.76, 4);
    expect(rateOf(wild)).toBeCloseTo(3.4272, 4);
    // Whoever keeps still is quieter than in any gait.
    expect(rateOf(sneaking)).toBeCloseTo(3.4272, 4);
    expect(rateOf((state) => (state.player.gait = 'crouch'), { x: -1, y: 0 })).toBeCloseTo(
      4.76 * 0.6,
      4,
    );
    // Difficulty and help work together with it.
    const helped = (state: GameState) => {
      sneaking(state);
      state.settings.huntAssist = true;
      state.settings.difficulty = 'easy';
    };
    expect(rateOf(helped, { x: -1, y: 0 })).toBeCloseTo(
      4.76 * 0.75 * balance.profiles.easy.alert,
      4,
    );
    const master = (state: GameState) => {
      sneaking(state);
      state.player.skills.hunt.xp = 1000;
    };
    expect(rateOf(master, { x: -1, y: 0 })).toBeCloseTo(4.76 * 0.84, 4);
  });

  it('hears a jump only once it has gone wrong', () => {
    const rateOf = (outcome?: 'missed') => {
      const game = watching(2, (state) => {
        for (const mouse of state.world.zones.sand.prey) delete mouse.quest;
        state.player.action = {
          kind: 'pounce',
          id: 'attack/1',
          startStep: state.world.activeStep,
          from: { x: START.x, y: START.y },
          direction: { x: 1, y: 0 },
          length: 1.5,
          ...(outcome && { outcome }),
        };
      });
      game.set((state) => (state.windDirection = 2));
      game.run(2);
      return game.mouse()?.alert;
    };
    // A tenth of a second as quiet as sneaking, or as loud as a sprint.
    expect(rateOf()).toBeCloseTo(0.476, 4);
    expect(rateOf('missed')).toBeCloseTo(4.5696, 4);
  });

  it('sees nothing through rock, but hears a running cat close behind it', () => {
    // The cliff at 44, 17 stands between both.
    const behind = (gait: 'walk' | 'sprint', distance: number) => {
      const game = habitat((state) => {
        state.player.pos = { zone: 'sand', x: 45.5, y: 17.5 };
        state.player.gait = gait;
        state.world.nextId = 2;
        const mouse = mouseAt({ x: 45.5 - distance, y: 17.5 });
        delete mouse.quest;
        state.world.zones.sand.prey = [mouse];
      }, false);
      game.run(20, { x: -1, y: 0 });
      return game.mouse()?.alert ?? 100;
    };
    expect(behind('walk', 2)).toBe(0);
    expect(behind('sprint', 2)).toBeGreaterThan(40);
    // Up to 60 % of its four tiles.
    expect(behind('sprint', 2.5)).toBe(0);
  });

  it('lifts its head at 40, crouches at 80 and is off 0.2 seconds later', () => {
    const at = (alert: number) =>
      watching(
        3,
        ({ world: { zones } }) => void Object.assign(zones.sand.prey[0] ?? {}, { alert }),
      );
    const wary = at(40);
    wary.run(1);
    expect(wary.mouse()?.mode).toBe('alert');
    // It looks at the cat.
    expect(wary.mouse()?.facing).toEqual({ x: 1, y: 0 });
    const calm = at(38);
    calm.run(1);
    expect(calm.mouse()?.mode).toBe('forage');

    const ready = at(80);
    ready.run(1);
    expect(ready.mouse()).toMatchObject({ mode: 'startled', facing: { x: 1, y: 0 } });
    const from = ready.mouse()?.pos;
    ready.run(3);
    expect(ready.mouse()).toMatchObject({ mode: 'startled', pos: from });
    ready.run(1);
    expect(ready.mouse()?.mode).toBe('flee');

    const gone = at(100);
    gone.run(1);
    expect(gone.mouse()?.mode).toBe('flee');
  });

  it('runs at once from paws within half a tile, however quiet they were', () => {
    const touched = watching(0.55);
    touched.run(1);
    expect(touched.mouse()?.mode).toBe('flee');
    const almost = watching(0.6);
    almost.run(1);
    expect(almost.mouse()?.mode).toBe('forage');
  });

  it('flees into cover that the cat cannot reach first, and comes back after 1.5 seconds', () => {
    const game = watching(1.5, ({ world: { zones } }) => {
      Object.assign(zones.sand.prey[0] ?? {}, { alert: 100 });
    });
    game.run(1);
    const goal = game.mouse()?.path.at(-1);
    if (!goal) throw new Error('nowhere to go');
    const { sand } = world.grids;
    expect(sand.cover[tileAt(sand, goal)]).toBe(1);
    const mouse = game.mouse();
    if (!mouse) throw new Error('gone');
    expect(apart(mouse.pos, goal)).toBeLessThan(apart(game.now().player.pos, goal));
    let last = mouse.pos;
    let steps = 0;
    while (game.mouse() && steps < 200) {
      game.run(1);
      steps += 1;
      const pos = game.mouse()?.pos;
      if (!pos) break;
      expect(apart(pos, last)).toBeLessThanOrEqual(4.2 / 20 + 1e-6);
      // It never rests on the way, and is gone as soon as it is there.
      expect(pos).not.toEqual(last);
      last = pos;
    }
    expect(steps).toBeLessThanOrEqual(120);
    expect(apart(last, goal)).toBeLessThan(0.3);

    // Another one comes, always at its place, five tiles from where the lesson begins.
    game.run(29);
    expect(game.mouse()).toBeUndefined();
    game.run(2);
    expect(game.mouse()).toMatchObject({ id: 'animal/2', pos: WAY[0], alert: 0 });
  });

  it('never flees into cover where the cat would be first', () => {
    const flight = (cat?: Vec2) => {
      const game = watching(1.5, (state) => {
        Object.assign(state.world.zones.sand.prey[0] ?? {}, { alert: 100 });
        if (cat) state.player.pos = { zone: 'sand', x: cat.x, y: cat.y };
      });
      // It takes off after 0.2 seconds at the latest.
      until(
        () => game.mouse()?.mode === 'flee',
        () => {
          game.run(1);
        },
      );
      const [mouse, goal] = [game.mouse()?.pos, game.mouse()?.path.at(-1)];
      if (!mouse || !goal) throw new Error('nowhere to go');
      return { mouse, goal, cat: game.now().player.pos };
    };
    const usual = flight();
    const other = flight(usual.goal);
    expect(other.goal).not.toEqual(usual.goal);
    expect(apart(other.mouse, other.goal)).toBeLessThan(apart(other.cat, other.goal));
  });

  describe('with cover only where the test wants it', () => {
    const { sand } = world.grids;
    const covers = (...points: Vec2[]) => {
      const cover = new Uint8Array(sand.cover.length);
      for (const point of points) cover[tileAt(sand, point)] = 1;
      return { ...world, grids: { ...world.grids, sand: { ...sand, cover } } };
    };
    /** The cat is right behind the mouse, in the east. */
    const flight = (points: Vec2[], untilStep?: number) => {
      const game = habitat(
        (state) => {
          state.world.zones.sand.prey = [mouseAt({ x: 36.5, y: 28.5 }, { alert: 100 })];
          state.world.nextId = 2;
          state.player.pos = { zone: 'sand', x: 38, y: 28.5 };
        },
        false,
        covers(...points),
      );
      game.run(1);
      expect(game.mouse()?.mode).toBe('flee');
      if (untilStep !== undefined) {
        game.set(({ world: { zones, activeStep } }) => {
          Object.assign(zones.sand.prey[0] ?? {}, { untilStep: activeStep + untilStep });
        });
      }
      return game;
    };
    const [west, far, behind, beyond] = [32.5, 28.5, 39.5, 43.5].map((x) => ({ x, y: 28.5 }));
    if (!west || !far || !behind || !beyond) throw new Error('no point');

    it('takes the nearest one that is safe', () => {
      expect(flight([far, west]).mouse()?.path.at(-1)).toEqual(west);
      expect(flight([behind, far]).mouse()?.path.at(-1)).toEqual(far);
    });

    it('takes the one with the best chance if none is safe', () => {
      const leadOf = (point: Vec2) =>
        apart({ x: 38, y: 28.5 }, point) - apart({ x: 36.5, y: 28.5 }, point);
      // The cat would be first everywhere. The better one lies in the north, then in the south.
      for (const [better, worse] of [
        [
          { x: 37.5, y: 24.5 },
          { x: 38.5, y: 31.5 },
        ],
        [
          { x: 37.5, y: 32.5 },
          { x: 38.5, y: 24.5 },
        ],
        [{ x: 38.5, y: 26.5 }, behind],
      ] as const) {
        expect(leadOf(better)).toBeLessThan(0);
        expect(leadOf(worse)).toBeLessThan(leadOf(better));
        expect(flight([worse, better]).mouse()?.path.at(-1)).toEqual(better);
      }
    });

    it('does not set out for one that it would not reach in six seconds', () => {
      // 25.2 tiles at 4.2 tiles each second.
      const game = flight([{ x: 9.5, y: 28.5 }]);
      expect(game.mouse()?.path).toEqual([]);
      game.run(1);
      expect(game.mouse()).toBeUndefined();
    });

    it('is gone after this time in any case', () => {
      const game = flight([far], 5);
      game.run(5);
      expect(game.mouse()?.path).not.toEqual([]);
      game.run(1);
      expect(game.mouse()).toBeUndefined();
    });
  });

  it('comes to the other end if the player stands in its way', () => {
    const beside = (x: number) =>
      habitat((state) => (state.player.pos = { zone: 'sand', x, y: 28.5 }));
    // Closer than five tiles is in its way.
    const near = beside(41.4);
    near.run(1);
    expect(near.mouse()?.pos).toEqual(WAY[2]);
    const game = beside(35.5);
    game.run(1);
    expect(game.mouse()?.pos).toEqual(WAY[2]);
    // And turns back there like any other.
    game.set((state) => (state.player.pos = pointOf('lessonStart')));
    game.run(120);
    expect(game.mouse()?.pos.x).toBe(33.5);
    game.run(120);
    expect(game.mouse()?.pos.x).toBe(36.5);
  });

  it('only comes while it is needed, and stays if it is already there', () => {
    const game = habitat(undefined, false);
    game.run(60);
    expect(game.mouse()).toBeUndefined();
    game.need(true);
    game.run(1);
    expect(game.mouse()).toBeDefined();
    game.need(false);
    game.run(60);
    expect(game.mouse()).toBeDefined();
  });

  it('is gone once the player has left its zone', () => {
    const game = habitat();
    game.run(1);
    const first = game.mouse()?.id;
    game.set((state) => (state.player.pos = pointOf('gate')));
    game.run(1);
    expect(game.now().world.zones.sand.prey).toEqual([]);
    // It does not come along either.
    expect(game.now().world.zones.camp.prey).toEqual([]);
    game.set((state) => (state.player.pos = pointOf('lessonStart')));
    game.run(1);
    expect(game.mouse()).toMatchObject({ pos: WAY[0] });
    expect(game.mouse()?.id).not.toBe(first);
  });

  it('has nothing to do with the other animals of the zone', () => {
    const wild = (changes: Partial<PreyActor>) => {
      const animal: PreyActor = { ...mouseAt({ x: 20.5, y: 24.5 }, changes), id: 'animal/9' };
      delete animal.quest;
      return animal;
    };
    const game = habitat((state) => {
      state.world.zones.sand.prey = [wild({})];
    });
    game.run(1);
    const ids = () => game.now().world.zones.sand.prey.map(({ id }) => id);
    expect(ids()).toHaveLength(2);
    // They stay where they are when the player leaves. Only the one of the lesson is over.
    game.set((state) => (state.player.pos = pointOf('gate')));
    game.run(1);
    expect(ids()).toEqual(['animal/9']);

    // One that has run away keeps none of the lesson waiting.
    const other = habitat((state) => {
      state.world.zones.sand.prey = [wild({ mode: 'flee', path: [] })];
      state.tutorial.preyAtStep = 0;
    }, false);
    other.run(1);
    expect(other.now().world.zones.sand.prey).toEqual([]);
    expect(other.now().tutorial.preyAtStep).toBe(0);
  });

  it('leaves a trail of the last twelve seconds where it has really been', () => {
    const game = habitat((state) => (state.player.pos = { zone: 'sand', x: 50.5, y: 32.5 }));
    const been: Vec2[] = [];
    game.run(500, STILL, () => been.push(game.mouse()?.pos ?? STILL));
    const { trail = [] } = game.mouse() ?? {};
    const { activeStep } = game.now().world;
    expect(trail.length).toBeGreaterThan(8);
    expect(trail.length).toBeLessThanOrEqual(MAX_TRAIL);
    for (const { x, y, step } of trail) {
      expect(been).toContainEqual({ zone: 'sand', x, y });
      expect(activeStep - step).toBeLessThanOrEqual(250);
    }
  });

  it('leaves a single point while it stays where it is', () => {
    const game = watching(4.5);
    game.run(200);
    expect(game.mouse()?.trail).toHaveLength(1);
  });
});

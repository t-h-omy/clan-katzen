import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import { quantize } from '../../src/game/core/clock.ts';
import type { FactDraft } from '../../src/game/core/commands.ts';
import type { GameState, Vec2 } from '../../src/game/core/state.ts';
import { MAX_ON_GROUND } from '../../src/game/systems/ground.ts';
import { createHunt } from '../../src/game/systems/hunt.ts';
import { isSolid } from '../../src/game/world/grid.ts';
import { exitOf, isLeaving } from '../../src/game/world/portals.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { caught, rulesForState } from '../fixtures/game.ts';
import { lessonStep, mouseAt, pointOf } from '../fixtures/hunt.ts';
import { until } from '../fixtures/walk.ts';

const world = createWorld(content);
const START = pointOf('lessonStart');
const WEST = { x: -1, y: 0 };
const EAST = { x: 1, y: 0 };
const STILL = { x: 0, y: 0 };

/** The player and nothing else that moves. Each run is one step after the other. */
function ground(change: (state: GameState) => void = () => undefined, { practice = true } = {}) {
  let state = lessonStep('T02', 'hunt');
  state.world.nextId = 60;
  change(state);
  const hunting = createHunt(world, balance, content.prey, () => practice);
  const facts: FactDraft[] = [];
  const step = (direction?: Vec2) => {
    const before = structuredClone(state);
    const commands = direction ? [{ type: 'AttackOrPounce' as const, direction }] : [];
    const held = { move: STILL, sprint: false, crouch: false };
    const change = hunting.phase(state, { held, commands });
    expect(state).toEqual(before);
    state = { ...state, ...change?.patch };
    facts.push(...(change?.facts ?? []));
    // As the coordinator does at the end of each step.
    const activeStep = state.world.activeStep + 1;
    const playedTime = state.world.playedTime + 50;
    state = { ...state, world: { ...state.world, activeStep, playedTime } };
  };
  return {
    hunting,
    facts,
    now: () => state,
    step,
    aim: (held: Vec2) => hunting.aim(state, held),
    /** Up to the step in which the paws answer again. Returns how many that were. */
    jump(direction: Vec2): number {
      step(direction);
      let steps = 1;
      while (state.player.action && steps < 40) {
        step();
        steps += 1;
      }
      return steps;
    },
    of: (type: FactDraft['type']) => facts.filter((fact) => fact.type === type),
  };
}
/** A mouse so many tiles away from the player, and so many beside the line. */
const mouse = (distance: number, beside = 0) =>
  mouseAt({ x: START.x - distance, y: START.y + beside });
const withMouse =
  (distance: number, beside = 0, more: (state: GameState) => void = () => undefined) =>
  (state: GameState) => {
    state.world.zones.sand.prey = [mouse(distance, beside)];
    more(state);
  };
const problemsOf = (state: GameState) => {
  const checked = checkState(structuredClone(state), rulesForState);
  return checked.ok ? [] : checked.problems;
};

describe('HUNT-02 the jump', () => {
  it('takes 0.6 seconds, goes 1.5 tiles without prey and costs 10 stamina once', () => {
    const game = ground();
    const { stamina } = game.now().player;
    game.step(WEST);
    expect(game.now().player.stamina).toBe(stamina - 10);
    expect(game.now().player.action).toMatchObject({
      kind: 'pounce',
      length: 1.5,
      direction: WEST,
    });
    const way: number[] = [];
    let steps = 1;
    const isOver = () => game.now().player.action === undefined;
    until(isOver, () => {
      // A second press in the middle of the jump changes nothing.
      game.step(steps < 11 ? EAST : undefined);
      steps += 1;
      way.push(START.x - game.now().player.pos.x);
    });
    expect(steps).toBe(12);
    // 120 ms to gather, 180 ms in the air, 300 ms to land.
    expect(way.slice(0, 6).map((x) => Number(x.toFixed(3)))).toEqual([
      0, 0.25, 0.667, 1.083, 1.5, 1.5,
    ]);
    expect(way.at(-1)).toBeCloseTo(1.5, 6);
    expect(game.now().player.stamina).toBe(stamina - 10);
    expect(game.of('missed')).toHaveLength(1);
    expect(game.of('moved').length).toBeGreaterThan(0);
  });

  it('catches what it reaches: one fact, one piece, its experience', () => {
    const game = ground(withMouse(2));
    game.jump(WEST);
    const { player, world: after, tutorial } = game.now();
    expect(game.of('preyCaught')).toHaveLength(1);
    expect(game.of('missed')).toEqual([]);
    const [item] = player.prey;
    expect(player.prey).toHaveLength(1);
    expect(item).toMatchObject({
      kind: 'mouse',
      remainingPortions: 1,
      rootCatchId: item?.id,
      source: 'player',
      actorId: 'player',
      caughtAtTick: game.now().tick,
    });
    expect(game.of('preyCaught')[0]?.payload).toEqual({
      preyId: 'animal/1',
      itemId: item?.id,
      kind: 'mouse',
      portions: 1,
    });
    expect(after.zones.sand.prey).toEqual([]);
    expect(after.zones.sand.ground).toEqual([]);
    // Five for the catch and three for a new species, only the first time.
    expect(player.skills.hunt).toEqual({ xp: 8, earnedToday: 8 });
    expect(player.species).toEqual(['mouse']);
    expect(tutorial).toMatchObject({ misses: 0 });
    // It stops where it touches the mouse, not behind it.
    expect(START.x - player.pos.x).toBeCloseTo(2 - 0.35, 3);
    expect(problemsOf(game.now())).toEqual([]);

    const again = ground(withMouse(2, 0, (state) => (state.player.species = ['mouse'])));
    again.jump(WEST);
    expect(again.now().player.skills.hunt.xp).toBe(5);
    expect(again.now().player.species).toEqual(['mouse']);
  });

  it('brings as many portions as the kind of prey has', () => {
    for (const { id, portions } of content.prey) {
      const game = ground((state) => {
        const animal = { ...mouse(2), kind: id };
        delete animal.quest;
        state.world.zones.sand.prey = [animal];
      });
      game.jump(WEST);
      expect(game.of('preyCaught')[0]?.payload, id).toMatchObject({ kind: id, portions });
      expect(game.now().player.prey, id).toMatchObject([{ kind: id, remainingPortions: portions }]);
    }
    expect(new Set(content.prey.map(({ portions }) => portions)).size).toBeGreaterThan(1);
  });

  it('looks where it jumps and lands on a point that a save can keep', () => {
    const game = ground((state) => {
      state.world.zones.sand.prey = [mouse(2, 0.3)];
      state.settings.aimAssist = true;
    });
    game.step({ x: -1, y: 0 });
    const { action, facing } = game.now().player;
    if (action?.kind !== 'pounce') throw new Error('no jump');
    expect(action.direction.y).toBeGreaterThan(0);
    expect(facing).toEqual(action.direction);
    const isOver = () => game.now().player.action === undefined;
    until(isOver, () => {
      game.step();
      const { x, y } = game.now().player.pos;
      expect([x, y]).toEqual([quantize(x), quantize(y)]);
    });
  });

  it('hits exactly what lies within its reach and its width', () => {
    const catches = (distance: number, beside = 0) => {
      const game = ground(
        withMouse(distance, beside, (state) => (state.settings.aimAssist = false)),
      );
      game.jump(WEST);
      return game.of('preyCaught').length;
    };
    // 2.5 tiles and half of a body 0.7 tiles wide. The very end belongs to nobody.
    expect(catches(2.849)).toBe(1);
    expect(catches(2.85)).toBe(0);
    expect(catches(1.5, 0.349)).toBe(1);
    expect(catches(1.5, 0.35)).toBe(0);
  });

  it('is stopped by a wall first when both are equally far', () => {
    // The cliff begins at 44, so the jump ends at 43.68.
    const beside = (x: number, y = 17.5) => {
      const game = ground((state) => {
        state.player.pos = { zone: 'sand', x: 42.5, y: 17.5 };
        state.world.zones.sand.prey = [mouseAt({ x, y })];
      });
      const { length } = game.aim(EAST);
      game.jump(EAST);
      return { length, caught: game.of('preyCaught').length, x: game.now().player.pos.x };
    };
    const clear = beside(43.5);
    expect(clear).toMatchObject({ caught: 1 });
    expect(clear.length).toBeCloseTo(1.18, 2);
    // A mouse in a corner whose body begins exactly where the wall ends the jump.
    const tie = beside(42.5 + clear.length + 0.35);
    expect(tie).toMatchObject({ caught: 0 });
    expect(tie.x).toBeCloseTo(42.5 + clear.length, 5);
    expect(beside(42.5 + clear.length + 0.34)).toMatchObject({ caught: 1 });
  });

  it('never leaves the zone', () => {
    const portal =
      world.portals.find(({ id }) => id === 'sand-camp') ??
      world.portals.find(({ zone, to }) => zone === 'sand' && to.startsWith('camp'));
    if (!portal) throw new Error('no passage');
    const exit = exitOf(portal, world.grids.sand);
    const from = { zone: 'sand', x: exit.x - 2, y: exit.y } as const;
    const game = ground((state) => (state.player.pos = from));
    game.jump(EAST);
    const { pos } = game.now().player;
    expect(pos.zone).toBe('sand');
    expect(pos.x).toBeGreaterThan(from.x + 1);
    // Not even the mouth of the passage, where the next step would lead out.
    expect(isLeaving(portal, world.grids.sand, from, pos)).toBe(false);
  });

  it('counts a miss only on the first hunt, and always makes noise', () => {
    const lesson = ground(withMouse(2, 2));
    lesson.step(WEST);
    until(() => lesson.of('missed').length > 0, lesson.step);
    // Until the paws answer again the cat is as loud as in a sprint.
    expect(lesson.now().player.action).toMatchObject({ outcome: 'missed' });
    expect(lesson.of('missed')[0]?.payload).toEqual({ attackId: 'attack/60' });
    expect(lesson.now().tutorial.misses).toBe(1);
    const later = ground(withMouse(2, 2), { practice: false });
    later.jump(WEST);
    expect(later.of('missed')).toHaveLength(1);
    expect(later.now().tutorial.misses).toBe(0);
  });

  it('leaves the catch where it was if the bag is full', () => {
    const game = ground(
      withMouse(2, 0.1, (state) => {
        state.player.prey = [caught(state), caught(state), caught(state), caught(state)];
      }),
    );
    game.jump(WEST);
    const { player, world: after } = game.now();
    expect(player.prey).toHaveLength(4);
    expect(after.zones.sand.ground).toHaveLength(1);
    const [lying] = after.zones.sand.ground;
    expect(lying?.item.id).toBe((game.of('preyCaught')[0]?.payload as { itemId: string }).itemId);
    expect(lying?.pos).toEqual({ zone: 'sand', x: START.x - 2, y: START.y + 0.1 });
    expect(player.skills.hunt.xp).toBe(8);
    expect(problemsOf(game.now())).toEqual([]);
  });

  it('catches nothing that can neither be carried nor lie anywhere', () => {
    const among = (lying: number) => {
      const game = ground(
        withMouse(2, 0, (state) => {
          state.player.prey = [caught(state), caught(state), caught(state), caught(state)];
          state.world.zones.sand.ground = Array.from({ length: lying }, (_, index) => {
            const pos = { zone: 'sand' as const, x: 10.5 + (index % 8), y: 30.5 };
            return { item: caught(state), pos };
          });
        }),
      );
      game.jump(WEST);
      return [game.of('preyCaught').length, game.now().world.zones.sand.prey.length];
    };
    expect(among(MAX_ON_GROUND - 1)).toEqual([1, 0]);
    expect(among(MAX_ON_GROUND)).toEqual([0, 1]);
  });

  it('lets 1.5 seconds pass before another mouse of the lesson may come', () => {
    const after = (change: (state: GameState) => void = () => undefined) => {
      const game = ground(withMouse(2, 0, change));
      game.step(WEST);
      until(() => game.of('preyCaught').length > 0, game.step);
      const { tutorial, world: now } = game.now();
      return tutorial.preyAtStep - (now.activeStep - 1);
    };
    expect(after()).toBe(30);
    // Other prey has nothing to do with that.
    const wild = (state: GameState) => {
      for (const animal of state.world.zones.sand.prey) delete animal.quest;
      state.tutorial.preyAtStep = 0;
    };
    expect(after(wild)).toBeLessThan(0);
  });

  it('takes only one of two that sit together, the nearer one', () => {
    const game = ground((state) => {
      state.world.zones.sand.prey = [
        // The cat comes past both of them within the same step.
        { ...mouse(2.5), id: 'animal/1' },
        { ...mouse(2.2), id: 'animal/2' },
      ];
    });
    game.jump(WEST);
    expect(game.of('preyCaught')).toHaveLength(1);
    expect(game.of('preyCaught')[0]?.payload).toMatchObject({ preyId: 'animal/2' });
    expect(game.now().world.zones.sand.prey.map(({ id }) => id)).toEqual(['animal/1']);
  });

  it('needs 10 stamina and some energy, and nothing else', () => {
    const tired = ground((state) => (state.player.stamina = 9.9));
    expect(tired.hunting.refusal(tired.now())).toBe('tired');
    tired.step(WEST);
    expect(tired.now().player).toMatchObject({ stamina: 9.9 });
    expect(tired.now().player.action).toBeUndefined();
    const enough = ground((state) => (state.player.stamina = 10));
    expect(enough.hunting.refusal(enough.now())).toBeUndefined();
    enough.step(WEST);
    expect(enough.now().player.stamina).toBe(0);
    expect(enough.hunting.refusal(enough.now())).toBe('busy');
    const exhausted = ground((state) => (state.player.energy = 0));
    expect(exhausted.hunting.refusal(exhausted.now())).toBe('exhausted');
    exhausted.step(WEST);
    expect(exhausted.now().player.action).toBeUndefined();
  });
});

describe('where a jump leads', () => {
  /** Degrees from west, clockwise on the screen. */
  const at = (degrees: number, distance = 2): Vec2 => ({
    x: -distance * Math.cos((degrees * Math.PI) / 180),
    y: -distance * Math.sin((degrees * Math.PI) / 180),
  });
  const seen = (degrees: number, change: (state: GameState) => void = () => undefined) =>
    ground((state) => {
      const { x, y } = at(degrees);
      state.world.zones.sand.prey = [mouseAt({ x: START.x + x, y: START.y + y })];
      state.settings.aimAssist = true;
      change(state);
    });
  /** How far the jump turns from west. */
  const turn = ({ direction }: { direction: Vec2 }) =>
    Math.round((Math.atan2(-direction.y, -direction.x) * 180) / Math.PI) || 0;

  it('helps up to 15 degrees with prey that lies within 35', () => {
    expect(turn(seen(10).aim(WEST))).toBe(10);
    expect(turn(seen(-10).aim(WEST))).toBe(-10);
    expect(seen(10).aim(WEST).target).toBe('animal/1');
    expect(turn(seen(30).aim(WEST))).toBe(15);
    // Beyond that it jumps where the player wants.
    expect(seen(36).aim(WEST)).toMatchObject({ direction: WEST, target: undefined, length: 1.5 });
  });

  it('helps up to 25 degrees with the hunting aid, and not at all if it is turned off', () => {
    const assisted = (state: GameState) => void (state.settings.huntAssist = true);
    expect(turn(seen(24, assisted).aim(WEST))).toBe(24);
    expect(turn(seen(33, assisted).aim(WEST))).toBe(25);
    const alone = (state: GameState) => {
      state.settings.aimAssist = false;
      state.settings.huntAssist = true;
    };
    expect(turn(seen(10, alone).aim(WEST))).toBe(0);
  });

  it('reaches 2.5 tiles, more with the aid and with experience', () => {
    const reach = (change?: (state: GameState) => void) => seen(0, change).aim(WEST).length;
    expect(reach()).toBe(2.5);
    expect(reach((state) => (state.settings.huntAssist = true))).toBe(2.75);
    expect(reach((state) => (state.player.skills.hunt.xp = 1000))).toBeCloseTo(2.66, 6);
  });

  /** With animals so many tiles away in these directions. */
  const among = (...animals: [degrees: number, distance: number][]) =>
    ground((state) => {
      state.settings.aimAssist = true;
      state.world.zones.sand.prey = animals.map(([degrees, distance], index) => {
        const { x, y } = at(degrees, distance);
        const id = `animal/${index + 1}` as const;
        return mouseAt({ x: START.x + x, y: START.y + y }, { id });
      });
    });

  it('is tempted by prey up to twice as far away as it reaches', () => {
    expect(turn(among([10, 4.9]).aim(WEST))).toBe(10);
    expect(among([10, 4.9]).aim(WEST)).toMatchObject({ length: 2.5, target: undefined });
    expect(among([10, 5.1]).aim(WEST)).toMatchObject({ direction: WEST, length: 1.5 });
  });

  it('turns to the nearest one', () => {
    expect(turn(among([10, 2.2], [-12, 1.8]).aim(WEST))).toBe(-12);
    expect(turn(among([10, 1.8], [-12, 2.2]).aim(WEST))).toBe(10);
  });

  it('does not see through walls', () => {
    const { sand } = world.grids;
    const isOpen = (column: number, row: number) => !isSolid(sand, column, row);
    const rows = Array.from({ length: sand.height - 4 }, (_, index) => index + 2);
    const columns = Array.from({ length: sand.width - 6 }, (_, index) => index + 3);
    const [spot] = rows.flatMap((row) =>
      columns
        .filter((column) => {
          const sides = [-2, -1, 1, 2].flatMap((x) => [-1, 0, 1].map((y) => [x, y] as const));
          return !isOpen(column, row) && sides.every(([x, y]) => isOpen(column + x, row + y));
        })
        .map((column) => ({ x: column + 0.5, y: row + 0.5 })),
    );
    if (!spot) throw new Error('nothing stands alone');
    const beyond = ground((state) => {
      state.settings.aimAssist = true;
      state.player.pos = { zone: 'sand', x: spot.x - 1.2, y: spot.y };
      state.world.zones.sand.prey = [mouseAt({ x: spot.x + 1.2, y: spot.y + 0.3 })];
    });
    expect(beyond.aim(EAST)).toMatchObject({ direction: EAST, target: undefined });
  });

  it('follows the paws without a direction, and the stick with one', () => {
    const game = seen(0, (state) => (state.player.facing = WEST));
    expect(game.aim(STILL).target).toBe('animal/1');
    expect(game.aim({ x: 0.1, y: 0 }).target).toBe('animal/1');
    expect(game.aim(EAST)).toMatchObject({ direction: EAST, target: undefined });
    expect(game.aim({ x: -0.3, y: 0 }).direction).toEqual(WEST);
  });

  it('promises only what it holds', () => {
    // Everything within reach is caught where it stands, everything else is not.
    for (const distance of [0.7, 1.5, 2.4, 2.84, 2.86, 3.5, 5]) {
      const game = ground(withMouse(distance));
      const { target } = game.aim(WEST);
      game.jump(WEST);
      expect(game.of('preyCaught').length, `${distance}`).toBe(target ? 1 : 0);
    }
  });

  it('catches at least three of five calm animals within its reach and its cone', () => {
    // GDD §17.3, for a player who looks only roughly at them. Where the arc shows, it is all.
    const angles = Array.from({ length: 71 }, (_, index) => index - 35);
    for (const distance of [0.7, 1, 1.5, 2, 2.5]) {
      const hits = angles.filter((degrees) => {
        const { x, y } = at(degrees, distance);
        const game = ground((state) => {
          state.world.zones.sand.prey = [mouseAt({ x: START.x + x, y: START.y + y })];
          state.settings.aimAssist = true;
        });
        return game.aim(WEST).target;
      });
      expect(hits.length / angles.length, `${distance}`).toBeGreaterThanOrEqual(0.6);
    }
  });

  it('HUNT-01 reaches no bird that has taken off, but one that is only startled', () => {
    const sparrow = (mode: 'startled' | 'flee', kind: 'sparrow' | 'mouse' = 'sparrow') =>
      ground((state) => {
        const animal = { ...mouse(1.5), kind, mode };
        delete animal.quest;
        state.world.zones.sand.prey = [animal];
      });
    for (const [game, count] of [
      [sparrow('startled'), 1],
      [sparrow('flee'), 0],
      [sparrow('flee', 'mouse'), 1],
    ] as const) {
      expect(game.aim(WEST).target).toBe(count ? 'animal/1' : undefined);
      game.jump(WEST);
      expect(game.of('preyCaught')).toHaveLength(count);
      expect(game.of('missed')).toHaveLength(1 - count);
    }
  });

  it('leaves the prey of another clan alone', () => {
    const border = (...places: number[]) =>
      ground((state) => {
        state.player.pos = { zone: 'wind', x: 7, y: 26.5 };
        state.world.zones.sand.prey = [];
        state.world.zones.wind.prey = places.map((x, index) => {
          const pos = { zone: 'wind' as const, x, y: 26.5 };
          const animal = { ...mouseAt(pos), id: `animal/${index + 1}` as const, pos };
          delete animal.quest;
          return animal;
        });
      });
    const foreign = border(5.5);
    expect(foreign.aim(WEST)).toMatchObject({ target: undefined, isForeign: true });
    foreign.jump(WEST);
    expect(foreign.of('preyCaught')).toEqual([]);
    expect(foreign.now().world.zones.wind.prey).toHaveLength(1);
    const own = border(6.2);
    expect(own.aim(WEST)).toMatchObject({ target: 'animal/1', isForeign: false });
    expect(border(6.2, 5.5).aim(WEST)).toMatchObject({ target: 'animal/1', isForeign: false });
  });
});

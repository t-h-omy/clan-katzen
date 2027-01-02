import { describe, expect, it } from 'vitest';
import { world } from '../../src/app/rules.ts';
import { createGuide } from '../../src/app/guide.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import type { QuestDef } from '../../src/game/core/content.ts';
import type { GameState, Position, PreyActor, Vec2, ZoneId } from '../../src/game/core/state.ts';
import { fits, tileAt } from '../../src/game/world/grid.ts';
import { costsFrom, findPath, isLineClear } from '../../src/game/world/path.ts';
import { exitOf } from '../../src/game/world/portals.ts';
import { slide } from '../../src/game/world/slide.ts';
import { standsAt } from '../../src/game/world/validate-maps.ts';
import { PRIORITY } from '../fixtures/day.ts';
import { caught, finishTraining, sliceGame } from '../fixtures/game.ts';
import { lessonStep, mouseAt, pointOf } from '../fixtures/hunt.ts';

const reach = balance.movement.interactionRange;
const guide = createGuide(world, content, balance);

/** The first lesson at this step. */
function at(stepIndex: number, met: Record<string, number> = {}, status = 'active'): GameState {
  const state = sliceGame();
  const quest = state.quests['T01'];
  if (!quest) throw new Error('no lesson');
  Object.assign(quest, { stepIndex, status });
  Object.assign(quest.objectives, met);
  return state;
}
const aims = (state: GameState) => guide.aimsOf(state, 'T01').map(({ objective }) => objective);

describe('where a quest goes on', () => {
  it('names nothing as long as any way will do', () => {
    const sneaking = lessonStep('T02', 'sneak');
    expect(guide.followed(sneaking)).toBe('T02');
    expect(guide.aimsOf(sneaking, 'T02')).toEqual([]);
  });

  it('leads to the ball of moss, also while the cat only has to sneak', () => {
    for (const [step, met, ball] of [
      [0, {}, 'ball1'],
      [0, { chase: 2 }, 'ball3'],
      [1, { chase: 3 }, 'ball4'],
      [2, { chase: 3, pounce: 1 }, 'ball5'],
    ] as const) {
      const { zone, ...pos } = pointOf(ball);
      expect(guide.aimsOf(at(step, met), 'T01')).toMatchObject([
        { lead: { zone, prey: 'ball', pos } },
      ]);
    }
  });

  it('leads to the cat that asks, wherever it is right now', () => {
    const state = at(3);
    const leader = state.npcs['leader'];
    if (!leader) throw new Error('no leader');
    leader.pos = { zone: 'camp', x: 30.2, y: 20.7 };
    expect(guide.aimsOf(state, 'T01')).toEqual([
      { objective: 'name', lead: { zone: 'camp', npc: 'leader', pos: { x: 30.2, y: 20.7 } } },
    ]);
  });

  it('leads to the places that are still open, in their order', () => {
    expect(aims(at(4))).toEqual(['pile', 'healerDen', 'apprenticeDen']);
    expect(aims(at(4, { healerDen: 1 }))).toEqual(['pile', 'apprenticeDen']);
    expect(guide.aimsOf(at(4), 'T01')[0]?.lead).toEqual({ zone: 'camp', place: 'pile' });
  });

  it('leads to the report at the end, and then nowhere', () => {
    const met = { pile: 1, healerDen: 1, apprenticeDen: 1 };
    expect(guide.aimsOf(at(4, met, 'ready'), 'T01')).toMatchObject([
      { objective: 'report', lead: { npc: 'birch' } },
    ]);
    const over = sliceGame();
    finishTraining(over);
    expect(guide.followed(over)).toBeUndefined();
    expect(aims(over)).toEqual([]);
    expect(guide.aimsOf(over, 'T99')).toEqual([]);
  });

  it('follows the chosen quest, and the story once that is over', () => {
    const [lesson] = content.quests;
    if (!lesson) throw new Error('no lesson');
    const second: QuestDef = { ...lesson, id: 'S01' };
    const both = createGuide(world, { ...content, quests: [lesson, second] }, balance);
    const state = at(1);
    const quest = state.quests['T01'];
    if (!quest) throw new Error('no lesson');
    state.quests['S01'] = { ...quest, id: 'S01', defId: 'S01' };
    expect(both.followed(state)).toBe('T01');
    state.world.pinnedQuest = 'S01';
    expect(both.followed(state)).toBe('S01');
    state.quests['S01'].status = 'completed';
    expect(both.followed(state)).toBe('T01');
  });
});

describe('what a player knows by now', () => {
  const ALL = ['move', 'sneak', 'act', 'interact', 'sprint', 'scent', 'cycle', 'needs', 'clan'];

  it('grows with the lessons, one control after the other', () => {
    expect(guide.known(at(0))).toEqual(['move']);
    expect(guide.known(at(1))).toEqual(['move', 'sneak']);
    expect(guide.known(at(2))).toEqual(['move', 'sneak', 'act']);
    expect(guide.known(at(3))).toEqual(['move', 'sneak', 'act', 'interact']);
    const most = ALL.filter((feature) => feature !== 'scent');
    expect(guide.known(at(4))).toEqual(most);
    expect(guide.known(at(4, {}, 'ready'))).toEqual(most);
    expect(guide.known(lessonStep('T02', 'way'))).toEqual(most);
    for (const step of ['scent', 'hunt']) {
      expect(guide.known(lessonStep('T02', step))).toEqual(ALL);
    }
    const over = sliceGame();
    finishTraining(over);
    expect(guide.known(over)).toEqual(ALL);
  });

  it('is the same list until something new comes', () => {
    const first = guide.known(at(1));
    expect(guide.known(at(1, { stalk: 500 }))).toBe(first);
    expect(guide.known(at(2))).not.toBe(first);
  });

  it('is practised in the lesson that runs', () => {
    expect([0, 1, 2, 3, 4].map((step) => guide.practised(at(step)))).toEqual([
      ...['move', 'sneak', 'act', 'interact'],
      undefined,
    ]);
    expect(guide.practised(at(4, {}, 'ready'))).toBe('interact');
    const second = ['way', 'scent', 'sneak', 'hunt'].map((step) => lessonStep('T02', step));
    expect(second.map(guide.practised)).toEqual([undefined, 'scent', 'sneak', 'act']);
    const over = sliceGame();
    finishTraining(over);
    expect(guide.practised(over)).toBeUndefined();
  });

  it('tells play from the rest of the lesson, and who has not done anything yet', () => {
    expect([0, 1, 2, 3, 4].map((step) => guide.isPlaying(at(step)))).toEqual([
      ...[true, true, true],
      ...[false, false],
    ]);
    // There is nothing to play with.
    expect(guide.isPlaying(lessonStep('T02', 'sneak'))).toBe(false);
    expect(guide.isNew(at(0))).toBe(true);
    expect(guide.isNew(at(0, { chase: 1 }))).toBe(false);
    expect(guide.isNew(lessonStep('T02', 'way'))).toBe(false);
  });
});

describe('the prey of a lesson', () => {
  const [near, middle] = ['lessonMouse1', 'lessonMouse2'].map(pointOf);
  const only = (state: GameState, id: string) => guide.aimsOf(state, id)[0]?.lead;
  const withMouse = (changes: Partial<PreyActor> = {}) => {
    const state = lessonStep('T02', 'hunt');
    state.world.zones.sand.prey = [mouseAt(middle ?? state.player.pos, changes)];
    return state;
  };

  it('is what the mentor would point at, there or on its way', () => {
    expect(guide.quarry(sliceGame())).toBeUndefined();
    expect(guide.quarry(withMouse())).toMatchObject({
      mentor: 'birch',
      kind: 'mouse',
      pos: { x: middle?.x, y: middle?.y },
      isThere: true,
    });
    // One that runs away is as good as gone. The next one comes as far away as it can.
    const gone = { isThere: false, pos: { zone: 'sand', x: near?.x, y: near?.y } };
    expect(guide.quarry(withMouse({ mode: 'flee' }))).toMatchObject(gone);
    const west = lessonStep('T02', 'hunt', 'lessonMouse3');
    expect(guide.quarry(west)).toMatchObject(gone);
    const last = pointOf('lessonMouse3');
    expect(guide.quarry(lessonStep('T02', 'hunt', 'lessonMouse1'))).toMatchObject({
      isThere: false,
      pos: { zone: 'sand', x: last.x, y: last.y },
    });
    // Prey that is not part of the lesson does not count.
    const wild = withMouse();
    delete wild.world.zones.sand.prey[0]?.quest;
    expect(guide.quarry(wild)?.isThere).toBe(false);
  });

  it('is where the arrow leads until it is in sight, and after three misses all the way', () => {
    const mouse = { zone: 'sand', prey: 'mouse', pos: { x: middle?.x, y: middle?.y } };
    const at = (distance: number, misses = 0) => {
      const state = withMouse();
      state.player.pos = { zone: 'sand', x: (middle?.x ?? 0) + distance, y: middle?.y ?? 0 };
      state.tutorial.misses = misses;
      return only(state, 'T02');
    };
    expect(at(8)).toEqual(mouse);
    expect(at(5.1)).toEqual(mouse);
    expect(at(5)).toBeUndefined();
    expect(at(1, 2)).toBeUndefined();
    expect(at(1, 3)).toEqual(mouse);
    // Nobody can see one that has yet to come, however near that will be.
    expect(only(lessonStep('T02', 'hunt', 'lessonMouse2'), 'T02')).toEqual({
      zone: 'sand',
      prey: 'mouse',
      pos: { x: near?.x, y: near?.y },
    });
    // From the camp the arrow leads to the place, with or without misses.
    for (const misses of [0, 3]) {
      const away = lessonStep('T02', 'hunt', 'gate');
      away.tutorial.misses = misses;
      expect(only(away, 'T02')).toMatchObject({ zone: 'sand', prey: 'mouse' });
    }
  });

  it('leads back from the pile if the bag is empty, first to what still lies somewhere', () => {
    const state = lessonStep('T03', 'give', 'pile');
    state.player.prey = [];
    expect(only(state, 'T03')).toMatchObject({ zone: 'sand', prey: 'mouse' });
    const pos = { x: 31.2, y: 27.4 };
    const item = caught(state, 'mouse');
    state.world.zones.sand.ground = [{ item, pos: { zone: 'sand', ...pos } }];
    expect(only(state, 'T03')).toEqual({ zone: 'sand', prey: 'mouse', pos });
    state.player.prey = [caught(state, 'mouse')];
    expect(only(state, 'T03')).toEqual({ zone: 'camp', place: 'pile' });
  });
});

describe('where the second and the third lesson go on', () => {
  const move = (state: GameState, id: string, pos: Position) => {
    Object.assign(state.npcs[id] ?? {}, { pos });
  };
  const leads = (state: GameState, id: string) =>
    guide
      .aimsOf(state, id)
      .map(({ objective, lead }) => [objective, lead.place ?? lead.npc ?? lead.prey]);

  it('along with the guide, or back to a guide who was left behind', () => {
    const state = lessonStep('T02', 'way', 'gate');
    move(state, 'birch', pointOf('gate'));
    expect(guide.aimsOf(state, 'T02')).toEqual([
      { objective: 'follow', lead: { zone: 'sand' }, cat: 'birch' },
    ]);
    move(state, 'birch', { zone: 'oak', x: 20.5, y: 20.5 });
    expect(guide.aimsOf(state, 'T02')).toEqual([
      {
        objective: 'follow',
        lead: { zone: 'oak', npc: 'birch', pos: { x: 20.5, y: 20.5 } },
        cat: 'birch',
      },
    ]);
  });

  it('to the mentor only from afar, and then to what there is to smell', () => {
    const at = (step: string, pos: Position) => {
      const state = lessonStep('T02', step);
      state.player.pos = pos;
      return leads(state, 'T02');
    };
    // Where the cat comes in, she and the round of the mouse are both far away.
    const entrance = { zone: 'sand' as const, x: 53.5, y: 22.5 };
    expect(at('scent', entrance)).toEqual([['scent', 'birch']]);
    expect(at('sneak', entrance)).toEqual([['sneak', 'birch']]);
    for (const spot of ['lessonMentor', 'lessonStart', 'lessonMouse3']) {
      expect(at('scent', pointOf(spot)), spot).toEqual([['scent', 'mouse']]);
      // Any way will do for sneaking.
      expect(at('sneak', pointOf(spot)), spot).toEqual([]);
    }
    expect(at('scent', pointOf('gate'))).toEqual([['scent', 'birch']]);
  });

  it('to the nearest cat that eats first and has not eaten yet', () => {
    const state = lessonStep('T03', 'feed', 'pile');
    const { x, y } = state.player.pos;
    PRIORITY.forEach((id, index) => {
      move(state, id, { zone: 'camp', x: x + index + 2, y });
      state.schedule.needs[id] = {};
    });
    const feed = (id: string) => {
      state.schedule.needs[id] = { meal: { tick: state.tick, itemId: 'prey/1' } };
    };
    const order = PRIORITY.map((id) => {
      const [guest] = leads(state, 'T03');
      feed(id);
      return guest;
    });
    expect(order).toEqual(PRIORITY.map((id) => ['offer', id]));
    // If nobody is hungry any more, the nearest one is asked all the same.
    expect(leads(state, 'T03')).toEqual([['offer', PRIORITY[0]]]);
  });

  it('back to the hunt if nothing is left to eat', () => {
    for (const [step, objective] of [
      ['feed', 'offer'],
      ['eat', 'eat'],
    ] as const) {
      const state = lessonStep('T03', step, 'pile');
      const lead = () => guide.aimsOf(state, 'T03')[0];
      state.freshKill = [];
      expect(lead(), step).toMatchObject({ objective, lead: { zone: 'sand', prey: 'mouse' } });
      // What still lies somewhere comes first.
      const pos = { x: 31.2, y: 27.4 };
      const item = caught(state, 'mouse');
      state.world.zones.sand.ground = [{ item, pos: { zone: 'sand', ...pos } }];
      expect(lead()?.lead, step).toEqual({ zone: 'sand', prey: 'mouse', pos });
      // What is in the bag goes to the pile first, where everybody eats.
      state.player.prey = [caught(state, 'mouse')];
      expect(lead()?.lead, step).toEqual({ zone: 'camp', place: 'pile' });
      // Nobody can eat what has spoiled.
      for (const { spoilAtTick } of [item]) state.tick = spoilAtTick;
      expect(lead()?.lead, step).toMatchObject({ zone: 'sand', prey: 'mouse' });
    }
  });

  it('to the meal, the water, the talk and the bed', () => {
    const at = (step: string) => leads(lessonStep('T03', step, 'gate'), 'T03');
    // The drink is voluntary and stays open up to the end.
    const drink = ['drink', 'water'];
    expect(at('eat')).toEqual([['eat', 'pile'], drink]);
    expect(at('talk')).toEqual([['talk', 'birch'], drink]);
    expect(at('sleep')).toEqual([['sleep', 'apprenticeDen'], drink]);
  });
});

describe('what the screen shows of the quests', () => {
  const alike = (before: GameState, now: GameState) => guide.looksAlike(before.quests, now.quests);

  it('changes with a step, an objective or a new quest', () => {
    expect(alike(at(2), at(2))).toBe(true);
    expect(alike(at(2), at(3))).toBe(false);
    expect(alike(at(2), at(2, { pile: 1 }))).toBe(false);
    expect(alike(at(2), at(2, {}, 'ready'))).toBe(false);
    const more = at(2);
    const quest = more.quests['T01'];
    if (!quest) throw new Error('no lesson');
    more.quests['T02'] = { ...quest, id: 'T02' };
    expect(alike(at(2), more)).toBe(false);
    expect(alike(more, at(2))).toBe(false);
  });

  it('moves the bar for running time in twenty steps', () => {
    const after = (ms: number) => at(1, { stalk: ms });
    expect(alike(after(0), after(49))).toBe(true);
    expect(alike(after(49), after(50))).toBe(false);
    expect(alike(after(50), after(99))).toBe(true);
    expect(alike(after(950), after(1000))).toBe(false);
  });
});

describe('the way there', () => {
  it('ends beside a place of this zone and at the cat itself', () => {
    const state = sliceGame();
    const pile = content.pois.find(({ id }) => id === 'pile');
    const way = guide.wayTo(state, { zone: 'camp', place: 'pile' });
    if (!pile || !way?.waypoint) throw new Error('no way to the pile');
    expect(way).toMatchObject({ way: [], via: undefined });
    expect(Math.hypot(way.waypoint.x - pile.x, way.waypoint.y - pile.y)).toBeLessThanOrEqual(reach);
    const pos = { x: 30.5, y: 20.5 };
    expect(guide.wayTo(state, { zone: 'camp', npc: 'birch', pos })?.waypoint).toEqual(pos);
  });

  it('takes the nearest of all spots beside a place', () => {
    const state = sliceGame();
    const pile = content.pois.find(({ id }) => id === 'pile');
    if (!pile) throw new Error('no pile');
    const tilesTo = (x: number, y: number) =>
      world.route(state.player.pos, { zone: 'camp', x, y })?.tiles ?? Infinity;
    const ways = standsAt(world, pile, reach).map(({ x, y }) => tilesTo(x, y));
    const { waypoint } = guide.wayTo(state, { zone: 'camp', place: 'pile' }) ?? {};
    expect(Math.min(...ways)).toBeLessThan(Math.max(...ways));
    expect(tilesTo(waypoint?.x ?? 0, waypoint?.y ?? 0)).toBe(Math.min(...ways));
  });

  it('begins at the next passage if the goal lies elsewhere', () => {
    const state = sliceGame();
    const way = guide.wayTo(state, { zone: 'sand' });
    const [first] = way?.way ?? [];
    const portal = world.portals.find(({ id }) => id === first);
    expect(portal?.zone).toBe('camp');
    expect(way?.via).toBe(world.portals.find(({ id }) => id === portal?.to)?.zone);
    expect(way?.waypoint).toBeDefined();
  });

  it('never leads through a zone that is still closed, even if that would be shorter', () => {
    const state = sliceGame();
    state.player.pos = { zone: 'sand', x: 46, y: 6 };
    const home = () => guide.wayTo(state, { zone: 'camp', place: 'highRock' });
    expect(home()).toMatchObject({ way: ['sand-camp'], via: 'camp' });
    finishTraining(state);
    expect(home()).toMatchObject({ way: ['sand-oak', 'oak-camp'], via: 'oak' });
  });

  it('needs none within the zone itself, and there is none through a wall', () => {
    const state = sliceGame();
    expect(guide.wayTo(state, { zone: 'camp' })).toBeUndefined();
    expect(
      guide.wayTo(state, { zone: 'camp', npc: 'birch', pos: { x: 0.5, y: 0.5 } }),
    ).toBeUndefined();
    expect(guide.wayTo(state, { zone: 'camp', npc: 'birch' })).toBeUndefined();
  });
});

describe('the arrow on the way there', () => {
  const { radius, walk } = balance.movement;
  const beside = (place: string): Position => {
    const poi = content.pois.find(({ id }) => id === place);
    const [spot] = poi ? standsAt(world, poi, reach) : [];
    if (!poi || !spot) throw new Error(`nothing beside ${place}`);
    return { zone: poi.zone, ...spot };
  };
  /** Somebody who knows only eight directions and always takes the one of the arrow. */
  const arrives = (zone: ZoneId, from: Vec2, to: Vec2): boolean => {
    const step = walk / 20;
    let pos = from;
    for (let left = 1200; left > 0; left -= 1) {
      if (Math.hypot(to.x - pos.x, to.y - pos.y) <= 1.2) return true;
      const { next } = guide.courseTo({ zone, ...pos }, to);
      const eighth = Math.round(Math.atan2(next.y - pos.y, next.x - pos.x) / (Math.PI / 4));
      const way = {
        x: Math.cos((eighth * Math.PI) / 4) * step,
        y: Math.sin((eighth * Math.PI) / 4) * step,
      };
      pos = slide(world.grids[zone], pos, way, radius);
    }
    return false;
  };

  it('leads straight to a spot with nothing in between', () => {
    const spot = { x: 30.5, y: 20.5 };
    expect(guide.courseTo({ zone: 'camp', x: 26.5, y: 17.5 }, spot)).toEqual({
      next: spot,
      tiles: 5,
    });
  });

  it('leads around everything from wherever somebody has strayed', () => {
    const ways: [ZoneId, Vec2][] = [
      ...['pile', 'healerDen', 'apprenticeDen', 'nursery'].map((id): [ZoneId, Vec2] => [
        'camp',
        beside(id),
      ]),
      ...world.portals
        .filter(({ id }) => ['camp-sand', 'sand-camp', 'pine-camp'].includes(id))
        .map((portal): [ZoneId, Vec2] => [portal.zone, exitOf(portal, world.grids[portal.zone])]),
    ];
    for (const [zone, to] of ways) {
      const grid = world.grids[zone];
      const costs = costsFrom(grid, to);
      let count = 0;
      for (let tile = 3; tile < costs.length; tile += 37) {
        const from = { x: (tile % grid.width) + 0.5, y: Math.floor(tile / grid.width) + 0.5 };
        if (costs[tile] === Infinity || !fits(grid, from, radius)) continue;
        count += 1;
        expect(arrives(zone, from, to), `${zone} ${from.x},${from.y}`).toBe(true);
      }
      expect(count, zone).toBeGreaterThan(15);
    }
  });

  it.each([
    { what: 'thorns', zone: 'oak', from: { x: 63.5, y: 11.5 } },
    { what: 'water', zone: 'river', from: { x: 51.5, y: 14.5 } },
  ] as const)('avoids $what, but leads straight out of it', ({ zone, from }) => {
    const grid = world.grids[zone];
    const to = { x: from.x, y: from.y + 9 };
    expect(isLineClear(grid, from, to, radius)).toBe(true);
    const { next, tiles } = guide.courseTo({ zone, ...from }, to);
    expect(next).not.toEqual(to);
    expect(tiles).toBeGreaterThan(9);
    const isRough = (pos: Vec2) => {
      const tile = tileAt(grid, pos);
      return grid.thorns[tile] === 1 || grid.shallow[tile] === 1;
    };
    const rough = Array.from({ length: 9 }, (_, step) => ({ x: from.x, y: from.y + step }));
    const inside = rough.find(isRough);
    if (!inside) throw new Error('nothing to avoid');
    expect(guide.courseTo({ zone, ...inside }, to).next).toEqual(to);
    for (let step = 0; step <= 20; step += 1) {
      const [x, y] = [next.x - from.x, next.y - from.y].map((way) => (way * step) / 20);
      expect(isRough({ x: from.x + (x ?? 0), y: from.y + (y ?? 0) })).toBe(false);
    }
  });

  it('points as far ahead as a cat can run straight, and counts from there', () => {
    const grid = world.grids.camp;
    const spot = { x: 27.5, y: 4.5 };
    const sees = (from: Vec2, point: Vec2) => isLineClear(grid, from, point, radius * 0.8);
    let passed = 0;
    for (const { x, y } of [
      { x: 3.5, y: 2.5 },
      { x: 7.5, y: 3.5 },
      { x: 18.5, y: 27.5 },
      { x: 40.5, y: 9.5 },
    ]) {
      // The way stays the same while the cat crosses a tile, but more of it comes into sight.
      const [before, now] = [
        { x: x - 0.35, y },
        { x: x + 0.35, y },
      ];
      guide.courseTo({ zone: 'camp', ...before }, spot);
      const points = findPath(grid, before, spot, radius)?.points ?? [];
      const { next, tiles } = guide.courseTo({ zone: 'camp', ...now }, spot);
      const at = points.findIndex((point) => point.x === next.x && point.y === next.y);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(points.slice(at + 1).filter((point) => sees(now, point))).toEqual([]);
      passed += at;
      const legs = [now, ...points.slice(at)];
      const length = legs.slice(1).reduce((sum, point, index) => {
        const last = legs[index] ?? now;
        return sum + Math.hypot(point.x - last.x, point.y - last.y);
      }, 0);
      expect(tiles).toBeCloseTo(length, 5);
    }
    expect(passed).toBeGreaterThan(0);
  });

  it('never takes one way for another', () => {
    const [from, to] = [
      { x: 13.5, y: 4.5 },
      { x: 25.5, y: 16.5 },
    ];
    const asked: [Position, Vec2][] = [
      [{ zone: 'camp', ...from }, to],
      // The same tiles in another zone, another goal and another place to start from.
      [{ zone: 'oak', ...from }, to],
      [
        { zone: 'oak', ...from },
        { x: 31.5, y: 10.5 },
      ],
      [
        { zone: 'oak', x: 4.5, y: 4.5 },
        { x: 31.5, y: 10.5 },
      ],
    ];
    const ways = asked.map(([start, goal]) => guide.courseTo(start, goal));
    expect(ways).toEqual(
      asked.map(([start, goal]) => createGuide(world, content, balance).courseTo(start, goal)),
    );
    expect(new Set(ways.map(({ tiles }) => tiles)).size).toBe(asked.length);
  });

  it('points at the spot itself if no way leads there', () => {
    const wall = { x: 0.5, y: 0.5 };
    expect(guide.courseTo({ zone: 'camp', x: 26.5, y: 17.5 }, wall).next).toEqual(wall);
  });
});

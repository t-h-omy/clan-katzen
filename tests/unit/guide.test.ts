import { describe, expect, it } from 'vitest';
import { world } from '../../src/app/rules.ts';
import { createGuide } from '../../src/app/guide.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import type { QuestDef } from '../../src/game/core/content.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { standsAt } from '../../src/game/world/validate-maps.ts';
import { finishTraining, sliceGame } from '../fixtures/game.ts';

const reach = balance.movement.interactionRange;
const guide = createGuide(world, content, reach);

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
    expect(guide.followed(at(0))).toBe('T01');
    expect(guide.aimsOf(at(0), 'T01')).toEqual([]);
  });

  it('leads to the cat that asks, wherever it is right now', () => {
    const state = at(1);
    const leader = state.npcs['leader'];
    if (!leader) throw new Error('no leader');
    leader.pos = { zone: 'camp', x: 30.2, y: 20.7 };
    expect(guide.aimsOf(state, 'T01')).toEqual([
      { objective: 'name', lead: { zone: 'camp', npc: 'leader', pos: { x: 30.2, y: 20.7 } } },
    ]);
  });

  it('leads to the places that are still open, in their order', () => {
    expect(aims(at(2))).toEqual(['pile', 'healerDen', 'apprenticeDen']);
    expect(aims(at(2, { healerDen: 1 }))).toEqual(['pile', 'apprenticeDen']);
    expect(guide.aimsOf(at(2), 'T01')[0]?.lead).toEqual({ zone: 'camp', place: 'pile' });
  });

  it('leads to the report at the end, and then nowhere', () => {
    const met = { pile: 1, healerDen: 1, apprenticeDen: 1 };
    expect(guide.aimsOf(at(2, met, 'ready'), 'T01')).toMatchObject([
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
    const both = createGuide(world, { ...content, quests: [lesson, second] }, reach);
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
    const after = (ms: number) => at(0, { walk: ms });
    expect(alike(after(0), after(150))).toBe(true);
    expect(alike(after(150), after(200))).toBe(false);
    expect(alike(after(200), after(350))).toBe(true);
    expect(alike(after(3950), after(4000))).toBe(false);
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

  it('needs none within the zone itself, and there is none through a wall', () => {
    const state = sliceGame();
    expect(guide.wayTo(state, { zone: 'camp' })).toBeUndefined();
    expect(
      guide.wayTo(state, { zone: 'camp', npc: 'birch', pos: { x: 0.5, y: 0.5 } }),
    ).toBeUndefined();
    expect(guide.wayTo(state, { zone: 'camp', npc: 'birch' })).toBeUndefined();
  });
});

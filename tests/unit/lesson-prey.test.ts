import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import type { GameState, PreyItem } from '../../src/game/core/state.ts';
import { createLessonPrey, supplyOf } from '../../src/game/systems/lesson-prey.ts';
import { caught, freeGame, sliceGame } from '../fixtures/game.ts';
import { lessonStep, pointOf } from '../fixtures/hunt.ts';

const lesson = createLessonPrey(content);
const isNeeded = (state: GameState) => lesson.prey(state)?.isNeeded;
const quest = (state: GameState, id: string) => {
  const found = state.quests[id];
  if (!found) throw new Error(`no quest ${id}`);
  return found;
};
const drop = (state: GameState, item: PreyItem, zone: 'sand' | 'camp' = 'sand') => {
  const pos = { ...pointOf(zone === 'sand' ? 'lessonMouse2' : 'gate'), zone };
  state.world.zones[zone].ground.push({ item, pos });
  return pos;
};

describe('SYSTEMS O2 the mouse of the lesson', () => {
  it('lives from the first hunt on and nowhere else', () => {
    expect(lesson.prey(sliceGame())).toBeUndefined();
    expect(lesson.prey(freeGame(3, 720))).toBeUndefined();
    const prey = lesson.prey(lessonStep('T02', 'way'));
    expect(prey).toMatchObject({ quest: 'T02', kind: 'mouse', isNeeded: true });
    // Six tiles long, and its start five tiles from where the lesson begins.
    const [first, , last] = prey?.way ?? [];
    expect((first?.x ?? 0) - (last?.x ?? 0)).toBe(6);
    expect(pointOf('lessonStart').x - (first?.x ?? 0)).toBe(5);
  });

  it('comes again until the second catch, which nobody has to make', () => {
    const state = lessonStep('T02', 'hunt');
    expect(isNeeded(state)).toBe(true);
    const { objectives } = quest(state, 'T02');
    Object.assign(objectives, { catch: 1, second: 1 });
    quest(state, 'T02').status = 'ready';
    expect(isNeeded(state)).toBe(true);
    objectives['second'] = 2;
    state.player.prey = [caught(state)];
    expect(isNeeded(state)).toBe(false);
  });

  it('comes for the nose as well, even if the hunt is already over', () => {
    const state = lessonStep('T02', 'scent');
    Object.assign(quest(state, 'T02').objectives, { catch: 1, second: 2 });
    state.player.prey = [caught(state), caught(state)];
    // Without one there would be nothing to smell.
    expect(isNeeded(state)).toBe(true);
    Object.assign(quest(state, 'T02'), { stepIndex: 2 });
    Object.assign(quest(state, 'T02').objectives, { scent: 1 });
    expect(isNeeded(state)).toBe(false);
  });

  it('comes back in the third lesson only for food that is nowhere left', () => {
    const state = lessonStep('T03', 'give', 'pile');
    expect(isNeeded(state)).toBe(true);
    state.player.prey = [caught(state)];
    expect(isNeeded(state)).toBe(false);
    // Laid down in the sand it still counts.
    const [item] = state.player.prey;
    if (!item) throw new Error('empty bag');
    state.player.prey = [];
    const pos = drop(state, item);
    expect(isNeeded(state)).toBe(false);
    expect(supplyOf(state)).toEqual({ item, pos });
    // Spoiled food feeds nobody.
    state.tick = item.spoilAtTick;
    expect(isNeeded(state)).toBe(true);
  });

  it('comes for the meals as well if the pile is empty', () => {
    for (const step of ['feed', 'eat']) {
      const state = lessonStep('T03', step, 'pile');
      expect(isNeeded(state), step).toBe(false);
      state.freshKill = [];
      expect(isNeeded(state), step).toBe(true);
    }
    // Each of them is reason enough.
    const offer = lessonStep('T03', 'feed', 'pile');
    offer.freshKill = [];
    Object.assign(quest(offer, 'T03').objectives, { eat: 1 });
    expect(isNeeded(offer)).toBe(true);
    const over = lessonStep('T03', 'talk', 'pile');
    over.freshKill = [];
    expect(isNeeded(over)).toBe(false);
  });

  it('counts misses only where the lesson takes place, from its hunt to the first catch', () => {
    // A jump just for fun before that says nothing about the hunt.
    for (const step of ['scent', 'sneak']) {
      expect(lesson.isPractice(lessonStep('T02', step)), step).toBe(false);
    }
    const state = lessonStep('T02', 'hunt');
    expect(lesson.isPractice(state)).toBe(true);
    expect(lesson.isPractice({ ...state, player: { ...state.player, pos: pointOf('pile') } })).toBe(
      false,
    );
    Object.assign(quest(state, 'T02').objectives, { catch: 1 });
    expect(lesson.isPractice(state)).toBe(false);
    expect(lesson.isPractice(lessonStep('T03', 'give'))).toBe(false);
  });
});

describe('food that can still be brought home', () => {
  it('is what the player carries, then what lies nearby, then anywhere', () => {
    const state = lessonStep('T03', 'give');
    expect(supplyOf(state)).toBeUndefined();
    const [far, near, own] = [caught(state), caught(state), caught(state)];
    const away = drop(state, far, 'camp');
    expect(supplyOf(state)).toEqual({ item: far, pos: away });
    const here = drop(state, near);
    expect(supplyOf(state)).toEqual({ item: near, pos: here });
    state.player.prey = [own];
    expect(supplyOf(state)).toEqual({ item: own });
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { talks } from '../../src/app/rules.ts';
import type { Talking } from '../../src/app/talking.ts';
import { createTalking } from '../../src/app/talking.ts';
import { content } from '../../src/game/content/index.ts';
import type { DomainFact, FactType, ModalCommand } from '../../src/game/core/commands.ts';
import type { GameState } from '../../src/game/core/state.ts';
import type { TalkPage } from '../../src/ui/game/port.ts';
import type { PayloadOf } from '../fixtures/facts.ts';
import { factOf } from '../fixtures/facts.ts';
import { caught, finishTraining, sliceGame, stock } from '../fixtures/game.ts';
import { lessonStep } from '../fixtures/hunt.ts';

const told = <K extends FactType>(type: K, payload: PayloadOf<K>) =>
  factOf(sliceGame(), type, payload);
/** Everything that the talk has asked the game to do. */
let sent: ModalCommand[];
/** What the game says to that. Undefined if it cannot now. */
let reply: readonly DomainFact[] | undefined;

beforeEach(() => {
  sent = [];
  reply = [];
});

function talkIn(state: GameState): Talking {
  return createTalking({
    dialogs: content.dialogs,
    talks,
    state: () => state,
    transact: (command) => {
      sent.push(command);
      return reply;
    },
  });
}
const page = (talking: Talking): TalkPage => {
  const view = talking.view();
  if (view?.kind !== 'page') throw new Error('nobody speaks');
  return view;
};
/** Free play, in which everybody only chats. */
function free(): GameState {
  const state = sliceGame();
  finishTraining(state);
  return state;
}
function atReport(): GameState {
  const state = sliceGame();
  const quest = state.quests['T01'];
  if (!quest) throw new Error('no lesson');
  Object.assign(quest, { stepIndex: 2, status: 'ready' });
  Object.assign(quest.objectives, { walk: 4000, name: 1, pile: 1, healerDen: 1, apprenticeDen: 1 });
  quest.choices['T01.naming'] = 'accept';
  return state;
}
const completed = told('questChanged', { instanceId: 'T01', status: 'completed' });

describe('an everyday talk', () => {
  it('counts as soon as its only page is there, and ends with the next press', () => {
    const talking = talkIn(free());
    reply = [told('bondChanged', { npc: 'reed', before: 10, after: 11 })];
    expect(talking.begin('reed')).toBe(true);
    expect(sent).toEqual([{ type: 'Talk', npc: 'reed', node: expect.any(String) as string }]);
    expect(page(talking)).toMatchObject({ page: 1, pages: 1, bond: 1, reputation: 0 });
    expect(talking.turn()).toBe(false);
    expect(talking.leave()).toBe(true);
    expect(talking.view()).toBeUndefined();
    expect(sent).toHaveLength(1);
  });

  it('does not begin with someone who is not there', () => {
    const talking = talkIn(free());
    expect(talking.begin('nobody')).toBe(false);
    expect(talking.view()).toBeUndefined();
  });

  it('waits for a save that is being written, and counts once afterwards', () => {
    const talking = talkIn(free());
    reply = undefined;
    talking.begin('reed');
    const waiting = talking.view();
    expect(page(talking).bond).toBe(0);
    talking.catchUp();
    expect(talking.view()).toBe(waiting);
    reply = [told('bondChanged', { npc: 'reed', before: 10, after: 11 })];
    talking.catchUp();
    expect(page(talking).bond).toBe(1);
    expect(sent).toHaveLength(3);
    talking.catchUp();
    expect(sent).toHaveLength(3);
  });

  it('offers the oldest fresh piece, and only one meal', () => {
    const state = free();
    const dawn = 18000;
    state.player.prey = [
      caught(state, 'squirrel', { spoilAtTick: state.tick + 3 * dawn }),
      caught(state, 'mouse', { spoilAtTick: state.tick + dawn }),
      caught(state, 'thrush', { spoilAtTick: state.tick }),
    ];
    const talking = talkIn(state);
    reply = [told('bondChanged', { npc: 'reed', before: 10, after: 11 })];
    talking.begin('reed');
    const said = page(talking).text;
    expect(page(talking).meal).toBe('possible');
    // The meal is remembered at once, and the cat speaks about it.
    state.npcs['reed']?.memories.push({
      result: 'fed',
      day: state.day,
      eventId: 'fact/1',
      intensity: 1,
    });
    reply = [
      told('bondChanged', { npc: 'reed', before: 11, after: 15 }),
      told('reputationChanged', { before: 3, after: 4, cause: 'helped' }),
    ];
    talking.share();
    expect(sent.at(-1)).toEqual({ type: 'Give', target: 'reed', item: state.player.prey[1]?.id });
    expect(page(talking)).toMatchObject({ bond: 5, reputation: 1 });
    expect(page(talking).text).not.toBe(said);

    const cat = state.schedule.needs['reed'];
    if (!cat) throw new Error('no meals for reed');
    cat.meal = { by: 'player', tick: state.tick } as never;
    talking.leave();
    talking.begin('reed');
    expect(page(talking).meal).toBe('over');
    talking.share();
    expect(sent.filter(({ type }) => type === 'Give')).toHaveLength(1);
  });

  it('offers no meal with an empty bag or only spoiled prey', () => {
    const state = free();
    const talking = talkIn(state);
    talking.begin('reed');
    expect(page(talking).meal).toBeUndefined();
    state.player.prey = [caught(state, 'mouse', { spoilAtTick: state.tick })];
    talking.begin('reed');
    expect(page(talking).meal).toBeUndefined();
    talking.share();
    expect(sent.some(({ type }) => type === 'Give')).toBe(false);
  });
});

describe('a question', () => {
  it('comes with the last page, and only an answer leads on', () => {
    const talking = talkIn(sliceGame());
    talking.begin('leader');
    expect(page(talking)).toMatchObject({ page: 1, pages: 3, options: [] });
    expect(talking.answer('accept')).toBe(true);
    expect(sent).toEqual([]);
    talking.skip();
    expect(page(talking)).toMatchObject({ page: 3, meal: undefined });
    expect(page(talking).options.map(({ id }) => id)).toEqual(['accept', 'later']);
    const asked = talking.view();
    expect(talking.turn()).toBe(true);
    talking.skip();
    expect(talking.answer('perhaps')).toBe(true);
    expect(talking.view()).toBe(asked);
    expect(sent).toEqual([]);

    expect(talking.answer('accept')).toBe(true);
    expect(sent).toEqual([{ type: 'ChooseDialog', node: 'T01.naming', choice: 'accept' }]);
    expect(page(talking)).toMatchObject({ page: 1, pages: 3, card: 'name', speaker: 'leader' });
    talking.turn();
    expect(page(talking)).toMatchObject({ card: undefined, speaker: 'birch', npc: 'leader' });
  });

  it('stays if the answer is not possible now, and ends with one that leads nowhere', () => {
    const talking = talkIn(sliceGame());
    talking.begin('leader');
    talking.skip();
    const asked = talking.view();
    reply = undefined;
    expect(talking.answer('later')).toBe(true);
    expect(talking.view()).toBe(asked);
    reply = [];
    expect(talking.answer('later')).toBe(false);
  });

  it('keeps an answer in sight that is locked, and says why', () => {
    const state = lessonStep('T03', 'feed', 'pile');
    const talking = talkIn(state);
    const locks = () => page(talking).options.map(({ id, lock }) => [id, lock]);
    stock(state, 3);
    talking.begin('kit1');
    expect(locks()).toEqual([
      ['offer', undefined],
      ['later', undefined],
    ]);
    talking.leave();
    stock(state, 0);
    talking.begin('kit1');
    expect(locks()).toEqual([
      ['offer', 'dialog.pileEmpty'],
      ['later', undefined],
    ]);
  });

  it('goes on with what fits the moment of the answer', () => {
    // The cat eats what it is offered, so afterwards it would say that it is full.
    for (const [hasEaten, words] of [
      [false, 'talk.T03.kit1.eats'],
      [true, 'talk.T03.kit1.full'],
    ] as const) {
      const state = lessonStep('T03', 'feed', 'pile');
      const need = state.schedule.needs['kit1'];
      if (!need) throw new Error('no need');
      const meal = { tick: state.tick, itemId: 'prey/99' };
      if (hasEaten) need.meal = meal;
      const talking = createTalking({
        dialogs: content.dialogs,
        talks,
        state: () => state,
        transact: () => {
          need.meal = meal;
          return [];
        },
      });
      talking.begin('kit1');
      expect(talking.answer('offer')).toBe(true);
      expect(page(talking).text).toBe(words);
    }
  });

  it('is not answered by leaving', () => {
    const talking = talkIn(sliceGame());
    talking.begin('leader');
    talking.skip();
    expect(talking.leave()).toBe(true);
    expect(talking.view()).toBeUndefined();
    expect(sent).toEqual([]);
  });
});

describe('a report', () => {
  it('counts with its last page and then shows what it has ended', () => {
    const talking = talkIn(atReport());
    reply = [completed, told('bondChanged', { npc: 'birch', before: 20, after: 21 })];
    talking.begin('birch');
    expect(page(talking)).toMatchObject({ page: 1, pages: 2 });
    expect(sent).toEqual([]);
    talking.turn();
    expect(sent).toEqual([{ type: 'Report', instance: 'T01' }]);
    // A story speaks for itself.
    expect(page(talking)).toMatchObject({ page: 2, bond: 0 });
    expect(talking.turn()).toBe(true);
    expect(talking.view()).toMatchObject({ kind: 'end', quest: 'T01', speaker: 'birch' });
    expect(talking.turn()).toBe(false);
    expect(talking.leave()).toBe(true);
    expect(sent).toHaveLength(1);
  });

  it('has not happened if it is broken off before', () => {
    const talking = talkIn(atReport());
    talking.begin('birch');
    expect(talking.leave()).toBe(true);
    expect(sent).toEqual([]);
  });

  it('shows its result also to someone who leaves from the last page', () => {
    const talking = talkIn(atReport());
    reply = [completed];
    talking.begin('birch');
    talking.skip();
    // It counts with the last page, however quickly somebody gets there.
    expect(sent).toEqual([{ type: 'Report', instance: 'T01' }]);
    expect(talking.leave()).toBe(false);
    expect(talking.view()?.kind).toBe('end');
    expect(talking.leave()).toBe(true);
  });

  it('that has to wait is not lost on the way out', () => {
    const talking = talkIn(atReport());
    reply = undefined;
    talking.begin('birch');
    talking.skip();
    const last = talking.view();
    // Neither a press nor Escape leads past it.
    expect(talking.turn()).toBe(true);
    expect(talking.leave()).toBe(false);
    expect(talking.view()).toBe(last);
    reply = [completed];
    talking.catchUp();
    expect(page(talking).page).toBe(2);
    expect(talking.turn()).toBe(true);
    expect(talking.view()?.kind).toBe('end');
  });
});

import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { portionsOf } from '../../src/game/core/ledger.ts';
import type { GameState, NpcState } from '../../src/game/core/state.ts';
import { createFood } from '../../src/game/systems/food.ts';
import { createQuests } from '../../src/game/systems/quests.ts';
import { createTalks } from '../../src/game/systems/talk.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { caught, freeGame, sliceGame, stock } from '../fixtures/game.ts';
import { lessonStep } from '../fixtures/hunt.ts';

const quests = createQuests(content, balance);
const food = createFood(balance, content, createWorld(content));
const talks = createTalks(content, balance, quests.lineOf, food);
const [critical = 0, , good = 0] = balance.food.bands;
const cat = ({ npcs }: GameState, id: string): NpcState => {
  const found = npcs[id];
  if (!found) throw new Error(`no cat ${id}`);
  return found;
};
const says = (state: GameState, id: string) => talks.offer(state, id)?.node.id;
const everyone = content.npcs.map(({ id }) => id);

/** A quiet day in which nothing special is going on. */
function quietDay(day = 5, minute = 12 * 60): GameState {
  const state = freeGame(day, minute);
  stock(state, good - 1);
  state.herbStock = 6;
  state.weather = 'cloudy';
  return state;
}
const standBeside = (state: GameState, id: string): void => {
  const { pos } = cat(state, id);
  state.player.pos = { ...pos, x: pos.x + 1 };
};

describe('what a cat says', () => {
  it('an everyday line on a quiet day, and another one on the next', () => {
    for (const id of everyone) {
      const lines = [5, 6].map((day) => says(quietDay(day), id));
      expect(lines.map((line) => line?.startsWith(`${id}.day`))).toEqual([true, true]);
      expect(new Set(lines).size).toBe(2);
    }
  });

  it('the same until something happens, then the next one', () => {
    const state = quietDay();
    const first = says(state, 'reed');
    expect(says(state, 'reed')).toBe(first);
    cat(state, 'reed').talksToday = 1;
    expect(says(state, 'reed')).not.toBe(first);
    cat(state, 'reed').talksToday = 2;
    expect(says(state, 'reed')).toBe(first);
  });

  it('something for everybody at every time of the first five days', () => {
    for (let day = 1; day <= 5; day += 1) {
      for (const minute of [6 * 60, 12 * 60, 18 * 60, 23 * 60]) {
        for (const id of everyone) expect(says(freeGame(day, minute), id)).toBeDefined();
      }
    }
  });

  it.each<[string, string, (state: GameState) => void]>([
    [
      'leader',
      'hardTimes',
      (state) => {
        stock(state, critical - 1);
      },
    ],
    [
      'deputy',
      'borders',
      ({ markers }) => {
        const [marker] = Object.values(markers);
        if (marker) marker.freshness = balance.borders.weak - 1;
      },
    ],
    ['healer', 'hurt', ({ player }) => (player.injury = 'bruised')],
    ['healer', 'hurt', ({ player }) => (player.hp = 59)],
    ['healer', 'herbs', (state) => (state.herbStock = 3)],
    ['birch', 'hungry', ({ player }) => (player.hunger = 29)],
    ['amber', 'share', (state) => void state.player.prey.push(caught(state))],
  ])('%s notices what matters now: %s', (id, line, change) => {
    const state = quietDay();
    change(state);
    expect(says(state, id)).toBe(`${id}.${line}`);
    // Whatever is urgent stays urgent, however often one asks.
    cat(state, id).talksToday = 3;
    expect(says(state, id)).toBe(`${id}.${line}`);
  });

  it('looks after the player before anything the clan is short of', () => {
    for (let day = 3; day <= 8; day += 1) {
      const state = quietDay(day);
      state.herbStock = 0;
      state.player.injury = 'bruised';
      state.player.prey.push(caught(state));
      expect(says(state, 'healer'), `day ${day}`).toBe('healer.hurt');
      state.player.injury = 'none';
      expect(says(state, 'healer'), `day ${day}`).not.toBe('healer.hurt');
    }
  });

  it.each<[string, string, (state: GameState) => void]>([
    [
      'leader',
      'hardTimes',
      (state) => {
        stock(state, critical);
      },
    ],
    ['healer', 'hurt', ({ player }) => (player.hp = 60)],
    ['healer', 'herbs', (state) => (state.herbStock = 4)],
    ['birch', 'hungry', ({ player }) => (player.hunger = 30)],
    [
      'amber',
      'share',
      (state) => {
        state.player.prey.push(caught(state));
        state.schedule.needs['amber'] = { meal: { tick: state.tick, itemId: 'prey/1' } };
      },
    ],
    // Nobody asks for what can no longer be given.
    [
      'amber',
      'share',
      (state) => void state.player.prey.push(caught(state, 'mouse', { spoilAtTick: state.tick })),
    ],
  ])('%s stays calm right before that: %s', (id, line, change) => {
    const state = quietDay();
    change(state);
    expect(says(state, id)).not.toBe(`${id}.${line}`);
  });

  it('remembers a meal for three days, before the everyday lines', () => {
    const state = quietDay(8);
    const remember = (day: number) => {
      cat(state, 'reed').memories = [{ day, eventId: 'fact/1', result: 'fed', intensity: 4 }];
      return says(state, 'reed');
    };
    expect([remember(5), remember(8)]).toEqual(['reed.thanks', 'reed.thanks']);
    expect(remember(4)).not.toBe('reed.thanks');
    expect(talks.thanks(state, 'reed')).toBeUndefined();
    remember(8);
    expect(talks.thanks(state, 'reed')?.id).toBe('reed.thanks');
    // Asked again, it goes on to something else.
    cat(state, 'reed').talksToday = 1;
    expect(says(state, 'reed')).not.toBe('reed.thanks');
  });

  it('speaks of what it remembers, then of the hour, then of anything', () => {
    const state = quietDay(8, 18 * 60);
    cat(state, 'thorn').memories = [{ day: 8, eventId: 'fact/1', result: 'fed', intensity: 4 }];
    const heard = [0, 1, 2].map((talksToday) => {
      cat(state, 'thorn').talksToday = talksToday;
      return says(state, 'thorn');
    });
    expect(heard).toEqual([
      'thorn.thanks',
      'thorn.evening',
      expect.stringMatching(/^thorn\.day/) as string,
    ]);
  });

  it('thanks for the meal, whatever else the cat remembers', () => {
    const thanks = content.dialogs.find(({ id }) => id === 'reed.thanks');
    if (!thanks) throw new Error('no thanks');
    const rescue = { ...thanks, id: 'reed.rescue', when: { remembers: 'rescued' } };
    const dialogs = [rescue, ...content.dialogs];
    const richer = createTalks({ dialogs }, balance, () => undefined, food);
    const state = quietDay(6);
    cat(state, 'reed').memories = ['rescued', 'fed'].map((result) => ({
      day: 6,
      eventId: 'fact/1',
      result,
      intensity: 4,
    }));
    for (const day of [6, 7, 8]) {
      expect(richer.thanks({ ...state, day }, 'reed')?.id).toBe('reed.thanks');
    }
  });

  it('speaks of the hour, the weather and the season of the training only when it fits', () => {
    const heard = (state: GameState, id: string) => {
      const lines = new Set<string | undefined>();
      for (let talksToday = 0; talksToday < 8; talksToday += 1) {
        cat(state, id).talksToday = talksToday;
        lines.add(says(state, id));
      }
      return lines;
    };
    expect(heard(quietDay(5, 17 * 60 - 1), 'thorn')).not.toContain('thorn.evening');
    expect(heard(quietDay(5, 17 * 60), 'thorn')).toContain('thorn.evening');
    expect(heard(quietDay(5, 22 * 60), 'thorn')).not.toContain('thorn.evening');

    const sunny = quietDay();
    expect(heard(sunny, 'kit2')).not.toContain('kit2.sun');
    sunny.weather = 'clear';
    expect(heard(sunny, 'kit2')).toContain('kit2.sun');

    const plenty = quietDay();
    expect(portionsOf(plenty.freshKill)).toBe(good - 1);
    expect(heard(plenty, 'amber')).not.toContain('amber.plenty');
    stock(plenty, good);
    expect(heard(plenty, 'amber')).toContain('amber.plenty');

    const hunter = quietDay(4);
    expect(heard(hunter, 'birch')).not.toContain('birch.learned');
    hunter.chronicle.achievements.push({ id: 'A01', day: 2 });
    expect(heard(hunter, 'birch')).toContain('birch.learned');
    expect(heard({ ...hunter, day: 3 }, 'birch')).not.toContain('birch.learned');

    expect(heard(freeGame(1, 12 * 60), 'reed')).toContain('reed.welcome');
    expect(heard(freeGame(2, 12 * 60), 'reed')).not.toContain('reed.welcome');
  });

  it('waits for the ceremony as long as nobody has decided', () => {
    const state = sliceGame();
    for (const id of everyone.filter((id) => id !== 'leader')) {
      expect(says(state, id)).toBe(`${id}.gathering`);
      // Nothing else is on their minds, however often they are asked.
      cat(state, id).talksToday = 1;
      expect(says(state, id)).toBe(`${id}.gathering`);
    }
    expect(talks.offer(state, 'leader')).toMatchObject({ quest: 'T01', isDue: true });
    const [lesson] = Object.values(state.quests);
    if (lesson) lesson.choices['T01.naming'] = 'accept';
    for (const id of everyone) expect(says(state, id)).not.toBe(`${id}.gathering`);
  });

  it('marks only a decision and the report as important', () => {
    const state = sliceGame();
    const lesson = state.quests['T01'];
    if (!lesson) throw new Error('no lesson');
    expect(talks.offer(state, 'birch')?.isDue).toBe(false);
    Object.assign(lesson, { stepIndex: 2, choices: { 'T01.naming': 'accept' } });
    expect(talks.offer(state, 'birch')).toMatchObject({ node: { id: 'T01.guide' }, isDue: false });
    lesson.status = 'ready';
    expect(talks.offer(state, 'birch')).toMatchObject({ node: { id: 'T01.report' }, isDue: true });
    expect(talks.offer(state, 'leader')).toMatchObject({
      node: { id: 'T01.sendOff' },
      isDue: false,
    });
    expect(talks.offer(state, 'nobody')).toBeUndefined();
  });
});

describe('QUEST-02 offering a meal in a talk', () => {
  const hungry = (portions = 5) => {
    const state = lessonStep('T03', 'feed', 'pile');
    stock(state, portions);
    standBeside(state, 'elder1');
    return state;
  };
  const answer = (state: GameState, id: string) => {
    const option = talks.offer(state, 'elder1')?.node.options?.find((one) => one.id === id);
    if (!option) throw new Error(`no answer ${id}`);
    return option;
  };
  const choose = (choice: string) =>
    ({ type: 'ChooseDialog', node: 'T03.elder1', choice }) as const;

  it('feeds the cat with the answer, and the cat says so', () => {
    const state = hungry();
    expect(talks.offer(state, 'elder1')).toMatchObject({ quest: 'T03', isDue: true });
    const offer = answer(state, 'offer');
    expect(talks.refusal(state, 'elder1', offer)).toBeUndefined();
    // Read before the answer, because afterwards everybody has eaten.
    expect(talks.following(state, 'elder1', offer)).toBe(offer.next);
    const change = talks.modal(state, choose('offer'));
    expect(change?.facts?.map(({ type }) => type)).toEqual([
      'npcTalked',
      'choiceMade',
      'mealOffered',
      'fed',
      'stockChanged',
    ]);
    expect(portionsOf(change?.patch?.freshKill ?? [])).toBe(4);
  });

  it('has other words for a cat that has already eaten', () => {
    const state = hungry();
    state.schedule.needs['elder1'] = { meal: { tick: state.tick, itemId: 'prey/1' } };
    state.schedule.daily.direct.clan = 1;
    cat(state, 'elder1').fedToday = true;
    const offer = answer(state, 'offer');
    expect(offer.whenFed).not.toBe(offer.next);
    expect(talks.following(state, 'elder1', offer)).toBe(offer.whenFed);
    expect(talks.modal(state, choose('offer'))?.patch).toBeUndefined();
  });

  it('is closed while the pile is empty, and nobody has to offer anything', () => {
    const state = hungry(0);
    expect(talks.refusal(state, 'elder1', answer(state, 'offer'))).toBe('empty');
    expect(talks.modal(state, choose('offer'))).toBeUndefined();
    const later = answer(state, 'later');
    expect(talks.refusal(state, 'elder1', later)).toBeUndefined();
    expect(talks.modal(state, choose('later'))?.facts?.map(({ type }) => type)).toEqual([
      'npcTalked',
      'choiceMade',
    ]);
  });

  it('knows answers that are closed for now', () => {
    const question = content.dialogs.find(({ id }) => id === 'T04.meeting');
    const closed = question?.options?.map((option) => talks.refusal(sliceGame(), 'birch', option));
    expect(closed?.filter((reason) => reason === 'closed')).toHaveLength(1);
  });
});

describe('ending a talk', () => {
  it('reports it once, for the cat in reach and the line it has said', () => {
    const state = quietDay();
    standBeside(state, 'reed');
    const node = says(state, 'reed') ?? '';
    const talk = { type: 'Talk', npc: 'reed', node } as const;
    expect(talks.modal(state, talk)).toEqual({
      facts: [{ type: 'npcTalked', actor: 'player', payload: { npcId: 'reed', nodeId: node } }],
    });
    for (const wrong of [
      { ...talk, npc: 'nobody' },
      { ...talk, npc: 'queen' },
      { ...talk, node: 'reed.thanks' },
      { ...talk, node: 'nothing' },
    ]) {
      expect(talks.modal(state, wrong)).toBeUndefined();
    }
    state.player.pos.x += 3;
    expect(talks.modal(state, talk)).toBeUndefined();
  });

  it('does not answer a question of somebody else', () => {
    const state = quietDay();
    standBeside(state, 'leader');
    const choice = { type: 'ChooseDialog', node: 'T01.naming', choice: 'accept' } as const;
    // The lesson is long over.
    expect(talks.modal(state, choice)).toBeUndefined();
    expect(talks.modal(state, { ...choice, node: 'reed.day1' })).toBeUndefined();
    expect(talks.modal(state, { type: 'Save' })).toBeUndefined();
  });
});

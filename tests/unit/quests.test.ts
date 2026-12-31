import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import type { DomainFact, FactDraft, FactType } from '../../src/game/core/commands.ts';
import type { Effect, Objective, QuestDef, Step } from '../../src/game/core/content.ts';
import { openObjectives } from '../../src/game/core/quests.ts';
import type { GameState, NpcState, Vec2 } from '../../src/game/core/state.ts';
import { onlyNew } from '../../src/game/systems/compose.ts';
import { createQuests, joinLessons, openQuests } from '../../src/game/systems/quests.ts';
import { createSession } from '../../src/game/systems/session.ts';
import type { PayloadOf } from '../fixtures/facts.ts';
import { factOf } from '../fixtures/facts.ts';
import { sliceGame } from '../fixtures/game.ts';

const goal = (id: string, proof: Objective['proof'], more: Partial<Objective> = {}): Objective => ({
  id,
  labelKey: 'app.title',
  proof,
  target: 1,
  count: 'once',
  since: 'stepStart',
  ...more,
});
const step = (id: string, objectives: Objective[], more: Partial<Step> = {}): Step => ({
  id,
  hintKey: 'app.title',
  mode: 'all',
  objectives,
  lines: {},
  success: [],
  ...more,
});
const quest = (id: string, steps: Step[], more: Partial<QuestDef> = {}): QuestDef => ({
  id,
  titleKey: 'app.title',
  giver: 'leader',
  requires: [],
  binds: { mentor: 'birch' },
  steps,
  report: { npc: 'birch', node: `${id}.end`, hintKey: '', labelKey: '', lines: {} },
  rewards: [],
  ...more,
});
const talkTo = (npc: string) => ({ kind: 'talk', npc }) as const;
const visit = (socket: string) => ({ kind: 'visit', zone: 'camp', socket }) as const;
const answer = (option: string) => ({ kind: 'choice', node: 'ask', option }) as const;

/** A game in which only these quests exist. The player stands far from everybody. */
function gameWith(...defs: QuestDef[]) {
  const quests = createQuests({ ...content, quests: defs }, balance);
  const fresh = sliceGame();
  fresh.quests = {};
  for (const cat of Object.values(fresh.npcs)) delete cat.binding;
  let state: GameState = { ...fresh, ...openQuests(fresh, defs)?.patch };
  const log: FactDraft[] = [];
  const numbers = structuredClone(state.world);

  /** Hands one fact to the rules, exactly as the coordinator does. */
  const deliver = (fact: DomainFact, rule = quests.rule) => {
    const before = structuredClone(state);
    const change = rule(state, fact);
    expect(state).toEqual(before);
    state = { ...state, ...change?.patch };
    log.push(...(change?.facts ?? []));
    return change;
  };
  const fact = <K extends FactType>(type: K, payload: PayloadOf<K>, actor?: string) =>
    factOf({ world: numbers, tick: state.tick }, type, payload, actor);
  return {
    quests,
    log,
    deliver,
    fact,
    happen: <K extends FactType>(type: K, payload: PayloadOf<K>, actor?: string) =>
      deliver(fact(type, payload, actor)),
    move: () => deliver(fact('moved', { distance: 0.2 })),
    talk: (npcId: string, actor?: string) =>
      deliver(fact('npcTalked', { npcId, nodeId: 'x' }, actor)),
    standAt: ({ x, y }: Vec2) => {
      state = { ...state, player: { ...state.player, pos: { zone: 'camp', x, y } } };
    },
    report: (id: string) => {
      const change = quests.modal(state, { type: 'Report', instance: id });
      state = { ...state, ...change?.patch };
      log.push(...(change?.facts ?? []));
      return change;
    },
    send: (command: Parameters<typeof quests.modal>[1]) => {
      const change = quests.modal(state, command);
      state = { ...state, ...change?.patch };
      return change;
    },
    now: () => state,
    set: (change: (draft: GameState) => void) => {
      state = structuredClone(state);
      change(state);
    },
    of: (id: string) => {
      const found = state.quests[id];
      if (!found) throw new Error(`no quest ${id}`);
      return found;
    },
  };
}
const placeOf = (id: string): Vec2 => {
  const place = content.pois.find((poi) => poi.id === id);
  if (!place) throw new Error(`no place ${id}`);
  return { x: place.x, y: place.y };
};
const beside = ({ npcs }: GameState, id: string): Vec2 => {
  const { pos } = npcs[id] as NpcState;
  return { x: pos.x + 1, y: pos.y };
};

describe('QUEST-01 objectives', () => {
  it('counts a fact once, also when it is delivered again', () => {
    const game = gameWith(quest('Q', [step('a', [goal('talk', talkTo('reed'), { target: 1 })])]));
    const said = game.fact('npcTalked', { npcId: 'reed', nodeId: 'x' });
    game.deliver(said);
    expect(game.of('Q')).toMatchObject({ status: 'ready', processedEventIds: [said.eventId] });
    const after = game.now();
    expect(game.deliver(said)).toBeUndefined();
    expect(game.now()).toEqual(after);
    expect(game.log.map(({ type }) => type)).toEqual(['objectiveMet', 'questChanged']);
  });

  it('counts time by the step, ignores a repeated one and ends at its target', () => {
    const walk = goal('walk', { kind: 'move', activeMs: 120 }, { target: 120, count: 'duration' });
    const game = gameWith(quest('Q', [step('a', [walk])]));
    const first = game.fact('moved', { distance: 0.2 });
    game.deliver(first);
    game.deliver(first);
    expect(game.of('Q').objectives).toEqual({ walk: 50 });
    game.move();
    expect(game.log).toEqual([]);
    game.move();
    expect(game.of('Q')).toMatchObject({ status: 'ready', objectives: { walk: 120 } });
    expect(game.move()).toBeUndefined();
  });

  it('ignores a fact that a save already contains', () => {
    const def = quest('Q', [step('a', [goal('talk', talkTo('reed'))])]);
    const rule = onlyNew(createQuests({ ...content, quests: [def] }, balance).rule);
    const game = gameWith(def);
    const said = game.fact('npcTalked', { npcId: 'reed', nodeId: 'x' });
    const sequence = Number(said.eventId.split('/')[1]);
    game.set(({ world }) => (world.processedThrough = sequence));
    expect(game.deliver(said, rule)).toBeUndefined();
    game.set(({ world }) => (world.processedThrough = sequence - 1));
    expect(game.deliver(said, rule)).toBeDefined();
    expect(game.of('Q').status).toBe('ready');
  });

  it('forgets facts that every later save covers', () => {
    const walk = goal('walk', { kind: 'move', activeMs: 500 }, { target: 500, count: 'duration' });
    const game = gameWith(quest('Q', [step('a', [walk])]));
    game.move();
    game.move();
    expect(game.of('Q').processedEventIds).toHaveLength(2);
    game.set(({ world, quests }) => {
      world.processedThrough = Number(quests['Q']?.processedEventIds[1]?.split('/')[1]);
    });
    const next = game.fact('moved', { distance: 0.2 });
    game.deliver(next);
    expect(game.of('Q')).toMatchObject({
      processedEventIds: [next.eventId],
      objectives: { walk: 150 },
    });
  });

  it('counts only what the player does', () => {
    const game = gameWith(
      quest('Q', [
        step('a', [
          goal('talk', talkTo('reed')),
          goal('walk', { kind: 'move', activeMs: 50 }, { target: 50, count: 'duration' }),
          goal('yes', answer('yes')),
        ]),
      ]),
    );
    for (const actor of ['reed', 'world', 'companion']) {
      expect(game.talk('reed', actor)).toBeUndefined();
      expect(game.happen('moved', { distance: 1 }, actor)).toBeUndefined();
      const choice = { nodeId: 'ask', choiceId: 'yes', instanceId: 'Q' };
      expect(game.happen('choiceMade', choice, actor)).toBeUndefined();
    }
    expect(game.talk('fern')).toBeUndefined();
    expect(game.of('Q').objectives).toEqual({ talk: 0, walk: 0, yes: 0 });
  });

  it('takes an answer only for its own question, option and quest', () => {
    const game = gameWith(quest('Q', [step('a', [goal('yes', answer('yes'))])]));
    const right = { nodeId: 'ask', choiceId: 'yes', instanceId: 'Q' };
    for (const wrong of [
      { ...right, nodeId: 'other' },
      { ...right, choiceId: 'no' },
      { ...right, instanceId: 'P' },
    ]) {
      expect(game.happen('choiceMade', wrong)).toBeUndefined();
    }
    expect(game.of('Q').choices).toEqual({});
    game.happen('choiceMade', right);
    expect(game.of('Q')).toMatchObject({ status: 'ready', choices: { ask: 'yes' } });
  });

  it('keeps the order of an ordered step, even for one fact', () => {
    const goals = [goal('one', talkTo('reed')), goal('two', talkTo('reed'))];
    const game = gameWith(quest('Q', [step('a', goals, { mode: 'ordered' })]));
    game.talk('reed');
    expect(game.of('Q').objectives).toEqual({ one: 1, two: 0 });
    game.talk('reed');
    expect(game.of('Q').status).toBe('ready');
  });

  it('is content with one of several ways', () => {
    const goals = [goal('one', talkTo('reed')), goal('two', talkTo('fern'))];
    const game = gameWith(quest('Q', [step('a', goals, { mode: 'any' })]));
    game.talk('fern');
    expect(game.of('Q')).toMatchObject({ status: 'ready', objectives: { one: 0, two: 1 } });
  });

  it('counts early only where the quest says so', () => {
    const game = gameWith(
      quest('Q', [
        step('a', [goal('first', talkTo('leader'))], { next: 'b' }),
        step('b', [
          goal('early', talkTo('reed'), { since: 'questStart' }),
          goal('late', talkTo('reed')),
        ]),
      ]),
    );
    game.talk('reed');
    expect(game.of('Q')).toMatchObject({
      stepIndex: 0,
      objectives: { first: 0, early: 1, late: 0 },
    });
    game.talk('leader');
    expect(game.of('Q')).toMatchObject({ stepIndex: 1, status: 'active' });
    game.talk('reed');
    expect(game.of('Q')).toMatchObject({ stepIndex: 1, status: 'ready' });
  });

  it('passes through steps that are already done', () => {
    const early = goal('early', talkTo('reed'), { since: 'questStart' });
    const game = gameWith(
      quest('Q', [
        step('a', [goal('first', talkTo('leader'))], { next: 'b' }),
        step('b', [early], { next: 'c' }),
        step('c', [goal('last', talkTo('fern'))]),
      ]),
    );
    game.talk('reed');
    game.talk('leader');
    expect(game.of('Q')).toMatchObject({ stepIndex: 2, status: 'active' });
  });

  it('goes where its steps point, not down their list', () => {
    const steps = [
      step('a', [goal('one', talkTo('reed'))], { next: 'c' }),
      step('b', [goal('two', talkTo('fern'))]),
      step('c', [goal('three', talkTo('ash'))], { next: 'b' }),
    ];
    const game = gameWith(quest('Q', steps));
    game.talk('reed');
    expect(game.of('Q').stepIndex).toBe(2);
    game.talk('fern');
    expect(game.of('Q')).toMatchObject({ stepIndex: 2, objectives: { two: 0 } });
    game.talk('ash');
    expect(game.of('Q')).toMatchObject({ stepIndex: 1, status: 'active' });
    game.talk('fern');
    expect(game.of('Q').status).toBe('ready');
  });

  it('sees a visit only within reach of the place', () => {
    const game = gameWith(quest('Q', [step('a', [goal('pile', visit('pile'))])]));
    const { x, y } = placeOf('pile');
    const reach = balance.movement.interactionRange;
    game.standAt({ x: x + reach + 0.05, y });
    expect(game.move()).toBeUndefined();
    game.standAt({ x: x + reach - 0.05, y });
    // Something else happens there. Only arriving counts.
    expect(game.talk('reed')).toBeUndefined();
    game.move();
    expect(game.of('Q').status).toBe('ready');
  });

  it('sees a visit to a whole zone only there', () => {
    const game = gameWith(quest('Q', [step('a', [goal('oak', { kind: 'visit', zone: 'oak' })])]));
    expect(game.move()).toBeUndefined();
    game.set(({ player }) => (player.pos = { ...player.pos, zone: 'oak' }));
    game.happen('zoneEntered', { zone: 'oak', portalId: 'x' });
    expect(game.of('Q').status).toBe('ready');
  });

  it('accepts whoever already stands at the place when the step begins', () => {
    const game = gameWith(
      quest('Q', [
        step('a', [goal('first', talkTo('leader'))], { next: 'b' }),
        step('b', [goal('pile', visit('pile')), goal('den', visit('healerDen'))]),
      ]),
    );
    game.standAt(placeOf('pile'));
    game.move();
    expect(game.of('Q').objectives).toEqual({ first: 0, pile: 0, den: 0 });
    game.talk('leader');
    expect(game.of('Q')).toMatchObject({
      stepIndex: 1,
      status: 'active',
      objectives: { first: 1, pile: 1, den: 0 },
    });
  });

  it('keeps to the order also for whoever already stands at a later place', () => {
    const game = gameWith(
      quest('Q', [
        step('a', [goal('first', talkTo('leader'))], { next: 'b' }),
        step('b', [goal('pile', visit('pile')), goal('den', visit('healerDen'))], {
          mode: 'ordered',
        }),
      ]),
    );
    game.standAt(placeOf('healerDen'));
    game.talk('leader');
    expect(game.of('Q')).toMatchObject({ stepIndex: 1, objectives: { pile: 0, den: 0 } });
    game.standAt(placeOf('pile'));
    game.move();
    expect(game.of('Q')).toMatchObject({ status: 'active', objectives: { pile: 1, den: 0 } });
    game.standAt(placeOf('healerDen'));
    game.move();
    expect(game.of('Q').status).toBe('ready');
  });

  it('names only what can be done now', () => {
    const goals = [goal('one', talkTo('reed')), goal('two', talkTo('fern'))];
    const begin = (mode: Step['mode']) => {
      const def = quest('Q', [step('a', goals, { mode })]);
      const { talk, of } = gameWith(def);
      return { talk, open: () => openObjectives(of('Q'), def).map(({ id }) => id) };
    };
    const ordered = begin('ordered');
    expect(ordered.open()).toEqual(['one']);
    ordered.talk('reed');
    expect(ordered.open()).toEqual(['two']);
    const all = begin('all');
    all.talk('fern');
    expect(all.open()).toEqual(['one']);
    // Once one way is done, the other one leads nowhere.
    const any = begin('any');
    expect(any.open()).toEqual(['one', 'two']);
    any.talk('fern');
    expect(any.open()).toEqual([]);
  });

  it('moves several quests on with one fact', () => {
    const steps = () => [step('a', [goal('talk', talkTo('reed'))])];
    const game = gameWith(quest('P', steps(), { binds: {} }), quest('Q', steps()));
    game.talk('reed');
    expect([game.of('P').status, game.of('Q').status]).toEqual(['ready', 'ready']);
  });

  it.each<[string, Partial<Objective> | Effect]>([
    ['scent', { proof: { kind: 'scent' } }],
    ['counting distinctTarget', { count: 'distinctTarget' }],
    ['unlock', { kind: 'unlock', quest: 'Q' }],
  ])('refuses to start with a quest that nobody can finish: %s', (problem, change) => {
    const effects = 'kind' in change ? [change] : [];
    const goals = [goal('a', talkTo('reed'), 'kind' in change ? {} : change)];
    const def = quest('Q', [step('a', goals)], { rewards: effects });
    expect(() => createQuests({ ...content, quests: [def] }, balance)).toThrow(problem);
  });
});

describe('QUEST-01 reports and rewards', () => {
  const rewards: Effect[] = [
    { kind: 'checkpoint' },
    { kind: 'xp', skill: 'hunt', amount: 20 },
    { kind: 'reputation', amount: 5 },
    { kind: 'bond', npc: 'birch', amount: 5 },
  ];
  const ready = (more: Partial<QuestDef> = {}, ...others: QuestDef[]) => {
    const steps = [step('a', [goal('talk', talkTo('reed'))])];
    const game = gameWith(quest('Q', steps, { rewards, ...more }), ...others);
    game.talk('reed');
    game.standAt(beside(game.now(), 'birch'));
    game.log.length = 0;
    return game;
  };

  it('ends once, with each reward once', () => {
    const game = ready();
    const { reputation, skills } = game.now().player;
    const bond = game.now().npcs['birch']?.relationship ?? 0;
    expect(game.report('Q')).toBeDefined();
    const after = game.now();
    expect(after.quests['Q']?.status).toBe('completed');
    expect(after.player.reputation).toBe(reputation + 5);
    expect(after.player.skills.hunt).toEqual({ xp: skills.hunt.xp + 20, earnedToday: 20 });
    expect(after.npcs['birch']).toMatchObject({ relationship: bond + 5, bondToday: 0 });
    expect(game.log.map(({ type }) => type)).toEqual([
      'npcTalked',
      'questChanged',
      'checkpointRequested',
      'xpGained',
      'reputationChanged',
      'bondChanged',
    ]);
    for (let again = 0; again < 3; again += 1) expect(game.report('Q')).toBeUndefined();
    expect(game.now()).toEqual(after);
  });

  it('needs the end of the last step and the right cat in reach', () => {
    const early = gameWith(quest('Q', [step('a', [goal('talk', talkTo('reed'))])], { rewards }));
    early.standAt(beside(early.now(), 'birch'));
    expect(early.report('Q')).toBeUndefined();

    const game = ready();
    game.standAt(beside(game.now(), 'queen'));
    expect(game.report('Q')).toBeUndefined();
    game.standAt({ x: beside(game.now(), 'birch').x + 0.3, y: beside(game.now(), 'birch').y });
    expect(game.report('Q')).toBeUndefined();
    game.standAt(beside(game.now(), 'birch'));
    expect(game.report('P')).toBeUndefined();
    expect(game.report('Q')).toBeDefined();
  });

  it('gives the effects of a step when it ends, before the report', () => {
    const steps = [
      step('a', [goal('talk', talkTo('reed'))], {
        success: [{ kind: 'xp', skill: 'woods', amount: 6 }],
        next: 'b',
      }),
      step('b', [goal('next', talkTo('fern'))]),
    ];
    const game = gameWith(quest('Q', steps));
    game.talk('reed');
    game.talk('reed');
    expect(game.now().player.skills.woods).toEqual({ xp: 6, earnedToday: 6 });
    game.talk('fern');
    expect(game.now().player.skills.woods).toEqual({ xp: 6, earnedToday: 6 });
  });

  it('lets its cats go and begins what comes next', () => {
    const next = quest('R', [step('a', [goal('talk', talkTo('fern'))])], {
      requires: ['Q'],
      binds: { mentor: 'birch', guide: 'fern' },
    });
    const game = ready({}, next);
    expect(Object.keys(game.now().quests)).toEqual(['Q']);
    expect(game.now().npcs['birch']?.binding).toEqual({ kind: 'quest', id: 'Q' });
    game.report('Q');
    // The save that a reward asks for already knows what comes next.
    expect(game.log.slice(0, 4).map(({ type, payload }) => [type, payload])).toMatchObject([
      ['npcTalked', {}],
      ['questChanged', { instanceId: 'Q', status: 'completed' }],
      ['questChanged', { instanceId: 'R', status: 'active' }],
      ['checkpointRequested', {}],
    ]);
    expect(game.of('R')).toMatchObject({ status: 'active', stepIndex: 0 });
    expect(game.now().npcs['birch']?.binding).toEqual({ kind: 'quest', id: 'R' });
    expect(game.now().npcs['fern']?.binding).toEqual({ kind: 'quest', id: 'R' });

    const last = ready();
    const companion = { kind: 'companion', id: 'patrol' } as const;
    last.set(({ npcs }) => ((npcs['fern'] as NpcState).binding = companion));
    last.report('Q');
    expect(last.now().npcs['birch']).not.toHaveProperty('binding');
    expect(last.now().npcs['fern']?.binding).toEqual(companion);
  });

  it('waits for the end of every quest it needs', () => {
    const ask = () => [step('a', [goal('talk', talkTo('reed'))])];
    const defs = [
      quest('Q', ask()),
      quest('P', ask(), { binds: {} }),
      quest('R', ask(), { requires: ['Q', 'P'], binds: {} }),
    ];
    const game = gameWith(...defs);
    expect(openQuests(game.now(), defs)).toBeUndefined();
    game.talk('reed');
    game.standAt(beside(game.now(), 'birch'));
    game.report('Q');
    expect(openQuests(game.now(), defs)).toBeUndefined();
    expect(Object.keys(game.now().quests).sort()).toEqual(['P', 'Q']);
    game.report('P');
    expect(game.of('R').status).toBe('active');
  });

  it('lets a cat that two of them need wait for one after the other', () => {
    const ask = (npc: string) => [step('a', [goal('talk', talkTo(npc))])];
    const defs = [quest('P', ask('fern')), quest('Q', ask('reed'))];
    const game = gameWith(...defs);
    const birch = () => game.now().npcs['birch']?.binding;
    expect(birch()).toEqual({ kind: 'quest', id: 'P' });
    game.talk('reed');
    game.standAt(beside(game.now(), 'birch'));
    game.report('Q');
    // The end of the other one does not send it away.
    expect(birch()).toEqual({ kind: 'quest', id: 'P' });
    game.talk('fern');
    game.report('P');
    expect(birch()).toBeUndefined();
  });

  it('joins with a single one of several ways', () => {
    const state = { ...sliceGame(), quests: {} };
    state.tutorial.stage = 'T02';
    const names = [goal('yes', answer('yes')), goal('no', answer('no'))];
    const { quests } = joinLessons(state, [quest('T01', [step('a', names, { mode: 'any' })])]);
    expect(quests['T01']).toMatchObject({
      status: 'completed',
      objectives: { yes: 1, no: 0 },
      choices: { ask: 'yes' },
    });
  });

  it('counts the lessons before its stage as over when a game joins the training', () => {
    const state = { ...sliceGame(), quests: {}, tick: 4000 };
    state.tutorial.stage = 'T02';
    const { quests, npcs } = joinLessons(state, content.quests);
    expect(quests['T01']).toMatchObject({
      status: 'completed',
      startedTick: 4000,
      choices: { 'T01.naming': 'accept' },
    });
    expect(npcs['birch']).not.toHaveProperty('binding');
  });

  it('follows a quest under way and forgets it with the report', () => {
    const game = ready();
    game.set(({ world }) => (world.target = { zone: 'oak' }));
    expect(game.send({ type: 'Pin', quest: 'P' })).toBeUndefined();
    const change = game.send({ type: 'Pin', quest: 'Q' });
    expect(change?.facts).toEqual([
      { type: 'trackingChanged', actor: 'player', payload: { target: undefined } },
    ]);
    expect(game.now().world).toMatchObject({ pinnedQuest: 'Q' });
    expect(game.now().world).not.toHaveProperty('target');
    game.report('Q');
    expect(game.now().world).not.toHaveProperty('pinnedQuest');
    expect(game.send({ type: 'Pin', quest: 'Q' })).toBeUndefined();
  });

  it('answers with what the cat has to say about the quest', () => {
    const steps = [
      step('a', [goal('yes', answer('yes'), { since: 'questStart' })], {
        lines: { leader: 'ask' },
        next: 'b',
      }),
      step('b', [goal('talk', talkTo('reed'))], { lines: { birch: 'wait' } }),
    ];
    const report = {
      npc: 'birch',
      node: 'end',
      hintKey: '',
      labelKey: '',
      lines: { leader: 'go' },
    };
    const game = gameWith(quest('Q', steps, { report }));
    const line = (npc: string) => game.quests.lineOf(game.now(), npc);
    expect(line('leader')).toEqual({ node: 'ask', quest: 'Q', isDue: true });
    expect(line('birch')).toBeUndefined();
    game.happen('choiceMade', { nodeId: 'ask', choiceId: 'yes', instanceId: 'Q' });
    expect(line('leader')).toBeUndefined();
    expect(line('birch')).toEqual({ node: 'wait', quest: 'Q', isDue: false });
    game.talk('reed');
    expect(line('birch')).toEqual({ node: 'end', quest: 'Q', isDue: true });
    expect(line('leader')).toEqual({ node: 'go', quest: 'Q', isDue: false });
    game.standAt(beside(game.now(), 'birch'));
    game.report('Q');
    expect([line('birch'), line('leader')]).toEqual([undefined, undefined]);
  });

  it('puts a report or a decision before small talk about another quest', () => {
    const wait = step('a', [goal('far', visit('water'))], {
      lines: { birch: 'p.wait', leader: 'p.watch' },
    });
    const asks = [
      step('a', [goal('yes', answer('yes'))], { lines: { leader: 'ask' }, next: 'b' }),
      step('b', [goal('talk', talkTo('reed'))]),
    ];
    const game = gameWith(quest('P', [wait]), quest('Q', asks));
    const line = (npc: string) => game.quests.lineOf(game.now(), npc)?.node;
    expect([line('leader'), line('birch')]).toEqual(['ask', 'p.wait']);
    game.happen('choiceMade', { nodeId: 'ask', choiceId: 'yes', instanceId: 'Q' });
    expect(line('leader')).toBe('p.watch');
    game.talk('reed');
    expect(line('birch')).toBe('Q.end');
  });
});

describe('QUEST-01 through the coordinator', () => {
  const def = quest(
    'Q',
    [
      step('a', [
        goal('walk', { kind: 'move', activeMs: 200 }, { target: 200, count: 'duration' }),
      ]),
    ],
    { rewards: [{ kind: 'xp', skill: 'hunt', amount: 5 }] },
  );
  const rules = () => {
    const quests = createQuests({ ...content, quests: [def] }, balance);
    return {
      movement: () => ({
        facts: [{ type: 'moved' as const, actor: 'player', payload: { distance: 0.2 } }],
      }),
      quests: onlyNew(quests.rule),
      modal: quests.modal,
    };
  };
  const begin = () => {
    const state = sliceGame();
    state.quests = {};
    return { ...state, ...openQuests(state, [def])?.patch };
  };

  it('goes on exactly where a save ended', () => {
    const whole = createSession(begin(), rules(), 1);
    const first = createSession(begin(), rules(), 1);
    for (let count = 0; count < 6; count += 1) whole.step();
    first.step();
    first.step();
    const saved = JSON.parse(JSON.stringify(first.snapshot())) as GameState;
    expect(saved.quests['Q']?.objectives).toEqual({ walk: 100 });
    const second = createSession(saved, rules(), 2);
    for (let count = 0; count < 4; count += 1) second.step();
    expect(second.snapshot()).toEqual(whole.snapshot());
    expect(second.snapshot().quests['Q']).toMatchObject({ status: 'ready' });
  });

  it('grants the reward once, also when the report is sent again after loading', () => {
    const send = (state: GameState, generation: number) => {
      const session = createSession(state, rules(), generation);
      session.setLease({ type: 'acquire', owner: 'talk', reason: 'dialog' });
      const outcome = session.transact({
        generation,
        lease: 'talk',
        expectedRevision: session.revision,
        seq: 1,
        command: { type: 'Report', instance: 'Q' },
      });
      return { outcome, state: session.snapshot() };
    };
    const session = createSession(begin(), rules(), 1);
    for (let count = 0; count < 4; count += 1) session.step();
    const state = session.snapshot();
    const { pos } = state.npcs['birch'] as NpcState;
    state.player.pos = { ...pos, x: pos.x + 1 };
    const first = send(state, 1);
    expect(first.outcome.status).toBe('applied');
    expect(first.state.player.skills.hunt.xp).toBe(5);
    const again = send(first.state, 2);
    expect(again.outcome).toEqual({ status: 'rejected', reason: 'illegal' });
    expect(again.state.player.skills.hunt.xp).toBe(5);
    // A save from before the report brings back the quest and its reward together.
    expect(send(state, 3).state.player.skills.hunt.xp).toBe(5);
  });
});

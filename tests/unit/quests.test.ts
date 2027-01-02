import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import type { DomainFact, FactDraft, FactType } from '../../src/game/core/commands.ts';
import type { Effect, Objective, QuestDef, Step } from '../../src/game/core/content.ts';
import { ballStop, openObjectives } from '../../src/game/core/quests.ts';
import type { GameState, NpcState, PreyKind, Vec2 } from '../../src/game/core/state.ts';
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
/** So long the cat has to sneak. */
const sneak = (activeMs: number) =>
  goal('sneak', { kind: 'crouch', activeMs }, { target: activeMs, count: 'duration' });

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
    lieLow: () => {
      state = { ...state, player: { ...state.player, gait: 'crouch' } };
    },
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
    const game = gameWith(quest('Q', [step('a', [sneak(120)])]));
    expect(game.move()).toBeUndefined();
    game.lieLow();
    const first = game.fact('moved', { distance: 0.2 });
    game.deliver(first);
    game.deliver(first);
    expect(game.of('Q').objectives).toEqual({ sneak: 50 });
    game.move();
    expect(game.log).toEqual([]);
    game.move();
    expect(game.of('Q')).toMatchObject({ status: 'ready', objectives: { sneak: 120 } });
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
    const game = gameWith(quest('Q', [step('a', [sneak(500)])]));
    game.lieLow();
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
      objectives: { sneak: 150 },
    });
  });

  it('counts only what the player does', () => {
    const game = gameWith(
      quest('Q', [
        step('a', [goal('talk', talkTo('reed')), sneak(50), goal('yes', answer('yes'))]),
      ]),
    );
    game.lieLow();
    for (const actor of ['reed', 'world', 'companion']) {
      expect(game.talk('reed', actor)).toBeUndefined();
      expect(game.happen('moved', { distance: 1 }, actor)).toBeUndefined();
      const choice = { nodeId: 'ask', choiceId: 'yes', instanceId: 'Q' };
      expect(game.happen('choiceMade', choice, actor)).toBeUndefined();
    }
    expect(game.talk('fern')).toBeUndefined();
    expect(game.of('Q').objectives).toEqual({ talk: 0, sneak: 0, yes: 0 });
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
    ['mark', { proof: { kind: 'mark', allowed: [], allowFresh: true } }],
    ['counting distinctTarget', { count: 'distinctTarget' }],
    ['unlock', { kind: 'unlock', quest: 'Q' }],
  ])('refuses to start with a quest that nobody can finish: %s', (problem, change) => {
    const effects = 'kind' in change ? [change] : [];
    const goals = [goal('a', talkTo('reed'), 'kind' in change ? {} : change)];
    const def = quest('Q', [step('a', goals)], { rewards: effects });
    expect(() => createQuests({ ...content, quests: [def] }, balance)).toThrow(problem);
  });
});

describe('QUEST-02 the ball of moss', () => {
  const ball = ['ball1', 'ball2', 'ball3', 'ball4'];
  const at = (id: string): Vec2 => {
    const place = content.sockets.find((socket) => socket.id === id);
    if (!place) throw new Error(`no place ${id}`);
    return { x: place.x, y: place.y };
  };
  const play = (id: string, isJump: boolean, target: number) =>
    goal(id, { kind: 'play', isJump }, { target, count: 'hits' });
  const def = quest(
    'Q',
    [
      step('run', [play('run', false, 2)], { next: 'jump', endsWith: 'yes' }),
      step('jump', [play('jump', true, 1)], { next: 'ask', endsWith: 'yes' }),
      step('ask', [goal('yes', answer('yes'), { since: 'questStart' })]),
    ],
    { ball },
  );
  const begin = () => gameWith(def);
  const rolled = ({ log }: ReturnType<typeof gameWith>) =>
    log.filter(({ type }) => type === 'ballRolled').map(({ payload }) => payload);

  it('rolls on when paws run into it, once for every time', () => {
    const game = begin();
    const { x, y } = at('ball1');
    game.standAt({ x: x + 0.95, y });
    expect(game.move()).toBeUndefined();
    game.standAt({ x: x + 0.85, y });
    // It is the running that counts, not that somebody is there.
    expect(game.talk('reed')).toBeUndefined();
    game.move();
    expect(game.of('Q').objectives).toMatchObject({ run: 1 });
    expect(rolled(game)).toEqual([{ from: 'ball1', to: 'ball2' }]);
    expect(ballStop(game.of('Q'), def)).toBe('ball2');
    // By now it lies somewhere else.
    expect(game.move()).toBeUndefined();
    game.standAt(at('ball2'));
    game.move();
    expect(game.of('Q')).toMatchObject({ stepIndex: 1, objectives: { run: 2, jump: 0 } });
  });

  it('is not pushed in the middle of a jump, and a jump counts only in its own lesson', () => {
    const game = begin();
    game.standAt(at('ball1'));
    game.set(({ player }) => {
      const way = { from: at('ball1'), direction: { x: 1, y: 0 }, length: 1.5 };
      player.action = { kind: 'pounce', id: 'attack/1', startStep: 0, ...way };
    });
    expect(game.move()).toBeUndefined();
    expect(game.happen('ballCaught', { attackId: 'attack/1' })).toBeUndefined();
    game.set(({ player }) => delete player.action);
    game.move();
    game.standAt(at('ball2'));
    game.move();
    // The next lesson asks for a jump, so running into it does nothing.
    game.standAt(at('ball3'));
    expect(game.move()).toBeUndefined();
    game.happen('ballCaught', { attackId: 'attack/2' });
    expect(game.of('Q')).toMatchObject({ stepIndex: 2, objectives: { jump: 1 } });
    expect(rolled(game).at(-1)).toEqual({ from: 'ball3', to: 'ball4' });
    expect(ballStop(game.of('Q'), def)).toBe('ball4');
  });

  it('is left alone by whoever already has what the play leads to', () => {
    const game = begin();
    game.happen('choiceMade', { nodeId: 'ask', choiceId: 'yes', instanceId: 'Q' });
    expect(game.of('Q')).toMatchObject({
      status: 'ready',
      stepIndex: 2,
      objectives: { run: 0, jump: 0, yes: 1 },
    });
    expect(rolled(game)).toEqual([]);
    game.standAt(at('ball1'));
    expect(game.move()).toBeUndefined();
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
    // The next one begins at once and brings its guide along.
    expect(quests['T02']).toMatchObject({ status: 'active', startedTick: 4000, stepIndex: 0 });
    expect(npcs['birch']?.binding).toEqual({ kind: 'companion', id: 'T02' });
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

describe('QUEST-02 what the lessons of the hunt ask for', () => {
  const single = (proof: Objective['proof'], more: Partial<Objective> = {}) =>
    gameWith(quest('Q', [step('a', [goal('a', proof, more)])]));
  const done = (game: ReturnType<typeof gameWith>) => game.of('Q').objectives['a'];
  const transfer = { itemId: 'prey/1', portions: 2, source: 'player', destination: 'pile' };

  it('a way together, which counts once both have arrived', () => {
    const game = single({ kind: 'follow', npc: 'birch', zone: 'sand' });
    const arrive = () => game.happen('zoneEntered', { zone: 'sand', portalId: 'x' });
    game.set(({ player }) => (player.pos = { zone: 'sand', x: 50, y: 24 }));
    arrive();
    expect(done(game)).toBe(0);
    game.set(({ npcs }) => {
      Object.assign(npcs['birch'] ?? {}, { pos: { zone: 'sand', x: 51, y: 24 } });
    });
    game.move();
    expect(done(game)).toBe(1);
  });

  it('the nose, sneaking on four paws and a catch of the right kind', () => {
    const nose = single({ kind: 'scent' });
    // It is not enough to put the nose into the wind.
    nose.happen('scentChanged', { on: true });
    nose.happen('scentChanged', { on: false });
    expect(done(nose)).toBe(0);
    nose.happen('smelled', { source: 'animal/1' });
    expect(done(nose)).toBe(1);

    const time = { target: 100, count: 'duration' } as const;
    const sneak = single({ kind: 'crouch', activeMs: 100 }, time);
    sneak.move();
    expect(done(sneak)).toBe(0);
    sneak.set(({ player }) => (player.gait = 'crouch'));
    sneak.move();
    expect(done(sneak)).toBe(50);
    // In the air nobody sneaks, although the cat was sneaking when it jumped.
    sneak.set(({ player }) => (player.action = { kind: 'drink', startStep: 0 }));
    sneak.move();
    expect(done(sneak)).toBe(50);

    const some = { kind: 'catch', prey: ['mouse', 'squirrel'] } as const;
    const hunt = single({ ...some, prey: [...some.prey] }, { target: 4, count: 'portions' });
    const catchOf = (kind: PreyKind, portions: number, actor?: string) =>
      hunt.happen('preyCaught', { preyId: 'animal/1', itemId: 'prey/1', kind, portions }, actor);
    catchOf('rabbit', 3);
    catchOf('mouse', 1, 'reed');
    expect(done(hunt)).toBe(0);
    catchOf('mouse', 1);
    expect(done(hunt)).toBe(1);
    catchOf('squirrel', 2);
    expect(done(hunt)).toBe(3);
  });

  it('prey for the pile, old or fresh as it says', () => {
    const deposit = (freshSinceStart: boolean) =>
      ({ kind: 'deposit', actor: 'player', destination: 'pile', freshSinceStart }) as const;
    const give = (game: ReturnType<typeof gameWith>, caughtAtTick: number) =>
      game.happen('preyDeposited', { ...transfer, caughtAtTick, origin: 'prey/1' });
    const any = single(deposit(false), { target: 3, count: 'portions' });
    any.set(({ quests }) => Object.assign(quests['Q'] ?? {}, { startedTick: 500 }));
    give(any, 100);
    expect(done(any)).toBe(2);
    // A portion that a sated cat passes on ends up there too.
    any.happen('handedOver', transfer);
    expect(done(any)).toBe(3);

    const fresh = single(deposit(true));
    fresh.set(({ quests }) => Object.assign(quests['Q'] ?? {}, { startedTick: 500 }));
    give(fresh, 499);
    fresh.happen('handedOver', transfer);
    expect(done(fresh)).toBe(0);
    give(fresh, 500);
    expect(done(fresh)).toBe(1);
  });

  it('a meal for one of these cats, by a question or right from the bag', () => {
    const offer = { kind: 'offer', npcs: ['kit1', 'elder1'] } as const;
    const game = () => single({ ...offer, npcs: [...offer.npcs] });
    const asked = game();
    asked.happen('mealOffered', { npc: 'reed' });
    asked.happen('handedOver', transfer);
    expect(done(asked)).toBe(0);
    // Even a cat that has already eaten is glad to be asked.
    asked.happen('mealOffered', { npc: 'elder1' });
    expect(done(asked)).toBe(1);
    const given = game();
    given.happen('handedOver', { ...transfer, destination: 'kit1' });
    expect(done(given)).toBe(1);
  });

  it('a meal, a drink and a night', () => {
    const eat = single({ kind: 'consume' });
    eat.happen('consumed', transfer);
    expect(done(eat)).toBe(1);
    const drink = single({ kind: 'drink' });
    drink.happen('drank', { stamina: 0 });
    expect(done(drink)).toBe(1);
    const sleep = single({ kind: 'sleep' });
    sleep.happen('dayOpened', { day: 2 }, 'world');
    expect(done(sleep)).toBe(1);
    expect(() => {
      single({ kind: 'deposit', actor: 'party', destination: 'pile', freshSinceStart: false });
    }).toThrow('no rule for deposit');
  });

  it('something that has consequences at once, whatever else is still open', () => {
    const save: Effect[] = [{ kind: 'checkpoint' }];
    const mouse = { kind: 'catch', prey: ['mouse'] } satisfies Objective['proof'];
    const steps = [
      step('a', [goal('must', talkTo('reed'))], { next: 'b' }),
      step('b', [goal('catch', mouse, { since: 'questStart', success: save })]),
    ];
    const game = gameWith(quest('Q', steps));
    const caught = () => {
      const payload = { itemId: 'prey/1', kind: 'mouse', portions: 1 } as const;
      game.happen('preyCaught', { preyId: 'animal/1', ...payload });
    };
    const saves = () => game.log.filter(({ type }) => type === 'checkpointRequested').length;
    caught();
    expect(game.of('Q')).toMatchObject({ stepIndex: 0, objectives: { catch: 1 } });
    expect(saves()).toBe(1);
    // Neither once more nor when its own step comes.
    caught();
    game.talk('reed');
    expect(game.of('Q').status).toBe('ready');
    expect(saves()).toBe(1);
  });

  it('something that was already true when its quest began, with the same consequences', () => {
    const there = goal('pile', visit('pile'), { success: [{ kind: 'checkpoint' }] });
    const steps = [
      step('a', [goal('must', talkTo('reed'))], { next: 'b' }),
      step('b', [there, goal('last', talkTo('amber'))]),
    ];
    const game = gameWith(quest('Q', steps));
    game.standAt(placeOf('pile'));
    expect(game.log).toEqual([]);
    game.talk('reed');
    expect(game.of('Q')).toMatchObject({ stepIndex: 1, objectives: { pile: 1 } });
    expect(game.log.map(({ type }) => type)).toContain('checkpointRequested');
  });

  const optional = { isOptional: true } as const;
  it('something voluntary that holds nothing up and stays open until the end', () => {
    const steps = [
      step('a', [goal('must', talkTo('reed')), goal('may', talkTo('fern'), optional)], {
        next: 'b',
      }),
      step('b', [goal('last', talkTo('amber'))]),
    ];
    const def = quest('Q', steps);
    const game = gameWith(def);
    const open = () => openObjectives(game.of('Q'), def).map(({ id }) => id);
    expect(open()).toEqual(['must', 'may']);
    game.talk('reed');
    // The next step comes first now.
    expect(game.of('Q').stepIndex).toBe(1);
    expect(open()).toEqual(['last', 'may']);
    game.talk('amber');
    expect(game.of('Q').status).toBe('ready');
    expect(open()).toEqual(['may']);
    game.talk('fern');
    expect(game.of('Q')).toMatchObject({ status: 'ready', objectives: { may: 1 } });
    expect(open()).toEqual([]);
  });

  it('nothing voluntary of a step that has not begun', () => {
    const steps = [
      step('a', [goal('first', talkTo('reed'))], { next: 'b' }),
      step('b', [goal('last', talkTo('amber')), goal('may', talkTo('fern'), optional)]),
    ];
    const def = quest('Q', steps);
    const game = gameWith(def);
    expect(openObjectives(game.of('Q'), def).map(({ id }) => id)).toEqual(['first']);
    game.talk('fern');
    expect(game.of('Q').objectives).toEqual({ first: 0, last: 0, may: 0 });
  });

  it('a lesson that ends with its last step, rewards and all', () => {
    const { report, ...ending } = quest('T03', [step('a', [goal('a', { kind: 'sleep' })])], {
      rewards: [{ kind: 'reputation', amount: 2 }, { kind: 'checkpoint' }],
    });
    expect(report).toBeDefined();
    const next = quest('T04', [step('a', [goal('b', talkTo('reed'))])], {
      requires: ['T03'],
      isAhead: true,
    });
    const game = gameWith(ending, next);
    game.set(({ tutorial, world }) => {
      tutorial.stage = 'T03';
      world.pinnedQuest = 'T03';
    });
    const { reputation } = game.now().player;
    game.happen('dayOpened', { day: 2 }, 'world');
    expect(game.of('T03').status).toBe('completed');
    expect(game.now().tutorial.stage).toBe('T04');
    expect(game.now().player.reputation).toBe(reputation + 2);
    expect(game.now().world).not.toHaveProperty('pinnedQuest');
    expect(game.now().npcs['birch']).not.toHaveProperty('binding');
    expect(game.log.map(({ type }) => type)).toEqual([
      'objectiveMet',
      'questChanged',
      'questChanged',
      'reputationChanged',
      'checkpointRequested',
    ]);
    // The next one waits for its rules. Nothing moves it and nobody can follow it.
    expect(game.of('T04').status).toBe('available');
    game.talk('reed');
    expect(game.of('T04')).toMatchObject({ status: 'available', objectives: { b: 0 } });
    expect(game.send({ type: 'Pin', quest: 'T04' })).toBeUndefined();
    expect(game.quests.lineOf(game.now(), 'birch')).toBeUndefined();
  });

  it('a guide who walks ahead, then waits at a place, then is free', () => {
    const steps = [
      step('a', [goal('there', { kind: 'follow', npc: 'birch', zone: 'sand' })], {
        guide: { npc: 'birch', zone: 'sand' },
        next: 'b',
      }),
      step('b', [goal('talk', talkTo('reed'))], {
        stations: { birch: 'lessonMentor' },
        next: 'c',
      }),
      step('c', [goal('meet', talkTo('fern'))], { companions: ['birch'] }),
    ];
    const game = gameWith(quest('Q', steps));
    const birch = () => game.now().npcs['birch']?.binding;
    const role = () => [
      game.quests.leads(game.now(), 'birch'),
      game.quests.station(game.now(), 'birch'),
    ];
    expect(birch()).toEqual({ kind: 'companion', id: 'Q' });
    expect(role()).toEqual(['sand', undefined]);
    expect(game.quests.leads(game.now(), 'reed')).toBeUndefined();
    // Its plan for the way belongs to the part it plays.
    game.set(({ npcs, player }) => {
      Object.assign(npcs['birch'] ?? {}, {
        follow: {
          moving: true,
          path: [],
          goal: -1,
          repathAtStep: 0,
          farSteps: 0,
          stuckSteps: 0,
        },
        pos: { zone: 'sand', x: 50, y: 24 },
      });
      player.pos = { zone: 'sand', x: 50, y: 25 };
    });
    game.move();
    expect(birch()).toEqual({ kind: 'quest', id: 'Q' });
    expect(game.now().npcs['birch']).not.toHaveProperty('follow');
    expect(role()).toEqual([undefined, 'lessonMentor']);
    game.talk('reed');
    expect(birch()).toEqual({ kind: 'companion', id: 'Q' });
    expect(role()).toEqual([undefined, undefined]);
    game.talk('fern');
    // Only the report is left, so it waits at its post.
    expect(birch()).toEqual({ kind: 'quest', id: 'Q' });
    expect(role()).toEqual([undefined, undefined]);
  });

  it('a night that nobody may skip', () => {
    const steps = [
      step('a', [goal('talk', talkTo('reed'))], { next: 'b' }),
      step('b', [goal('sleep', { kind: 'sleep' })]),
    ];
    const game = gameWith(quest('T03', steps));
    game.set(({ tutorial }) => (tutorial.stage = 'T03'));
    expect(game.quests.mayRest(game.now())).toBe(false);
    game.talk('reed');
    expect(game.quests.mayRest(game.now())).toBe(true);
    // Another lesson decides about its own day.
    game.set(({ tutorial }) => (tutorial.stage = 'T02'));
    expect(game.quests.mayRest(game.now())).toBe(false);
  });
});

describe('QUEST-01 through the coordinator', () => {
  const def = quest('Q', [step('a', [sneak(200)])], {
    rewards: [{ kind: 'xp', skill: 'hunt', amount: 5 }],
  });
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
    state.player.gait = 'crouch';
    return { ...state, ...openQuests(state, [def])?.patch };
  };

  it('goes on exactly where a save ended', () => {
    const whole = createSession(begin(), rules(), 1);
    const first = createSession(begin(), rules(), 1);
    for (let count = 0; count < 6; count += 1) whole.step();
    first.step();
    first.step();
    const saved = JSON.parse(JSON.stringify(first.snapshot())) as GameState;
    expect(saved.quests['Q']?.objectives).toEqual({ sneak: 100 });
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

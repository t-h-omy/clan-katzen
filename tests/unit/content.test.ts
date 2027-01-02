import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { CAST_NAMES } from '../../src/game/content/names.ts';
import type {
  ContentPack,
  DialogNode,
  Proof,
  QuestDef,
  Step,
} from '../../src/game/core/content.ts';
import { validateContent } from '../../src/game/core/validate-content.ts';

const quest = (): QuestDef => ({
  id: 'Q1',
  titleKey: 'app.title',
  giver: 'birch',
  requires: [],
  binds: { mentor: 'birch' },
  steps: [
    {
      id: 'go',
      hintKey: 'app.title',
      mode: 'all',
      objectives: [
        {
          id: 'pile',
          labelKey: 'app.title',
          proof: { kind: 'visit', zone: 'camp', socket: 'pile' },
          target: 1,
          count: 'once',
          since: 'stepStart',
        },
      ],
      lines: {},
      success: [{ kind: 'bond', npc: 'birch', amount: 2 }],
      next: 'talk',
    },
    {
      id: 'talk',
      hintKey: 'app.title',
      mode: 'all',
      objectives: [
        {
          id: 'answer',
          labelKey: 'app.title',
          proof: { kind: 'choice', node: 'hello', option: 'yes' },
          target: 1,
          count: 'once',
          since: 'stepStart',
        },
      ],
      lines: { birch: 'hello' },
      success: [{ kind: 'checkpoint' }],
    },
  ],
  report: { npc: 'birch', node: 'bye', hintKey: 'app.title', labelKey: 'app.title', lines: {} },
  rewards: [{ kind: 'xp', skill: 'woods', amount: 6 }],
});
const said = (id: string, more: Partial<DialogNode> = {}): DialogNode => ({
  id,
  speaker: 'birch',
  pages: ['app.title'],
  ...more,
});
const pack = (): ContentPack => ({
  ...structuredClone(content),
  npcs: structuredClone(content.npcs.filter(({ id }) => id === 'birch')),
  encounters: [],
  dialogs: [
    said('hello', {
      options: [
        { id: 'yes', labelKey: 'app.title', next: 'glad' },
        { id: 'no', labelKey: 'app.title' },
      ],
    }),
    said('glad', { next: 'more' }),
    said('more'),
    said('bye'),
    said('daily', { tier: 'always' }),
    said('evening', { tier: 'moment', when: { from: 1080, until: 1200, after: 'hello' } }),
  ],
  quests: [quest()],
});
/** Changes one dialog node of the sample pack. */
const say =
  (id: string, change: Partial<DialogNode>) =>
  ({ dialogs }: ContentPack): void => {
    const node = dialogs.find((entry) => entry.id === id);
    if (!node) throw new Error(`no node ${id}`);
    Object.assign(node, change);
  };

/** Changes the first step of the sample quest. */
const go =
  (change: Partial<Step>) =>
  (_: ContentPack, { steps }: QuestDef): void =>
    void Object.assign(steps[0] ?? {}, change);
/** Asks for something else in that step. */
const ask =
  (proof: Proof, more: Partial<Step['objectives'][number]> = {}) =>
  (_: ContentPack, { steps }: QuestDef): void =>
    void Object.assign(steps[0]?.objectives[0] ?? {}, { proof, ...more });
const both =
  (...changes: ((p: ContentPack, q: QuestDef) => void)[]) =>
  (p: ContentPack, q: QuestDef): void => {
    for (const change of changes) change(p, q);
  };
const hunt = ask({ kind: 'catch', prey: ['mouse'] });
const mice =
  (change: Partial<NonNullable<QuestDef['prey']>> = {}) =>
  (_: ContentPack, q: QuestDef): void =>
    void (q.prey = { kind: 'mouse', way: ['lessonMouse1', 'lessonMouse2'], ...change });
const play =
  (ball: string[], change: Partial<Step> = {}) =>
  (p: ContentPack, q: QuestDef): void => {
    ask({ kind: 'play', isJump: false }, { target: 2, count: 'hits' })(p, q);
    go(change)(p, q);
    q.ball = ball;
  };
const BALL = ['ball1', 'ball2', 'ball3'];
const meeting = {
  id: 'talk',
  npc: 'birch',
  socket: 'windWay4',
  node: 'hello',
  outcomes: { peaceful: ['yes'] },
};
const meet =
  (change: Partial<ContentPack['encounters'][number]> = {}) =>
  (p: ContentPack): void =>
    void (p.encounters = [{ ...meeting, ...change }]);

describe('CONTENT-01 validator', () => {
  it('accepts the shipped pack and the sample quest', () => {
    expect(validateContent(content)).toEqual([]);
    expect(validateContent(pack())).toEqual([]);
  });

  it('accepts a quest that plays with the ball, also if it can end early', () => {
    const sample = (change: Partial<Step> = {}) => {
      const changed = pack();
      const [first] = changed.quests;
      if (!first) throw new Error('no quest');
      play(BALL, change)(changed, first);
      const answer = first.steps[1]?.objectives[0];
      if (answer) answer.since = 'questStart';
      return validateContent(changed);
    };
    expect(sample()).toEqual([]);
    expect(sample({ endsWith: 'answer' })).toEqual([]);
  });

  it.each<[string, (p: ContentPack, q: QuestDef) => void, string]>([
    ['ball without a place to roll to', play(BALL.slice(1)), 'its ball needs 3 places'],
    ['ball with nobody to play', (_, q) => void (q.ball = BALL), 'its ball needs 0 places'],
    ['ball nowhere', play(['ball1', 'ball2', 'ball9']), 'unknown socket ball9'],
    ['ball in two zones', play(['ball1', 'ball2', 'lessonMouse1']), 'its ball leaves the zone'],
    [
      'hits of something that is no play',
      ask({ kind: 'visit', zone: 'camp', socket: 'pile' }, { target: 2, count: 'hits' }),
      'cannot count hits',
    ],
    ['end that nobody knows', play(BALL, { endsWith: 'never' }), 'never cannot end it early'],
    // It would be counted only once its own step has begun.
    ['end that comes too late', play(BALL, { endsWith: 'answer' }), 'answer cannot end it early'],
    ['end by itself', play(BALL, { endsWith: 'pile' }), 'pile cannot end it early'],
    ['unknown giver', (_, q) => void (q.giver = 'nobody'), 'unknown npc nobody'],
    ['missing text', (_, q) => void (q.titleKey = 'nope'), 'missing text nope'],
    ['inherited text key', (_, q) => void (q.titleKey = 'toString'), 'missing text toString'],
    ['unknown requirement', (_, q) => void q.requires.push('Q9'), 'unknown quest Q9'],
    ['self requirement', (_, q) => void q.requires.push('Q1'), 'requires itself'],
    ['unknown socket', (p) => void (p.pois = []), 'unknown socket pile'],
    ['unknown option', (p) => void p.dialogs[0]?.options?.splice(0, 1), 'unknown option yes'],
    ['duplicate quest', (p) => void p.quests.push(quest()), 'duplicate ID'],
    ['one-way edge', (p) => void p.zones[0]?.edges.push('river'), 'is not mutual'],
    ['missing zone', (p) => void p.zones.pop(), 'unknown zone clearing'],
    ['missing species', (p) => void p.prey.pop(), 'unknown prey shrew'],
    [
      'unknown pupil',
      (p) => void (p.npcs = content.npcs.filter(({ id }) => id !== 'apprentice1')),
      'npc:fern: unknown npc apprentice1',
    ],
    [
      'cat without a nest',
      (p) => void (p.sockets = p.sockets.filter(({ id }) => id !== 'sleepWarrior2')),
      'npc:birch: no nest sleepWarrior2',
    ],
    [
      'shared nest',
      (p) => {
        const birch = content.npcs.filter(({ id }) => id === 'birch');
        p.npcs = [...birch, ...birch.map((cat) => ({ ...cat, id: 'reed' }))];
      },
      'nest:sleepWarrior2: duplicate ID',
    ],
    ['preyless habitat', (p) => void p.prey[0]?.habitats.push('camp'), 'holds no prey'],
    ['markup in text', (p) => void (p.texts = { ...p.texts, x: '<b>x</b>' }), 'unusable text'],
    [
      'zero target',
      (_, q) => {
        const objective = q.steps[0]?.objectives[0];
        if (objective) objective.target = 0;
      },
      'invalid number 0',
    ],
    [
      'step cycle',
      (_, q) => {
        const step = q.steps[1];
        if (step) step.next = 'go';
      },
      'steps repeat at go',
    ],
    [
      'unreachable step',
      (_, q) => {
        delete q.steps[0]?.next;
      },
      'unreachable step',
    ],
    [
      'two objectives with one ID',
      (_, q) => {
        const objective = q.steps[1]?.objectives[0];
        if (objective) objective.id = 'pile';
      },
      'objective:pile: duplicate ID',
    ],
    [
      'time that is never measured',
      (_, q) => {
        const objective = q.steps[0]?.objectives[0];
        if (objective) objective.proof = { kind: 'crouch', activeMs: 4000 };
      },
      'does not measure its time',
    ],
    [
      'something that happens once but counts twice',
      (_, q) => {
        const objective = q.steps[0]?.objectives[0];
        if (objective) objective.target = 2;
      },
      'counts only once',
    ],
    ['report to somebody who may be away', (_, q) => void (q.binds = {}), 'nobody waits'],
    ['unknown part', (_, q) => void (q.binds['guest'] = 'nobody'), 'unknown npc nobody'],
    [
      'unusable reward',
      (_, q) => void (q.rewards = [{ kind: 'reputation', amount: 0 }]),
      'invalid number 0',
    ],
    [
      'question nobody asks',
      (_, q) => {
        delete q.steps[1]?.lines['birch'];
      },
      'nobody asks',
    ],
    [
      'question whose answer changes nothing',
      (_, q) => {
        if (q.report) q.report.lines = { birch: 'hello' };
      },
      'nothing depends on hello',
    ],
    [
      'question in the middle of a talk',
      say('glad', {
        next: undefined,
        options: [
          { id: 'yes', labelKey: 'app.title' },
          { id: 'no', labelKey: 'app.title' },
        ],
      } as never),
      'glad asks in the middle of a talk',
    ],
    [
      'line of another cat',
      (p, q) => {
        p.npcs.push({ ...structuredClone(content.npcs[4]), id: 'reed' } as never);
        if (q.report) q.report.lines = { reed: 'bye' };
      },
      'bye is not a line of reed',
    ],
    ['unknown speaker', say('bye', { speaker: 'nobody' }), 'unknown npc nobody'],
    ['line without words', say('bye', { pages: [] }), 'no page'],
    ['missing words', say('bye', { pages: ['nope'] }), 'missing text nope'],
    ['endless words', say('bye', { pages: Array(4).fill('app.title') as string[] }), 'too many'],
    [
      'endless talk',
      say('more', { pages: Array(2).fill('app.title') as string[] }),
      'dialog:hello: too many pages',
    ],
    ['talk in circles', say('more', { next: 'glad' }), 'talk without end'],
    ['answer that leads nowhere', say('more', { next: 'lost' }), 'unknown dialog node lost'],
    ['single answer', (p) => void p.dialogs[0]?.options?.pop(), 'needs two to four answers'],
    [
      'same answer twice',
      (p) => void Object.assign(p.dialogs[0]?.options?.[1] ?? {}, { id: 'yes' }),
      'answer listed twice',
    ],
    ['question that goes on by itself', say('hello', { next: 'bye' }), 'without an answer'],
    ['line that is never said', (p) => void p.dialogs.push(said('idle')), 'is never said'],
    ['cat without words', say('daily', { tier: 'moment' }), 'npc:birch: has nothing to say'],
    ['cat with words on some days', say('daily', { when: { fromDay: 2 } }), 'has nothing to say'],
    ['everyday report', say('bye', { tier: 'always' }), 'bye is an everyday line'],
    ['everyday line that goes on', say('daily', { next: 'bye' }), 'stands alone'],
    ['occasion of a lesson', say('bye', { when: { fromDay: 2 } }), 'have an occasion'],
    ['impossible hour', say('evening', { when: { from: 1200, until: 1080 } }), 'no such time'],
    ['impossible day', say('evening', { when: { fromDay: 3, untilDay: 2 } }), 'no such day'],
    ['no weather', say('evening', { when: { weather: [] } }), 'no such weather'],
    ['decision without a question', say('evening', { when: { after: 'bye' } }), 'asks nothing'],
    ['unknown achievement', say('evening', { when: { earned: 'A99' } }), 'unknown achievement A99'],
    [
      'unknown value in a text',
      (p) => void (p.texts = { ...p.texts, 'app.title': 'Hallo {nobody}' }),
      'unknown value nobody',
    ],
    [
      'cat without a post',
      (p) => void (p.sockets = p.sockets.filter(({ id }) => id !== 'campRest2')),
      'npc:birch: no place campRest2',
    ],
    [
      'shared post',
      (p) => {
        const birch = content.npcs.filter(({ id }) => id === 'birch');
        p.npcs = [...birch, ...birch.map((cat) => ({ ...cat, id: 'reed', nest: 'sleepWarrior3' }))];
      },
      'post:campRest2: duplicate ID',
    ],
    [
      'post in the forest',
      (p) => {
        const post = p.sockets.find(({ id }) => id === 'campRest2');
        if (post) post.zone = 'oak';
      },
      'campRest2 lies outside the camp',
    ],
    [
      'coat that hides its own pattern',
      (p) => {
        const [birch] = p.npcs;
        if (birch) birch.look.patternColor = birch.look.baseColor as never;
      },
      'coat cannot be drawn',
    ],
    ['cat without a rank', (p) => void Object.assign(p.npcs[0] ?? {}, { roleKey: 'nope' }), 'nope'],
    ['achievement twice', (p) => void p.achievements.push(...p.achievements), 'duplicate ID'],
    ['way that nobody leads', ask({ kind: 'follow', npc: 'birch', zone: 'sand' }), 'nobody leads'],
    [
      'way that leads elsewhere',
      both(
        ask({ kind: 'follow', npc: 'birch', zone: 'sand' }),
        go({ guide: { npc: 'birch', zone: 'oak' } }),
      ),
      'nobody leads',
    ],
    ['guide who may be away', go({ guide: { npc: 'reed', zone: 'sand' } }), 'reed is not bound'],
    ['companion who may be away', go({ companions: ['reed'] }), 'reed is not bound'],
    ['station of a free cat', go({ stations: { reed: 'pile' } }), 'reed is not bound'],
    ['station nowhere', go({ stations: { birch: 'nowhere' } }), 'unknown socket nowhere'],
    ['guide to nowhere', go({ guide: { npc: 'birch', zone: 'moon' as never } }), 'unknown zone'],
    ['hint for a finger that is missing', go({ touchHintKey: 'nope' }), 'missing text nope'],
    [
      'step in which everything is optional',
      (_, { steps }) => void Object.assign(steps[0]?.objectives[0] ?? {}, { isOptional: true }),
      'no objectives',
    ],
    ['hunt for nothing', ask({ kind: 'catch', prey: [] }), 'no prey listed'],
    ['hunt for an unknown animal', ask({ kind: 'catch', prey: ['cow' as never] }), 'unknown prey'],
    ['offer to nobody', ask({ kind: 'offer', npcs: [] }), 'no cat listed'],
    [
      'offer without a line',
      ask({ kind: 'offer', npcs: ['birch'] }),
      'nobody can offer birch a meal',
    ],
    [
      'meal that no lesson asks for',
      (p) => void Object.assign(p.dialogs[0]?.options?.[0] ?? {}, { deed: 'offerMeal' }),
      'hello offers a meal in vain',
    ],
    [
      'thanks for a meal that was never offered',
      (p) => void Object.assign(p.dialogs[0]?.options?.[0] ?? {}, { whenFed: 'glad' }),
      'offers no meal',
    ],
    [
      'closed answer that leads on',
      (p) => void Object.assign(p.dialogs[0]?.options?.[0] ?? {}, { closedKey: 'app.title' }),
      'a closed answer does nothing',
    ],
    [
      'question with closed answers only',
      (p) => {
        for (const option of p.dialogs[0]?.options ?? []) {
          delete option.next;
          option.closedKey = 'app.title';
        }
      },
      'no way out',
    ],
    ['prey on a single spot', both(hunt, mice({ way: ['lessonMouse1'] })), 'needs a round'],
    [
      'prey that crosses a border',
      both(hunt, mice({ way: ['lessonMouse1', 'windTrace'] })),
      'needs a round',
    ],
    [
      'prey where none lives',
      both(hunt, mice({ way: ['campRest1', 'campRest2'] })),
      'no mouse lives in camp',
    ],
    ['prey for nothing', mice(), 'nobody needs its prey'],
    [
      'goal with a reward from nobody',
      ask({ kind: 'drink' }, { success: [{ kind: 'bond', npc: 'nobody', amount: 1 }] }),
      'unknown npc nobody',
    ],
    ['prey on an unknown way', both(hunt, mice({ way: ['a', 'b'] })), 'unknown socket a'],
    ['marks without a border', ask({ kind: 'mark', allowed: [], allowFresh: true }), 'no marker'],
    [
      'more marks than there are',
      ask(
        { kind: 'mark', allowed: ['W1'], allowFresh: true },
        { target: 2, count: 'distinctTarget' },
      ),
      'more than there are',
    ],
    ['unknown trace', ask({ kind: 'inspect', socket: 'x', scentMs: 0 }), 'unknown socket x'],
    [
      'unknown meeting',
      ask({ kind: 'encounter', encounter: 'x', outcome: 'peaceful' }),
      'unknown encounter x',
    ],
    [
      'meeting that never ends as asked',
      both(meet(), ask({ kind: 'encounter', encounter: 'talk', outcome: 'won' })),
      'never ends won',
    ],
    ['meeting with nobody', meet({ npc: 'nobody' }), 'encounter:talk: unknown npc nobody'],
    ['meeting nowhere', meet({ socket: 'x' }), 'encounter:talk: unknown socket x'],
    ['meeting without words', meet({ node: 'bye' }), 'bye asks nothing'],
    ['meeting without an end', meet({ outcomes: {} }), 'never ends'],
    ['meeting with an unknown answer', meet({ outcomes: { peaceful: ['x'] } }), 'can answer x'],
    [
      'quest behind one that cannot be finished yet',
      (p) => {
        const [first] = p.quests;
        if (first) first.isAhead = true;
        p.quests.push({ ...quest(), id: 'Q2', requires: ['Q1'] });
      },
      'Q1 cannot be finished yet',
    ],
    ['cat of another clan twice', (p) => void p.strangers.push(...p.strangers), 'duplicate ID'],
    [
      'achievement without a text',
      (p) => void Object.assign(p.achievements[0] ?? {}, { textKey: 'nope' }),
      'achievement:A01: missing text nope',
    ],
  ])('rejects %s', (_, change, message) => {
    const broken = pack();
    const [first] = broken.quests;
    if (!first) throw new Error('fixture has a quest');
    change(broken, first);
    expect(validateContent(broken).join('\n')).toContain(message);
  });
});

it('prey may come only to be smelled', () => {
  const [p, q] = [pack(), quest()];
  p.quests = [q];
  both(ask({ kind: 'scent' }), mice())(p, q);
  expect(validateContent(p).join()).not.toContain('nobody needs its prey');
});

it('the lessons of the first day keep what is done early, and hold up nobody', () => {
  const goalsOf = (id: string) =>
    content.quests.find((one) => one.id === id)?.steps.flatMap(({ objectives }) => objectives) ??
    [];
  const early = (id: string) =>
    goalsOf(id).flatMap((goal) => (goal.since === 'questStart' ? [goal.id] : []));
  expect(early('T02')).toEqual(['catch', 'second']);
  expect(early('T03')).toEqual(['deposit', 'offer', 'eat', 'drink']);
  const voluntary = ['T02', 'T03'].flatMap(goalsOf).filter(({ isOptional }) => isOptional);
  expect(voluntary.map(({ id }) => id)).toEqual(['second', 'drink']);
  // GDD §12.1: the save belongs to the first catch itself.
  const saves = ['T02', 'T03'].flatMap(goalsOf).filter(({ success }) => success?.length);
  expect(saves.map(({ id }) => id)).toEqual(['catch']);
});

it('the fourth lesson is complete, although its rules come later', () => {
  const lesson = content.quests.find(({ id }) => id === 'T04');
  expect(lesson).toMatchObject({ isAhead: true, requires: ['T03'], report: { npc: 'birch' } });
  expect(lesson?.steps.map(({ objectives }) => objectives.map(({ proof }) => proof))).toEqual([
    [{ kind: 'visit', zone: 'wind' }],
    [{ kind: 'mark', allowed: ['W1', 'W2', 'W3'], allowFresh: true }],
    [{ kind: 'inspect', socket: 'windTrace', scentMs: 1000 }],
    [{ kind: 'encounter', encounter: 'T04.meeting', outcome: 'peaceful' }],
    [{ kind: 'visit', zone: 'camp' }],
  ]);
  // She comes along all the way.
  expect(lesson?.steps.every(({ companions }) => companions?.includes('birch'))).toBe(true);
  const [meetingDef] = content.encounters;
  const question = content.dialogs.find(({ id }) => id === meetingDef?.node);
  expect(meetingDef).toMatchObject({ npc: 'windWarrior2', socket: 'windWay4' });
  expect(meetingDef?.outcomes).toEqual({ peaceful: ['remind', 'dismiss'] });
  // Whoever leaves can come back, and the training keeps the fight closed.
  const closed = question?.options?.filter(({ closedKey }) => closedKey !== undefined);
  expect(question?.options?.map(({ id }) => id)).toEqual(['remind', 'dismiss', 'attack', 'leave']);
  expect(closed?.map(({ id }) => id)).toEqual(['attack']);
});

it('the clan has the sixteen cats of the design, each with its own nest', () => {
  const { npcs, texts, sockets } = content;
  expect(npcs.map(({ nameKey }) => texts[nameKey])).toEqual(CAST_NAMES.slice(0, 16));
  const counts: Partial<Record<string, number>> = {};
  for (const { role } of npcs) counts[role] = (counts[role] ?? 0) + 1;
  expect(counts).toEqual({
    leader: 1,
    deputy: 1,
    healer: 1,
    warrior: 6,
    apprentice: 2,
    queen: 1,
    kit: 2,
    elder: 2,
  });
  // One nest of the camp stays free. It belongs to the player.
  const taken = new Set(npcs.map(({ nest }) => nest));
  const free = sockets.filter(({ id, zone, tag }) => {
    return zone === 'camp' && tag === 'sleep' && !taken.has(id);
  });
  expect(free.map(({ id }) => id)).toEqual(['sleepApprentice3']);
  expect(npcs.flatMap(({ id, mentorOf }) => mentorOf.map((pupil) => [id, pupil]))).toEqual([
    ['birch', 'player'],
    ['fern', 'apprentice1'],
    ['ash', 'apprentice2'],
  ]);
});

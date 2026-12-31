import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { CAST_NAMES } from '../../src/game/content/names.ts';
import type { ContentPack, DialogNode, QuestDef } from '../../src/game/core/content.ts';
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

describe('CONTENT-01 validator', () => {
  it('accepts the shipped pack and the sample quest', () => {
    expect(validateContent(content)).toEqual([]);
    expect(validateContent(pack())).toEqual([]);
  });

  it.each<[string, (p: ContentPack, q: QuestDef) => void, string]>([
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
        if (objective) objective.proof = { kind: 'move', activeMs: 4000 };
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
        q.report.lines = { birch: 'hello' };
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
        q.report.lines = { reed: 'bye' };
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

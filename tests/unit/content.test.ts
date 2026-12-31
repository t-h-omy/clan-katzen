import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { CAST_NAMES } from '../../src/game/content/names.ts';
import type { ContentPack, QuestDef } from '../../src/game/core/content.ts';
import { validateContent } from '../../src/game/core/validate-content.ts';

const quest = (): QuestDef => ({
  id: 'Q1',
  titleKey: 'app.title',
  giver: 'birch',
  requires: [],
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
      success: [{ kind: 'checkpoint' }],
    },
  ],
});
const pack = (): ContentPack => ({
  ...structuredClone(content),
  npcs: content.npcs.filter(({ id }) => id === 'birch'),
  dialogNodes: { hello: ['yes', 'no'] },
  quests: [quest()],
});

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
    ['unknown option', (p) => void (p.dialogNodes = { hello: ['no'] }), 'unknown option yes'],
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

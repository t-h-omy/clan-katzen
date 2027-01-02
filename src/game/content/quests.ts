import type {
  AchievementDef,
  EncounterDef,
  Objective,
  Proof,
  QuestDef,
  QuestLines,
  Step,
} from '../core/content.ts';
import { PILE } from '../core/content.ts';
import type { Id } from '../core/ids.ts';

/** Counts once and from the start of its step, unless it says something else. */
const goal = (
  id: Id,
  labelKey: string,
  proof: Proof,
  more: Partial<Pick<Objective, 'target' | 'count' | 'since' | 'isOptional' | 'success'>> = {},
): Objective => ({ id, labelKey, proof, target: 1, count: 'once', since: 'stepStart', ...more });
const visit = (socket: Id): Objective =>
  goal(socket, `poi.${socket}`, { kind: 'visit', zone: 'camp', socket });

/** One step after the other. Each has its hint under its own name. */
const inOrder = (
  quest: Id,
  ...steps: (Pick<Step, 'id' | 'objectives' | 'lines'> & Partial<Step>)[]
): Step[] =>
  steps.map((step, index) => {
    const next = steps[index + 1]?.id;
    return {
      hintKey: `quest.${quest}.${step.id}`,
      mode: 'all',
      success: [],
      ...step,
      ...(next !== undefined && { next }),
    };
  });
/** The hint names keys, so a finger needs another one. */
const touch = (quest: Id, step: Id) => ({ touchHintKey: `quest.${quest}.${step}.touch` });
/** To sneak, one player presses once and another one holds the key. Each is told what works. */
const sneaking = (quest: Id, step: Id) => ({
  ...touch(quest, step),
  holdHintKey: `quest.${quest}.${step}.hold`,
  touchHoldHintKey: `quest.${quest}.${step}.touch.hold`,
});

/** Whoever goes straight to the leader needs none of the play before it. */
const PLAY = { endsWith: 'name', lines: { leader: 'T01.naming' } } satisfies Partial<Step>;
/** Those who eat first, GDD §6.7. */
const PRIORITY: readonly Id[] = ['kit1', 'kit2', 'queen', 'elder1', 'elder2'];
/** Mice cross the open sand on six tiles, five of them away from where the lesson begins. */
const LESSON_MOUSE: QuestDef['prey'] = {
  kind: 'mouse',
  way: ['lessonMouse1', 'lessonMouse2', 'lessonMouse3'],
};
const AT_LESSON = { stations: { birch: 'lessonMentor' } };
const birch = (node: Id): QuestLines => ({ birch: node });

/** GDD §12.1. Lessons follow each other without an offer. */
export const quests: QuestDef[] = [
  {
    id: 'T01',
    titleKey: 'quest.T01',
    giver: 'leader',
    requires: [],
    binds: { mentor: 'birch' },
    ball: ['ball1', 'ball2', 'ball3', 'ball4', 'ball5', 'ball6'],
    steps: inOrder(
      'T01',
      // A ball of moss shows the first minute how to walk, sneak and jump, one after the other.
      {
        id: 'chase',
        ...touch('T01', 'chase'),
        ...PLAY,
        teaches: ['move'],
        objectives: [
          goal(
            'chase',
            'quest.T01.run',
            { kind: 'play', isJump: false },
            { target: 3, count: 'hits' },
          ),
        ],
      },
      {
        id: 'stalk',
        ...sneaking('T01', 'stalk'),
        ...PLAY,
        teaches: ['sneak'],
        objectives: [
          goal(
            'stalk',
            'quest.T01.sneak',
            { kind: 'crouch', activeMs: 1000 },
            { target: 1000, count: 'duration' },
          ),
        ],
      },
      {
        id: 'pounce',
        ...touch('T01', 'pounce'),
        ...PLAY,
        teaches: ['act'],
        objectives: [
          goal(
            'pounce',
            'quest.T01.jump',
            { kind: 'play', isJump: true },
            { target: 2, count: 'hits' },
          ),
        ],
      },
      {
        id: 'naming',
        teaches: ['interact'],
        objectives: [
          goal(
            'name',
            'quest.T01.name',
            { kind: 'choice', node: 'T01.naming', option: 'accept' },
            { since: 'questStart' },
          ),
        ],
        lines: { leader: 'T01.naming' },
      },
      {
        id: 'home',
        teaches: ['sprint', 'needs', 'clan', 'cycle'],
        objectives: [visit('pile'), visit('healerDen'), visit('apprenticeDen')],
        lines: { leader: 'T01.sendOff', birch: 'T01.guide' },
      },
    ),
    report: {
      npc: 'birch',
      node: 'T01.report',
      hintKey: 'quest.T01.back',
      labelKey: 'quest.T01.report',
      lines: { leader: 'T01.sendOff' },
    },
    rewards: [{ kind: 'checkpoint' }],
  },
  {
    id: 'T02',
    titleKey: 'quest.T02',
    giver: 'birch',
    requires: ['T01'],
    binds: { mentor: 'birch' },
    prey: LESSON_MOUSE,
    steps: inOrder(
      'T02',
      {
        id: 'way',
        guide: { npc: 'birch', zone: 'sand' },
        objectives: [
          goal('follow', 'quest.follow', { kind: 'follow', npc: 'birch', zone: 'sand' }),
        ],
        lines: birch('T02.way'),
      },
      {
        id: 'scent',
        ...touch('T02', 'scent'),
        ...AT_LESSON,
        teaches: ['scent'],
        objectives: [goal('scent', 'quest.T02.smell', { kind: 'scent' })],
        lines: birch('T02.scent'),
      },
      {
        id: 'sneak',
        ...sneaking('T02', 'sneak'),
        ...AT_LESSON,
        objectives: [
          goal(
            'sneak',
            'quest.T02.stalk',
            { kind: 'crouch', activeMs: 2000 },
            { target: 2000, count: 'duration' },
          ),
        ],
        lines: birch('T02.scent'),
      },
      {
        id: 'hunt',
        ...touch('T02', 'hunt'),
        ...AT_LESSON,
        // Whoever is faster than the lesson keeps the catch, and it is saved at once.
        objectives: [
          goal(
            'catch',
            'quest.T02.catch',
            { kind: 'catch', prey: ['mouse'] },
            { since: 'questStart', success: [{ kind: 'checkpoint' }] },
          ),
          goal(
            'second',
            'quest.T02.second',
            { kind: 'catch', prey: ['mouse'] },
            { target: 2, count: 'portions', since: 'questStart', isOptional: true },
          ),
        ],
        lines: birch('T02.hunt'),
      },
    ),
    report: {
      npc: 'birch',
      node: 'T02.report',
      hintKey: 'quest.T02.back',
      labelKey: 'quest.T02.report',
      lines: {},
    },
    rewards: [{ kind: 'checkpoint' }],
  },
  {
    id: 'T03',
    titleKey: 'quest.T03',
    giver: 'birch',
    requires: ['T02'],
    binds: { mentor: 'birch' },
    prey: LESSON_MOUSE,
    // Nothing that is done early has to be done again.
    steps: inOrder(
      'T03',
      {
        id: 'back',
        guide: { npc: 'birch', zone: 'camp' },
        objectives: [
          goal('return', 'quest.follow', { kind: 'follow', npc: 'birch', zone: 'camp' }),
        ],
        lines: birch('T03.back'),
      },
      {
        id: 'give',
        objectives: [
          goal(
            'deposit',
            'quest.T03.deposit',
            { kind: 'deposit', actor: 'player', destination: PILE, freshSinceStart: false },
            { count: 'portions', since: 'questStart' },
          ),
        ],
        lines: birch('T03.give'),
      },
      {
        id: 'feed',
        objectives: [
          goal(
            'offer',
            'quest.T03.offer',
            { kind: 'offer', npcs: [...PRIORITY] },
            { since: 'questStart' },
          ),
        ],
        lines: {
          ...birch('T03.feed'),
          ...Object.fromEntries(PRIORITY.map((cat) => [cat, `T03.${cat}`])),
        },
      },
      {
        id: 'eat',
        objectives: [
          goal('eat', 'quest.T03.meal', { kind: 'consume' }, { since: 'questStart' }),
          goal(
            'drink',
            'quest.T03.drink',
            { kind: 'drink' },
            { since: 'questStart', isOptional: true },
          ),
        ],
        lines: birch('T03.eat'),
      },
      {
        id: 'talk',
        objectives: [goal('talk', 'quest.T03.tell', { kind: 'talk', npc: 'birch' })],
        lines: birch('T03.talk'),
      },
      {
        id: 'sleep',
        objectives: [goal('sleep', 'quest.T03.rest', { kind: 'sleep' })],
        lines: birch('T03.sleep'),
      },
    ),
    rewards: [{ kind: 'checkpoint' }],
  },
  {
    id: 'T04',
    titleKey: 'quest.T04',
    giver: 'birch',
    requires: ['T03'],
    binds: { mentor: 'birch' },
    // Marking, traces and meetings with other clans get their rules in K14 and K18.
    isAhead: true,
    steps: inOrder(
      'T04',
      {
        id: 'way',
        companions: ['birch'],
        objectives: [goal('border', 'quest.T04.border', { kind: 'visit', zone: 'wind' })],
        lines: birch('T04.way'),
      },
      {
        id: 'marks',
        companions: ['birch'],
        objectives: [
          goal(
            'marks',
            'quest.T04.renew',
            { kind: 'mark', allowed: ['W1', 'W2', 'W3'], allowFresh: true },
            { target: 2, count: 'distinctTarget' },
          ),
        ],
        lines: birch('T04.marks'),
      },
      {
        id: 'trace',
        companions: ['birch'],
        objectives: [
          goal('trace', 'quest.T04.examine', {
            kind: 'inspect',
            socket: 'windTrace',
            scentMs: 1000,
          }),
        ],
        lines: birch('T04.trace'),
      },
      {
        id: 'warn',
        companions: ['birch'],
        objectives: [
          goal('warn', 'quest.T04.peace', {
            kind: 'encounter',
            encounter: 'T04.meeting',
            outcome: 'peaceful',
          }),
        ],
        lines: birch('T04.warn'),
      },
      {
        id: 'home',
        companions: ['birch'],
        objectives: [goal('home', 'quest.T04.camp', { kind: 'visit', zone: 'camp' })],
        lines: birch('T04.home'),
      },
    ),
    report: {
      npc: 'birch',
      node: 'T04.report',
      hintKey: 'quest.T04.back',
      labelKey: 'quest.T04.report',
      lines: {},
    },
    rewards: [{ kind: 'checkpoint' }],
  },
];

/** Meetings with cats of other clans, GDD §9.3. */
export const encounters: EncounterDef[] = [
  {
    id: 'T04.meeting',
    npc: 'windWarrior2',
    socket: 'windWay4',
    node: 'T04.meeting',
    outcomes: { peaceful: ['remind', 'dismiss'] },
  },
];

const achievement = (id: Id): AchievementDef => ({
  id,
  titleKey: `achievement.${id}`,
  textKey: `achievement.${id}.text`,
});
/** GDD §14.4. Each package adds those it can fulfil. */
export const achievements: AchievementDef[] = [achievement('A01'), achievement('A05')];

import type { DialogNode, LineTier, Occasion } from '../core/content.ts';
import type { Id } from '../core/ids.ts';

/** The decision with which the training begins. */
const NAMING = 'T01.naming';

const story = (id: Id, speaker: Id, pages: number, more: Partial<DialogNode> = {}): DialogNode => ({
  id,
  speaker,
  pages:
    pages === 1
      ? [`talk.${id}`]
      : Array.from({ length: pages }, (_, index) => `talk.${id}.${index + 1}`),
  ...more,
});
const line = (speaker: Id, name: string, tier: LineTier, when?: Occasion): DialogNode => ({
  id: `${speaker}.${name}`,
  speaker,
  pages: [`talk.${speaker}.${name}`],
  tier,
  ...(when && { when }),
});

/** GDD §12.2. The choice counts at once, what follows it is only shown. */
const lessons: DialogNode[] = [
  story(NAMING, 'leader', 3, {
    ceremony: true,
    options: [
      { id: 'accept', labelKey: 'talk.T01.naming.accept', next: 'T01.named' },
      { id: 'later', labelKey: 'talk.T01.naming.later' },
    ],
  }),
  story('T01.named', 'leader', 1, { card: 'name', next: 'T01.welcome' }),
  story('T01.welcome', 'birch', 2),
  story('T01.guide', 'birch', 1),
  story('T01.sendOff', 'leader', 1),
  story('T01.report', 'birch', 2),

  story('T02.way', 'birch', 1),
  story('T02.scent', 'birch', 2),
  story('T02.hunt', 'birch', 1),
  story('T02.report', 'birch', 3),

  ...['back', 'give', 'feed', 'eat', 'talk', 'sleep'].map((step) =>
    story(`T03.${step}`, 'birch', 1),
  ),
  // Whether a cat has eaten can change with every bell, so its answer tells it, not its question.
  ...['kit1', 'kit2', 'queen', 'elder1', 'elder2'].flatMap((cat) => [
    story(`T03.${cat}`, cat, 1, {
      options: [
        {
          id: 'offer',
          labelKey: 'talk.T03.offer',
          deed: 'offerMeal',
          next: `T03.${cat}.eats`,
          whenFed: `T03.${cat}.full`,
        },
        { id: 'later', labelKey: 'talk.T03.later' },
      ],
    }),
    story(`T03.${cat}.eats`, cat, 1),
    story(`T03.${cat}.full`, cat, 1),
  ]),

  ...['way', 'marks', 'trace', 'warn', 'home', 'report'].map((step) =>
    story(`T04.${step}`, 'birch', 1),
  ),
  story('T04.meeting', 'windWarrior2', 1, {
    options: [
      { id: 'remind', labelKey: 'talk.T04.meeting.remind', next: 'T04.agrees' },
      { id: 'dismiss', labelKey: 'talk.T04.meeting.dismiss', next: 'T04.yields' },
      {
        id: 'attack',
        labelKey: 'talk.T04.meeting.attack',
        closedKey: 'talk.T04.meeting.attack.closed',
      },
      { id: 'leave', labelKey: 'talk.T04.meeting.leave' },
    ],
  }),
  story('T04.agrees', 'windWarrior2', 1),
  story('T04.yields', 'windWarrior2', 1),
];

const guests: Id[] = [
  ...['deputy', 'healer', 'reed', 'amber', 'fern', 'ash', 'thorn', 'apprentice1', 'apprentice2'],
  ...['queen', 'kit1', 'kit2', 'elder1', 'elder2'],
];
const everyone: Id[] = ['leader', 'birch', ...guests];

/**
 * GDD §14.3 where its starter line suits this part of the game. Lines about
 * patrols and shared training wait for those.
 */
const lines: DialogNode[] = [
  ...['birch', ...guests].map((id) => line(id, 'gathering', 'now', { before: NAMING })),
  ...guests.map((id) => line(id, 'welcome', 'moment', { after: NAMING, untilDay: 1 })),
  ...everyone.flatMap((id) => [
    line(id, 'share', 'now', { canShare: true }),
    line(id, 'thanks', 'memory', { remembers: 'fed' }),
    line(id, 'day1', 'always'),
    line(id, 'day2', 'always'),
  ]),
  line('leader', 'hardTimes', 'now', { stock: 'critical' }),
  line('deputy', 'borders', 'now', { borders: 'weak' }),
  line('healer', 'hurt', 'now', { player: 'hurt' }),
  line('healer', 'herbs', 'now', { herbs: 'low' }),
  line('birch', 'hungry', 'now', { player: 'hungry' }),
  line('birch', 'learned', 'moment', { earned: 'A01', fromDay: 4 }),
  line('amber', 'plenty', 'moment', { stock: 'good' }),
  line('thorn', 'evening', 'moment', { from: 17 * 60, until: 22 * 60 }),
  line('apprentice1', 'stalk', 'moment', { earned: 'A01', fromDay: 2 }),
  line('apprentice1', 'dream', 'moment', { earned: 'A01', fromDay: 2 }),
  line('kit2', 'sun', 'moment', { weather: ['clear'], from: 8 * 60, until: 17 * 60 }),
];

export const dialogs: DialogNode[] = [...lessons, ...lines];

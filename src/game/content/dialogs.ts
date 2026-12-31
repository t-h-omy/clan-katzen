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

import type { AchievementDef, Objective, QuestDef } from '../core/content.ts';
import type { Id } from '../core/ids.ts';

const visit = (socket: Id): Objective => ({
  id: socket,
  labelKey: `poi.${socket}`,
  proof: { kind: 'visit', zone: 'camp', socket },
  target: 1,
  count: 'once',
  since: 'stepStart',
});

/** GDD §12.1. Lessons follow each other without an offer. */
export const quests: QuestDef[] = [
  {
    id: 'T01',
    titleKey: 'quest.T01',
    giver: 'leader',
    requires: [],
    binds: { mentor: 'birch' },
    steps: [
      {
        id: 'move',
        hintKey: 'quest.T01.move',
        touchHintKey: 'quest.T01.move.touch',
        mode: 'all',
        objectives: [
          {
            id: 'walk',
            labelKey: 'quest.T01.walk',
            proof: { kind: 'move', activeMs: 4000 },
            target: 4000,
            count: 'duration',
            since: 'questStart',
          },
        ],
        lines: { leader: 'T01.naming' },
        success: [],
        next: 'naming',
      },
      {
        id: 'naming',
        hintKey: 'quest.T01.naming',
        mode: 'all',
        objectives: [
          {
            id: 'name',
            labelKey: 'quest.T01.name',
            proof: { kind: 'choice', node: 'T01.naming', option: 'accept' },
            target: 1,
            count: 'once',
            // The way to the high rock takes less than four seconds.
            since: 'questStart',
          },
        ],
        lines: { leader: 'T01.naming' },
        success: [],
        next: 'home',
      },
      {
        id: 'home',
        hintKey: 'quest.T01.home',
        mode: 'all',
        objectives: [visit('pile'), visit('healerDen'), visit('apprenticeDen')],
        lines: { leader: 'T01.sendOff', birch: 'T01.guide' },
        success: [],
      },
    ],
    report: {
      npc: 'birch',
      node: 'T01.report',
      hintKey: 'quest.T01.back',
      labelKey: 'quest.T01.report',
      lines: { leader: 'T01.sendOff' },
    },
    rewards: [{ kind: 'checkpoint' }],
  },
];

const achievement = (id: Id): AchievementDef => ({
  id,
  titleKey: `achievement.${id}`,
  textKey: `achievement.${id}.text`,
});
/** GDD §14.4. Each package adds those it can fulfil. */
export const achievements: AchievementDef[] = [achievement('A01'), achievement('A05')];

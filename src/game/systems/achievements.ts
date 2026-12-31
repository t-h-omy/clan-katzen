import type { DomainFact } from '../core/commands.ts';
import type { AchievementDef } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import type { GameState } from '../core/state.ts';
import type { QuestRule } from './session.ts';

/** All borders of the clan count as well guarded from here on. */
export const GUARDED = 75;

type Test = (state: Readonly<GameState>, fact: DomainFact) => boolean;
/** GDD §14.4. Each package adds the rules for what it brings into the game. */
const EARNED: Readonly<Record<Id, Test>> = {
  A01: (_, fact) => fact.type === 'preyCaught' && fact.actor === 'player',
  A05: ({ markers }) => {
    const all = Object.values(markers);
    return all.length > 0 && all.every(({ freshness }) => freshness >= GUARDED);
  },
};

/** Checked with every fact until it is earned. Never taken away, never given twice. */
export function createAchievements(defs: readonly AchievementDef[]): QuestRule {
  const tests = defs.map(({ id }): [Id, Test] => {
    const test = EARNED[id];
    if (!test) throw new Error(`No rule for achievement ${id}`);
    return [id, test];
  });
  return (state, fact) => {
    const { achievements } = state.chronicle;
    const earned = tests.filter(
      ([id, test]) => !achievements.some((known) => known.id === id) && test(state, fact),
    );
    if (earned.length === 0) return undefined;
    const added = earned.map(([id]) => ({ id, day: state.day }));
    return {
      patch: { chronicle: { ...state.chronicle, achievements: [...achievements, ...added] } },
      facts: added.map(({ id }) => ({
        type: 'achievementUnlocked' as const,
        actor: 'player',
        payload: { id },
      })),
    };
  };
}

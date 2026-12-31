import type { Objective, QuestDef, Step } from './content.ts';
import type { Id } from './ids.ts';
import type { GameState, QuestInstance, QuestStatus } from './state.ts';

type Progress = Readonly<Record<Id, number>>;

/** Names the report where otherwise an objective is named. */
export const REPORT = 'report';

/** Begun and not yet over. Its cats wait. */
export const isUnderWay = ({ status }: { status: QuestStatus }): boolean =>
  status === 'active' || status === 'ready';

/** Quests under way in the order of the catalog, so the story comes first. */
export function runningQuests(
  quests: Readonly<GameState['quests']>,
  defs: readonly QuestDef[],
): { quest: QuestInstance; def: QuestDef }[] {
  const running = Object.values(quests).filter(isUnderWay);
  return defs.flatMap((def) =>
    running
      .filter(({ defId }) => defId === def.id)
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((quest) => ({ quest, def })),
  );
}

/**
 * The cats that running quests need, each with the quest it waits for. If several need
 * the same one, it waits for the first in the catalog.
 */
export function waitingCats(
  quests: Readonly<GameState['quests']>,
  defs: readonly QuestDef[],
): Map<Id, Id> {
  const waiting = new Map<Id, Id>();
  for (const { quest } of runningQuests(quests, defs)) {
    for (const cat of Object.values(quest.bindings)) {
      if (!waiting.has(cat)) waiting.set(cat, quest.id);
    }
  }
  return waiting;
}

/** This step and those after it, in order. */
export function stepsFrom({ steps }: Pick<QuestDef, 'steps'>, index: number): Step[] {
  const ahead: Step[] = [];
  let step = steps[index];
  while (step && !ahead.includes(step)) {
    ahead.push(step);
    const { next } = step;
    step = next === undefined ? undefined : steps.find(({ id }) => id === next);
  }
  return ahead;
}

export const isMet = ({ id, target }: Objective, progress: Progress): boolean =>
  (progress[id] ?? 0) >= target;

export const isStepDone = ({ mode, objectives }: Step, progress: Progress): boolean =>
  mode === 'any'
    ? objectives.some((objective) => isMet(objective, progress))
    : objectives.every((objective) => isMet(objective, progress));

/** What the player can do for the quest now, in the order in which it is shown. */
export function openObjectives(
  { status, stepIndex, objectives: progress }: QuestInstance,
  { steps }: Pick<QuestDef, 'steps'>,
): Objective[] {
  const step = steps[stepIndex];
  if (status !== 'active' || !step) return [];
  const open = step.objectives.filter((objective) => !isMet(objective, progress));
  return step.mode === 'ordered' ? open.slice(0, 1) : open;
}

import type { Objective, QuestDef, Step } from './content.ts';
import type { Id } from './ids.ts';
import type { GameState, NpcState, QuestInstance, QuestStatus } from './state.ts';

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
 * The cats that running quests need, each with its part: some go with the player or lead
 * the way, the others wait. If several quests need the same cat, the first in the catalog
 * gets it.
 */
export function boundCats(
  quests: Readonly<GameState['quests']>,
  defs: readonly QuestDef[],
): Map<Id, NonNullable<NpcState['binding']>> {
  const bound = new Map<Id, NonNullable<NpcState['binding']>>();
  for (const { quest, def } of runningQuests(quests, defs)) {
    const { id, status, stepIndex, bindings } = quest;
    const step = status === 'active' ? def.steps[stepIndex] : undefined;
    for (const cat of Object.values(bindings)) {
      const isWith = step?.guide?.npc === cat || step?.companions?.includes(cat);
      if (!bound.has(cat)) bound.set(cat, { kind: isWith ? 'companion' : 'quest', id });
    }
  }
  return bound;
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

export const isStepDone = ({ mode, objectives, endsWith }: Step, progress: Progress): boolean => {
  if (endsWith !== undefined && (progress[endsWith] ?? 0) > 0) return true;
  const needed = objectives.filter(({ isOptional }) => !isOptional);
  return mode === 'any'
    ? needed.some((objective) => isMet(objective, progress))
    : needed.every((objective) => isMet(objective, progress));
};

/**
 * Everything toward which a deed counts now: the open objectives of this step, later ones
 * that count from the start of the quest, and optional ones that have been reached.
 */
export function countedObjectives(
  quest: QuestInstance,
  def: Pick<QuestDef, 'steps'>,
  withLater = true,
): Objective[] {
  const { status, stepIndex, objectives: progress } = quest;
  if (!isUnderWay(quest)) return [];
  const steps = stepsFrom(def, 0);
  const at = steps.findIndex((step) => step === def.steps[stepIndex]);
  return steps.flatMap(({ mode, objectives }, index) =>
    objectives.filter((objective, place) => {
      if (isMet(objective, progress)) return false;
      if (index < at || status === 'ready') return objective.isOptional === true;
      if (index > at && !(withLater && objective.since === 'questStart')) return false;
      const earlier = objectives.slice(0, place);
      return mode !== 'ordered' || earlier.every((goal) => isMet(goal, progress));
    }),
  );
}

/** Where the ball of a quest lies after all hits so far. */
export function ballStop(
  { objectives: progress }: QuestInstance,
  { ball, steps }: Pick<QuestDef, 'ball' | 'steps'>,
): Id | undefined {
  const hits = steps
    .flatMap(({ objectives }) => objectives)
    .map(({ id, proof }) => (proof.kind === 'play' ? (progress[id] ?? 0) : 0));
  return ball?.[hits.reduce((sum, count) => sum + count, 0)];
}

/** What the player can do for the quest now, in the order in which it is shown. */
export const openObjectives = (quest: QuestInstance, def: Pick<QuestDef, 'steps'>): Objective[] => {
  const open = countedObjectives(quest, def, false);
  return [
    ...open.filter(({ isOptional }) => !isOptional),
    ...open.filter(({ isOptional }) => isOptional),
  ];
};

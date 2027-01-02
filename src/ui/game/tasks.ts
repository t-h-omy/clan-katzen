import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import type { Objective, QuestDef, Step } from '../../game/core/content.ts';
import type { Id } from '../../game/core/ids.ts';
import { isMet } from '../../game/core/quests.ts';
import type { QuestInstance } from '../../game/core/state.ts';
import type { Action, Bindings } from '../bindings.ts';
import { ACTIONS } from '../bindings.ts';
import type { Atlas, PlayView } from './port.ts';

/** A quest that has begun, with everything that is written about it. */
export interface Task {
  quest: QuestInstance;
  def: QuestDef;
}
/** How far a step has come. */
export type Measure =
  { kind: 'count'; done: number; of: number } | { kind: 'share'; share: number };

// The content check guarantees all of these texts.
export const titleOf = ({ titleKey }: { titleKey: string }) => text(titleKey as TextKey);
/** What holds nothing up says so. */
export function labelOf({ labelKey, isOptional }: { labelKey: string; isOptional?: true }): string {
  const goal = text(labelKey as TextKey);
  return isOptional ? text('quests.optional', { goal }) : goal;
}
/** For sentences that tell to press a key. Every action stands for its key. */
export const keysOf = (bindings: Bindings) =>
  Object.fromEntries(
    ACTIONS.map((action) => {
      const { code, label } = bindings[action];
      return [action, code === 'Space' ? text('key.space.press') : label];
    }),
  ) as Record<Action, string>;

export function taskOf({ quests: defs }: Atlas, quests: PlayView['quests'], id: Id | undefined) {
  const quest = id === undefined ? undefined : quests[id];
  const def = defs.find((entry) => entry.id === quest?.defId);
  return quest && def ? { quest, def } : undefined;
}

/** The next quest of the story, if this version of the game does not have its rules yet. */
export const aheadOf = (
  { quests: defs }: Atlas,
  quests: PlayView['quests'],
): QuestDef | undefined => defs.find(({ id }) => quests[id]?.status === 'available');

/** What to do next, in words for the device at hand and for the way to sneak. */
export function hintOf(
  { quest, def }: Task,
  bindings: Bindings,
  { touch, isSneakHeld }: Pick<PlayView, 'touch' | 'isSneakHeld'>,
): string {
  const end = quest.status === 'ready' ? def.report : undefined;
  const step = def.steps[quest.stepIndex];
  const held = touch ? step?.touchHoldHintKey : step?.holdHintKey;
  const key =
    end?.hintKey ??
    (isSneakHeld ? held : undefined) ??
    (touch ? step?.touchHintKey : undefined) ??
    step?.hintKey;
  return key === undefined ? '' : text(key as TextKey, keysOf(bindings));
}

/** Undefined if there is only one thing to do and it happens at once. */
export function measureOf(
  { mode, objectives }: Step,
  progress: Readonly<Record<Id, number>>,
): Measure | undefined {
  const needed = objectives.filter(({ isOptional }) => !isOptional);
  const [first] = needed;
  if (needed.length > 1) {
    if (mode === 'any') return undefined;
    const done = needed.filter((objective) => isMet(objective, progress)).length;
    return { kind: 'count', done, of: needed.length };
  }
  if (!first || first.target === 1) return undefined;
  const { id, target, count } = first;
  const done = Math.min(progress[id] ?? 0, target);
  return count === 'duration'
    ? { kind: 'share', share: done / target }
    : { kind: 'count', done, of: target };
}

/** The measure of the step that is under way. The report has none. */
export const progressOf = ({ quest, def }: Task): Measure | undefined => {
  const step = def.steps[quest.stepIndex];
  return step && quest.status === 'active' ? measureOf(step, quest.objectives) : undefined;
};

/** „✓ Heilerbau · 2/3“ */
export function metText({ quest, def }: Task, objective: Id): string {
  const step = def.steps.find(({ objectives }) => objectives.some(({ id }) => id === objective));
  const met = step?.objectives.find(({ id }) => id === objective);
  if (!step || !met) return '';
  const measure = measureOf(step, quest.objectives);
  return measure?.kind === 'count'
    ? text('hud.metOf', { goal: labelOf(met), done: measure.done, of: measure.of })
    : text('hud.met', { goal: labelOf(met) });
}

/** What the quest has asked for up to now, in the order of its steps. */
export function objectivesSoFar({ quest, def }: Task): { objective: Objective; isMet: boolean }[] {
  return def.steps.slice(0, quest.stepIndex + 1).flatMap(({ objectives }, index) =>
    objectives
      .map((objective) => ({ objective, isMet: isMet(objective, quest.objectives) }))
      // An earlier step may have left something open that no longer counts.
      .filter(
        ({ objective, isMet: isDone }) =>
          isDone || index === quest.stepIndex || objective.isOptional === true,
      ),
  );
}

import type { FactDraft } from '../core/commands.ts';
import { idSequence } from '../core/ids.ts';
import type { GameState } from '../core/state.ts';
import type { Change, QuestRule } from './session.ts';

type Rule<T> = (state: Readonly<GameState>, input: T) => Change | undefined;

/** Runs rules one after another. Each sees what those before it have changed. */
export const inOrder =
  <T>(...rules: Rule<T>[]): Rule<T> =>
  (state, input) => {
    let current = state;
    const facts: FactDraft[] = [];
    for (const rule of rules) {
      const change = rule(current, input);
      if (!change) continue;
      current = { ...current, ...change.patch };
      facts.push(...(change.facts ?? []));
    }
    return current === state && facts.length === 0 ? undefined : { patch: current, facts };
  };

/** A fact counts once, also when it comes again after a save was loaded. */
export const onlyNew =
  (rule: QuestRule): QuestRule =>
  (state, fact) =>
    (idSequence(fact.eventId) ?? 0) > state.world.processedThrough ? rule(state, fact) : undefined;

/** The first rule that accepts the input answers it. */
export const firstOf =
  <T>(...rules: Rule<T>[]): Rule<T> =>
  (state, input) => {
    for (const rule of rules) {
      const change = rule(state, input);
      if (change) return change;
    }
    return undefined;
  };

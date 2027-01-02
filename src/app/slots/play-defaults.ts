import { content } from '../../game/content/index.ts';
import { isMet, isStepDone, stepsFrom } from '../../game/core/quests.ts';
import type { RawEnvelope } from '../../game/persistence/codec.ts';
import type { Json, JsonObject } from '../../game/persistence/json.ts';
import { isRecord } from './creation-defaults.ts';

const LESSON = 'T01';
/** What the ball of moss teaches. Earlier the first lesson asked for a walk in its place. */
const PLAY = ['chase', 'stalk', 'pounce'];
const WALK_MS = 4000;

const isNumber = (value: Json | undefined): value is number => typeof value === 'number';

/**
 * Builds before the ball of moss had a walk of four seconds in its place. Whoever has done
 * that, or has a name by now, can walk, sneak and jump. Everybody else begins to play.
 */
export function playDefaults({ schemaVersion, gameVersion, payload }: RawEnvelope): JsonObject {
  if (schemaVersion !== 1 || gameVersion !== '0.1.0') return payload;
  const { quests } = payload;
  const quest = isRecord(quests) ? quests[LESSON] : undefined;
  const def = content.quests.find(({ id }) => id === LESSON);
  if (!isRecord(quests) || !isRecord(quest) || !isRecord(quest['objectives']) || !def) {
    return payload;
  }
  const { walk, ...before } = quest['objectives'];
  // They replaced each other. A partial set is a damaged current save.
  if (!isNumber(walk) || walk < 0 || walk > WALK_MS) return payload;
  if (PLAY.some((id) => id in before) || !Object.values(before).every(isNumber)) return payload;

  const known = before as Record<string, number>;
  const goals = def.steps.flatMap(({ objectives }) => objectives);
  const isNamed = goals.some((goal) => goal.proof.kind === 'choice' && isMet(goal, known));
  const isOver = walk === WALK_MS || isNamed;
  const practised = goals
    .filter(({ id }) => PLAY.includes(id))
    .map(({ id, target }): [string, number] => [id, isOver ? target : 0]);
  const objectives = { ...known, ...Object.fromEntries(practised) };
  const steps = stepsFrom(def, 0);
  const open = steps.find((step) => !isStepDone(step, objectives)) ?? steps.at(-1);
  const stepIndex = def.steps.findIndex((step) => step === open);
  return { ...payload, quests: { ...quests, [LESSON]: { ...quest, objectives, stepIndex } } };
}

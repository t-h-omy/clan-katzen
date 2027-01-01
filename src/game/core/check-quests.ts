import type { ContentPack, QuestDef } from './content.ts';
import type { Id } from './ids.ts';
import { idSequence } from './ids.ts';
import { boundCats, isMet, isStepDone, isUnderWay, stepsFrom } from './quests.ts';
import type { GameState, NpcState, QuestInstance, QuestStatus } from './state.ts';
import { TUTORIAL_IDS } from './state.ts';

/** Catalog facts about quests, bonds and achievements. */
export interface QuestRules extends Pick<ContentPack, 'quests' | 'markers' | 'achievements'> {
  /** Cats of the clan. Only they know the player. */
  clanIds: readonly Id[];
  bondPerDay: number;
  helpPerDay: number;
}
type Report = (path: string, message: string) => void;

/**
 * No rule brings a quest into any other one yet. One whose rules come later stays available,
 * unless the game has entered the training behind it.
 */
const statusesOf = ({ isAhead, report }: QuestDef): readonly QuestStatus[] => {
  if (isAhead) return ['available', 'completed'];
  return report ? ['active', 'ready', 'completed'] : ['active', 'completed'];
};

const isAllocated = (id: Id, { nextId }: GameState['world']): boolean => {
  const sequence = idSequence(id);
  return sequence !== undefined && sequence < nextId;
};
const isUnique = (ids: readonly Id[]) => new Set(ids).size === ids.length;

function checkQuest(state: GameState, quest: QuestInstance, def: QuestDef, report: Report): void {
  const path = `quests.${quest.id}`;
  const { status, stepIndex, objectives, choices, bindings, processedEventIds } = quest;
  if (!statusesOf(def).includes(status)) report(path, `cannot be ${status}`);
  const goals = def.steps.flatMap((step) => step.objectives);
  if (
    Object.keys(objectives).length !== goals.length ||
    goals.some(({ id, target }) => (objectives[id] ?? Infinity) > target)
  ) {
    report(path, 'progress on unknown objectives');
    return;
  }
  // A finished step leads on at once, so an open quest always has something left to do.
  const all = stepsFrom(def, 0);
  const at = all.findIndex((step) => step === def.steps[stepIndex]);
  const done = all.findIndex((step) => !isStepDone(step, objectives));
  const isOpen = status === 'active' || status === 'available';
  const expected = isOpen ? done : all.length - 1;
  if (at < 0 || at !== expected || (!isOpen && done >= 0)) {
    report(path, 'step does not fit the progress');
  }
  const ahead = isOpen ? all.slice(expected + 1).flatMap((step) => step.objectives) : [];
  if (ahead.some(({ id, since }) => since !== 'questStart' && (objectives[id] ?? 0) > 0)) {
    report(path, 'progress before its step');
  }

  const answers = goals.flatMap((goal) => (goal.proof.kind === 'choice' ? [goal] : []));
  const given = answers.filter((goal) => isMet(goal, objectives));
  if (
    Object.keys(choices).length !== given.length ||
    given.some(({ proof }) => proof.kind === 'choice' && choices[proof.node] !== proof.option)
  ) {
    report(path, 'choices do not fit the progress');
  }
  if (
    !isUnique(processedEventIds) ||
    processedEventIds.some((id) => !isAllocated(id, state.world))
  ) {
    report(path, 'unknown facts');
  }
  if ((quest.startedTick ?? 0) > state.tick) report(path, 'started in the future');
  if (!def.requires.every((id) => state.quests[id]?.status === 'completed')) {
    report(path, 'begun too early');
  }
  const parts = Object.entries(def.binds);
  if (
    Object.keys(bindings).length !== parts.length ||
    parts.some(([part, id]) => bindings[part] !== id)
  ) {
    report(path, 'not with the cats it needs');
  }
}

function checkBond(state: GameState, cat: NpcState, rules: QuestRules, report: Report): void {
  const { relationship, bondToday, talksToday, memories, id } = cat;
  const path = `npcs.${id}`;
  if (relationship === undefined || bondToday === undefined || talksToday === undefined) {
    report(path, 'incomplete bond');
  } else if (bondToday > rules.bondPerDay) report(path, 'bond grew too fast');
  memories.forEach(({ day, eventId }, index) => {
    const isInOrder = day <= state.day && day >= (memories[index - 1]?.day ?? 1);
    if (!isInOrder || !isAllocated(eventId, state.world)) report(path, 'false memory');
  });
}

/** Quests, the cats they need, bonds, borders and achievements agree with each other. */
export function checkQuests(state: GameState, rules: QuestRules, report: Report): void {
  const { quests, npcs, markers, chronicle, tutorial, world, schedule } = state;
  const isOver = (id: Id) => quests[id]?.status === 'completed';
  for (const def of rules.quests) {
    const quest = quests[def.id];
    if (quest) checkQuest(state, quest, def, report);
    else if (def.requires.every(isOver)) report(`quests.${def.id}`, 'missing');
  }
  const stages: readonly string[] = [...TUTORIAL_IDS, 'done'];
  for (const { id } of rules.quests) {
    const lesson = stages.indexOf(id);
    if (lesson >= 0 && lesson < stages.indexOf(tutorial.stage) !== isOver(id)) {
      report('tutorial.stage', `does not match ${id}`);
    }
  }
  const { pinnedQuest } = world;
  const pinned = pinnedQuest === undefined ? undefined : quests[pinnedQuest];
  if (pinnedQuest !== undefined && (!pinned || !isUnderWay(pinned))) {
    report('world.pinnedQuest', 'not under way');
  }

  for (const id of rules.clanIds) {
    const cat = npcs[id];
    if (cat) checkBond(state, cat, rules, report);
  }
  const bound = boundCats(quests, rules.quests);
  for (const { id, binding } of Object.values(npcs)) {
    const part = bound.get(id);
    const isFree = binding?.kind !== 'quest' && !rules.quests.some((def) => def.id === binding?.id);
    const fits = part ? part.kind === binding?.kind && part.id === binding.id : isFree;
    if (!fits) report(`npcs.${id}`, 'does not match its quest');
  }
  if (schedule.daily.helped > rules.helpPerDay) report('schedule.daily', 'helped too often');

  for (const { id, clan } of rules.markers) {
    if (markers[id]?.clan !== clan) report(`markers.${id}`, 'missing or of another clan');
  }

  const { achievements } = chronicle;
  if (!isUnique(achievements.map(({ id }) => id))) report('chronicle.achievements', 'listed twice');
  achievements.forEach(({ id, day }, index) => {
    if (!rules.achievements.some((known) => known.id === id)) {
      report('chronicle.achievements', `unknown ${id}`);
    }
    if (day > state.day || day < (achievements[index - 1]?.day ?? 1)) {
      report('chronicle.achievements', 'out of order');
    }
  });
}

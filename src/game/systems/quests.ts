import type { Balance } from '../core/balance.ts';
import { STEP_MS } from '../core/clock.ts';
import type { DomainFact, FactDraft } from '../core/commands.ts';
import type {
  ContentPack,
  Effect,
  Objective,
  Place,
  Proof,
  QuestDef,
  Step,
} from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import { idSequence } from '../core/ids.ts';
import {
  isMet,
  isStepDone,
  isUnderWay,
  runningQuests,
  stepsFrom,
  waitingCats,
} from '../core/quests.ts';
import type { GameState, NpcState, QuestInstance, SaveReason, TutorialId } from '../core/state.ts';
import { TUTORIAL_IDS } from '../core/state.ts';
import { inOrder } from './compose.ts';
import { isInRange, isNear } from './interaction.ts';
import { changeBond, changeReputation, gainXp } from './progression.ts';
import type { Change, ModalRule, QuestRule } from './session.ts';

type State = Readonly<GameState>;
type Rule = (state: State, input: undefined) => Change | undefined;

const isLesson = (id: Id): id is TutorialId => (TUTORIAL_IDS as readonly string[]).includes(id);

/** A cat that a running quest needs waits for it and takes no other duty. The others are free. */
export function bindCats(
  npcs: GameState['npcs'],
  quests: GameState['quests'],
  defs: readonly QuestDef[],
): GameState['npcs'] {
  const waiting = waitingCats(quests, defs);
  const bind = (cat: NpcState): NpcState => {
    const { binding, ...free } = cat;
    const quest = waiting.get(cat.id);
    if (quest !== undefined) return { ...free, binding: { kind: 'quest', id: quest } };
    return binding?.kind === 'quest' ? free : cat;
  };
  return Object.fromEntries(Object.entries(npcs).map(([id, cat]) => [id, bind(cat)]));
}

const begin = ({ id, steps, binds }: QuestDef, tick: number): QuestInstance => ({
  id,
  defId: id,
  status: 'active',
  stepIndex: 0,
  objectives: Object.fromEntries(
    steps.flatMap(({ objectives }) => objectives.map((goal): [Id, number] => [goal.id, 0])),
  ),
  startedTick: tick,
  bindings: { ...binds },
  choices: {},
  processedEventIds: [],
});

/** Begins every quest whose requirements are met. Lessons follow each other without an offer. */
export function openQuests(state: State, defs: readonly QuestDef[]): Change | undefined {
  const isOver = (id: Id) => state.quests[id]?.status === 'completed';
  const opened = defs.filter(({ id, requires }) => !state.quests[id] && requires.every(isOver));
  if (opened.length === 0) return undefined;
  const quests = { ...state.quests };
  for (const def of opened) quests[def.id] = begin(def, state.tick);
  return {
    patch: { quests, npcs: bindCats(state.npcs, quests, defs) },
    facts: opened.map(({ id }) => ({
      type: 'questChanged',
      actor: 'world',
      payload: { instanceId: id, status: 'active' },
    })),
  };
}

/** Quests of a game that enters the training at its current stage. Earlier lessons are over. */
export function joinLessons(
  state: Pick<GameState, 'quests' | 'npcs' | 'tick' | 'tutorial'>,
  defs: readonly QuestDef[],
): Pick<GameState, 'quests' | 'npcs'> {
  const stages: readonly string[] = [...TUTORIAL_IDS, 'done'];
  const quests = { ...state.quests };
  for (const def of defs) {
    if (!isLesson(def.id) || stages.indexOf(def.id) >= stages.indexOf(state.tutorial.stage))
      continue;
    const goals = def.steps.flatMap(({ mode, objectives }) =>
      // Of several ways one is enough.
      mode === 'any' ? objectives.slice(0, 1) : objectives,
    );
    const answers = goals.flatMap(({ proof }) =>
      proof.kind === 'choice' ? [[proof.node, proof.option]] : [],
    );
    const begun = begin(def, state.tick);
    const done = Object.fromEntries(goals.map(({ id, target }) => [id, target]));
    quests[def.id] = {
      ...begun,
      status: 'completed',
      stepIndex: def.steps.indexOf(stepsFrom(def, 0).at(-1) as Step),
      objectives: { ...begun.objectives, ...done },
      choices: Object.fromEntries(answers) as Record<Id, string>,
    };
  }
  const joined = { quests, npcs: bindCats(state.npcs, quests, defs) };
  return { ...joined, ...openQuests({ ...state, ...joined } as State, defs)?.patch };
}

export interface Quests {
  /** Delivers one fact to every quest under way. */
  rule: QuestRule;
  /** The report that ends a quest, and which one to follow. */
  modal: ModalRule;
  /** How this cat speaks about a quest now. */
  lineOf: (state: State, npc: Id) => QuestLine | undefined;
}
export interface QuestLine {
  node: Id;
  quest: Id;
  /** The report or a decision. Everything else can wait. */
  isDue: boolean;
}

const PROOFS: readonly Proof['kind'][] = ['move', 'visit', 'talk', 'choice'];
const COUNTS: readonly Objective['count'][] = ['once', 'duration'];

/**
 * Quests move on through facts alone. A quest that needs a proof, a way of counting
 * or an effect nobody has built yet stops the game at its start, not in the middle.
 */
export function createQuests(
  { quests: defs, pois, sockets }: Pick<ContentPack, 'quests' | 'pois' | 'sockets'>,
  balance: Balance,
): Quests {
  const reach = balance.movement.interactionRange;
  const places = new Map<Id, Place>([...pois, ...sockets].map((place) => [place.id, place]));
  for (const { id, steps, rewards } of defs) {
    for (const { proof, count } of steps.flatMap(({ objectives }) => objectives)) {
      if (!PROOFS.includes(proof.kind)) throw new Error(`${id}: no rule for ${proof.kind}`);
      if (!COUNTS.includes(count)) throw new Error(`${id}: no rule for counting ${count}`);
    }
    for (const { kind } of [...rewards, ...steps.flatMap(({ success }) => success)]) {
      if (kind === 'unlock') throw new Error(`${id}: no rule for ${kind}`);
    }
  }
  const defOf = ({ defId }: QuestInstance) => defs.find(({ id }) => id === defId);

  const isAt = (state: State, { zone, socket }: Extract<Proof, { kind: 'visit' }>): boolean => {
    if (state.player.pos.zone !== zone) return false;
    const place = socket === undefined ? undefined : places.get(socket);
    return socket === undefined || (place !== undefined && isNear(state, place, reach));
  };

  /** What a fact adds to an objective. Only the player's own deeds count. */
  const gain = (state: State, quest: Id, proof: Proof, fact: DomainFact): number => {
    if (fact.actor !== 'player') return 0;
    switch (proof.kind) {
      case 'move':
        return fact.type === 'moved' ? STEP_MS : 0;
      case 'visit':
        return (fact.type === 'moved' || fact.type === 'zoneEntered') && isAt(state, proof) ? 1 : 0;
      case 'talk':
        return fact.type === 'npcTalked' && fact.payload.npcId === proof.npc ? 1 : 0;
      case 'choice': {
        if (fact.type !== 'choiceMade') return 0;
        const { nodeId, choiceId, instanceId } = fact.payload;
        const isAnswer = nodeId === proof.node && choiceId === proof.option;
        return isAnswer && instanceId === quest ? 1 : 0;
      }
      default:
        return 0;
    }
  };

  const apply =
    (effect: Effect, quest: Id): Rule =>
    (state) => {
      switch (effect.kind) {
        case 'checkpoint': {
          const reason: SaveReason = isLesson(quest) ? 'tutorial' : 'story';
          return { facts: [{ type: 'checkpointRequested', actor: 'world', payload: { reason } }] };
        }
        case 'xp':
          return gainXp(state, effect.skill, effect.amount, balance);
        case 'reputation':
          return changeReputation(state, effect.amount, 'quest');
        case 'bond':
          return changeBond(state, effect.npc, effect.amount, balance, true);
        case 'unlock':
          return undefined;
      }
    };

  /** One pass over the open objectives, then as many steps as they complete. */
  const advance = (
    state: State,
    quest: QuestInstance,
    def: QuestDef,
    fact: DomainFact,
  ): Change | undefined => {
    const { id: instanceId, objectives: before } = quest;
    const objectives = { ...before };
    const facts: FactDraft[] = [];
    const add = (objective: Objective, amount: number) => {
      if (amount <= 0 || isMet(objective, objectives)) return;
      const { id: objectiveId, target } = objective;
      objectives[objectiveId] = Math.min(target, (objectives[objectiveId] ?? 0) + amount);
      if (!isMet(objective, objectives)) return;
      facts.push({ type: 'objectiveMet', actor: 'player', payload: { instanceId, objectiveId } });
    };

    const choices = { ...quest.choices };
    const ahead = stepsFrom(def, quest.stepIndex);
    ahead.forEach((step, distance) => {
      step.objectives.forEach((objective, index) => {
        const { proof, since } = objective;
        if ((distance > 0 && since !== 'questStart') || isMet(objective, before)) return;
        const earlier = step.objectives.slice(0, index);
        if (step.mode === 'ordered' && !earlier.every((goal) => isMet(goal, before))) return;
        const amount = gain(state, instanceId, proof, fact);
        if (amount > 0 && proof.kind === 'choice') choices[proof.node] = proof.option;
        add(objective, amount);
      });
    });
    if (Object.keys(objectives).every((id) => objectives[id] === before[id])) return undefined;

    const effects: Effect[] = [];
    let { stepIndex, status } = quest;
    for (const [distance, step] of ahead.entries()) {
      if (!isStepDone(step, objectives)) break;
      effects.push(...step.success);
      const next = ahead[distance + 1];
      if (!next) {
        status = 'ready';
        facts.push({ type: 'questChanged', actor: 'player', payload: { instanceId, status } });
        break;
      }
      stepIndex = def.steps.indexOf(next);
      // Whoever already stands there has arrived, but not at the end of a fixed way.
      for (const objective of next.objectives) {
        const { proof } = objective;
        if (proof.kind === 'visit' && isAt(state, proof)) add(objective, 1);
        if (next.mode === 'ordered' && !isMet(objective, objectives)) break;
      }
    }
    const { processedThrough } = state.world;
    const recent = quest.processedEventIds.filter((id) => (idSequence(id) ?? 0) > processedThrough);
    const moved: QuestInstance = {
      ...quest,
      status,
      stepIndex,
      objectives,
      choices,
      processedEventIds: [...recent, fact.eventId],
    };
    return inOrder<undefined>(
      () => ({ patch: { quests: { ...state.quests, [instanceId]: moved } }, facts }),
      ...effects.map((effect) => apply(effect, instanceId)),
    )(state, undefined);
  };

  const isBeside = ({ player, npcs }: State, id: Id): boolean => {
    const cat = npcs[id];
    return cat !== undefined && isInRange(player.pos, { id, kind: 'npc', pos: cat.pos }, reach);
  };

  /** Everything at once: the end, its rewards and whatever begins after it. */
  const report = (state: State, id: Id): Change | undefined => {
    const quest = state.quests[id];
    const def = quest && defOf(quest);
    if (quest?.status !== 'ready' || !def || !isBeside(state, def.report.npc)) return undefined;
    const { npc: npcId, node: nodeId } = def.report;
    const { pinnedQuest, ...unpinned } = state.world;
    const { stage } = state.tutorial;
    const quests: GameState['quests'] = {
      ...state.quests,
      [id]: { ...quest, status: 'completed' },
    };
    const next = TUTORIAL_IDS[TUTORIAL_IDS.indexOf(id as TutorialId) + 1] ?? 'done';
    return inOrder<undefined>(
      () => ({
        patch: {
          quests,
          npcs: bindCats(state.npcs, quests, defs),
          world: pinnedQuest === id ? unpinned : state.world,
          tutorial: { ...state.tutorial, stage: isLesson(id) ? next : stage },
        },
        facts: [
          { type: 'npcTalked', actor: 'player', payload: { npcId, nodeId } },
          {
            type: 'questChanged',
            actor: 'player',
            payload: { instanceId: id, status: 'completed' },
          },
        ],
      }),
      (now) => openQuests(now, defs),
      ...def.rewards.map((effect) => apply(effect, id)),
    )(state, undefined);
  };

  const pin = (state: State, id: Id): Change | undefined => {
    const quest = state.quests[id];
    if (!quest || !isUnderWay(quest)) return undefined;
    const { target, ...world } = state.world;
    return {
      patch: { world: { ...world, pinnedQuest: id } },
      facts: target
        ? [{ type: 'trackingChanged', actor: 'player', payload: { target: undefined } }]
        : [],
    };
  };

  return {
    rule(state, fact) {
      const open = Object.values(state.quests).filter(
        ({ status, processedEventIds }) =>
          status === 'active' && !processedEventIds.includes(fact.eventId),
      );
      if (open.length === 0) return undefined;
      return inOrder<DomainFact>(
        ...open.map((quest): QuestRule => (now) => {
          const def = defOf(quest);
          return def && advance(now, quest, def, fact);
        }),
      )(state, fact);
    },
    modal(state, command) {
      if (command.type === 'Report') return report(state, command.instance);
      return command.type === 'Pin' ? pin(state, command.quest) : undefined;
    },
    lineOf({ quests }, npc) {
      const lines = runningQuests(quests, defs).flatMap(({ quest, def }): QuestLine[] => {
        const { report: end, steps } = def;
        const spoken =
          quest.status === 'ready'
            ? { ...end.lines, [end.npc]: end.node }
            : steps[quest.stepIndex]?.lines;
        const node = spoken?.[npc];
        // A decision is made once, even if the step before it still runs.
        if (node === undefined || quest.choices[node] !== undefined) return [];
        const isAsked = steps.some(({ objectives }) =>
          objectives.some(({ proof }) => proof.kind === 'choice' && proof.node === node),
        );
        return [{ node, quest: quest.id, isDue: node === end.node || isAsked }];
      });
      return lines.find(({ isDue }) => isDue) ?? lines[0];
    },
  };
}

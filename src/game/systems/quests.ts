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
  ballStop,
  boundCats,
  countedObjectives,
  isMet,
  isStepDone,
  isUnderWay,
  openObjectives,
  runningQuests,
  stepsFrom,
} from '../core/quests.ts';
import type {
  GameState,
  NpcState,
  QuestInstance,
  SaveReason,
  TutorialId,
  ZoneId,
} from '../core/state.ts';
import { TUTORIAL_IDS } from '../core/state.ts';
import { inOrder } from './compose.ts';
import { isInRange, isNear } from './interaction.ts';
import { changeBond, changeReputation, gainXp } from './progression.ts';
import type { Change, ModalRule, QuestRule } from './session.ts';

type State = Readonly<GameState>;
type Rule = (state: State, input: undefined) => Change | undefined;

const isLesson = (id: Id): id is TutorialId => (TUTORIAL_IDS as readonly string[]).includes(id);

/** A cat that a running quest needs serves it alone. The others are free. */
export function bindCats(
  npcs: GameState['npcs'],
  quests: GameState['quests'],
  defs: readonly QuestDef[],
): GameState['npcs'] {
  const bound = boundCats(quests, defs);
  const bind = (cat: NpcState): NpcState => {
    const { binding } = cat;
    const part = bound.get(cat.id);
    const isSame = part?.kind === binding?.kind && part?.id === binding?.id;
    // Somebody else has bound it.
    const isOther = binding?.kind === 'companion' && !defs.some(({ id }) => id === binding.id);
    if (isSame || (!part && isOther)) return cat;
    // With a new part it plans its way anew.
    const free = { ...cat };
    delete free.binding;
    delete free.follow;
    return part ? { ...free, binding: part } : free;
  };
  return Object.fromEntries(Object.entries(npcs).map(([id, cat]) => [id, bind(cat)]));
}

const begin = ({ id, steps, binds, isAhead }: QuestDef, tick: number): QuestInstance => ({
  id,
  defId: id,
  status: isAhead ? 'available' : 'active',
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
    facts: opened.map(({ id, isAhead }) => ({
      type: 'questChanged',
      actor: 'world',
      payload: { instanceId: id, status: isAhead ? 'available' : 'active' },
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
    const goals = def.steps.flatMap(({ mode, objectives }) => {
      const needed = objectives.filter(({ isOptional }) => !isOptional);
      // Of several ways one is enough.
      return mode === 'any' ? needed.slice(0, 1) : needed;
    });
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
  /** Zone to which this cat leads the player. */
  leads: (state: State, npc: Id) => ZoneId | undefined;
  /** Where this cat waits for the player, unless it is at its post. */
  station: (state: State, npc: Id) => Id | undefined;
  /** Nothing is left to do in the lesson but to sleep. */
  mayRest: (state: State) => boolean;
}
export interface QuestLine {
  node: Id;
  quest: Id;
  /** The report or a decision. Everything else can wait. */
  isDue: boolean;
}

const PROOFS: readonly Proof['kind'][] = [
  ...(['play', 'visit', 'talk', 'follow', 'choice'] as const),
  ...(['scent', 'crouch', 'catch', 'deposit', 'offer', 'consume', 'drink', 'sleep'] as const),
];
const COUNTS: readonly Objective['count'][] = ['once', 'portions', 'duration', 'hits'];
/** Paws push a ball that is this close, in tiles. Running right past it is enough. */
const NUDGE = 0.9;

/**
 * Quests move on through facts alone. A quest that needs a proof, a way of counting
 * or an effect nobody has built yet stops the game at its start, not in the middle,
 * unless it says itself that it is ahead of its rules.
 */
export function createQuests(
  { quests: defs, pois, sockets }: Pick<ContentPack, 'quests' | 'pois' | 'sockets'>,
  balance: Balance,
): Quests {
  const reach = balance.movement.interactionRange;
  const places = new Map<Id, Place>([...pois, ...sockets].map((place) => [place.id, place]));
  for (const { id, steps, rewards } of defs.filter(({ isAhead }) => !isAhead)) {
    for (const { proof, count } of steps.flatMap(({ objectives }) => objectives)) {
      const isShared = proof.kind === 'deposit' && proof.actor === 'party';
      if (!PROOFS.includes(proof.kind) || isShared) {
        throw new Error(`${id}: no rule for ${proof.kind}`);
      }
      if (!COUNTS.includes(count)) throw new Error(`${id}: no rule for counting ${count}`);
    }
    const effects = steps.flatMap(({ success, objectives }) => [
      ...success,
      ...objectives.flatMap((objective) => objective.success ?? []),
    ]);
    for (const { kind } of [...rewards, ...effects]) {
      if (kind === 'unlock') throw new Error(`${id}: no rule for ${kind}`);
    }
  }
  const defOf = ({ defId }: QuestInstance) => defs.find(({ id }) => id === defId);

  /** The player is where the proof wants them, together with the cat that led the way. */
  const isThere = (state: State, proof: Proof): boolean => {
    const { zone } = state.player.pos;
    if (proof.kind === 'follow') {
      return zone === proof.zone && state.npcs[proof.npc]?.pos.zone === zone;
    }
    if (proof.kind !== 'visit' || zone !== proof.zone) return false;
    const place = proof.socket === undefined ? undefined : places.get(proof.socket);
    return proof.socket === undefined || (place !== undefined && isNear(state, place, reach));
  };

  /** What a fact adds to an objective. Only the player's own deeds count. */
  const gain = (
    state: State,
    quest: QuestInstance,
    def: QuestDef,
    { proof, count }: Objective,
    fact: DomainFact,
  ): number => {
    const { startedTick = 0 } = quest;
    if (proof.kind === 'sleep') return fact.type === 'dayOpened' ? 1 : 0;
    if (fact.actor !== 'player') return 0;
    const portions = (amount: number) => (count === 'portions' ? amount : 1);
    switch (proof.kind) {
      case 'play': {
        // Each way is practised for itself: a jump that lands on it, or paws that run into it.
        if (proof.isJump) return fact.type === 'ballCaught' ? 1 : 0;
        if (fact.type !== 'moved' || state.player.action) return 0;
        const ball = places.get(ballStop(quest, def) ?? '');
        return ball && isNear(state, ball, NUDGE) ? 1 : 0;
      }
      case 'crouch': {
        // Only paws on the ground sneak, not a cat in the middle of its jump.
        const { gait, action } = state.player;
        return fact.type === 'moved' && gait === 'crouch' && !action ? STEP_MS : 0;
      }
      case 'visit':
      case 'follow':
        return (fact.type === 'moved' || fact.type === 'zoneEntered') && isThere(state, proof)
          ? 1
          : 0;
      case 'talk':
        return fact.type === 'npcTalked' && fact.payload.npcId === proof.npc ? 1 : 0;
      case 'scent':
        return fact.type === 'smelled' ? 1 : 0;
      case 'catch': {
        if (fact.type !== 'preyCaught' || !proof.prey.includes(fact.payload.kind)) return 0;
        return portions(fact.payload.portions);
      }
      case 'deposit': {
        const isGift = fact.type === 'handedOver' && !proof.freshSinceStart;
        if (fact.type !== 'preyDeposited' && !isGift) return 0;
        const { destination } = fact.payload;
        const isFresh =
          !proof.freshSinceStart ||
          (fact.type === 'preyDeposited' && fact.payload.caughtAtTick >= startedTick);
        return destination === proof.destination && isFresh ? portions(fact.payload.portions) : 0;
      }
      case 'offer': {
        // Straight from the bag is even better, unless the portion ended up in the pile.
        if (fact.type !== 'mealOffered' && fact.type !== 'handedOver') return 0;
        const npc = fact.type === 'mealOffered' ? fact.payload.npc : fact.payload.destination;
        return proof.npcs.includes(npc) ? 1 : 0;
      }
      case 'consume':
        return fact.type === 'consumed' ? portions(fact.payload.portions) : 0;
      case 'drink':
        return fact.type === 'drank' ? 1 : 0;
      case 'choice': {
        if (fact.type !== 'choiceMade') return 0;
        const { nodeId, choiceId, instanceId } = fact.payload;
        const isAnswer = nodeId === proof.node && choiceId === proof.option;
        return isAnswer && instanceId === quest.id ? 1 : 0;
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

  /** Everything at once: the end, its rewards and whatever begins after it. */
  const finish = (state: State, quest: QuestInstance, def: QuestDef, facts: FactDraft[]) => {
    const { id } = quest;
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
          ...facts,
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
    const effects: Effect[] = [];
    const add = (objective: Objective, amount: number) => {
      if (amount <= 0 || isMet(objective, objectives)) return;
      const { id: objectiveId, target, success = [] } = objective;
      objectives[objectiveId] = Math.min(target, (objectives[objectiveId] ?? 0) + amount);
      if (!isMet(objective, objectives)) return;
      facts.push({ type: 'objectiveMet', actor: 'player', payload: { instanceId, objectiveId } });
      effects.push(...success);
    };

    const choices = { ...quest.choices };
    for (const objective of countedObjectives(quest, def)) {
      const { proof } = objective;
      const amount = gain(state, quest, def, objective, fact);
      if (amount > 0 && proof.kind === 'choice') choices[proof.node] = proof.option;
      add(objective, amount);
    }
    if (Object.keys(objectives).every((id) => objectives[id] === before[id])) return undefined;
    const [from, to] = [ballStop(quest, def), ballStop({ ...quest, objectives }, def)];
    if (from !== undefined && to !== undefined && from !== to) {
      facts.push({ type: 'ballRolled', actor: 'player', payload: { from, to } });
    }

    let { stepIndex, status } = quest;
    let isOver = false;
    const ahead = status === 'active' ? stepsFrom(def, stepIndex) : [];
    for (const [distance, step] of ahead.entries()) {
      if (!isStepDone(step, objectives)) break;
      effects.push(...step.success);
      const next = ahead[distance + 1];
      if (!next) {
        isOver = !def.report;
        if (isOver) break;
        status = 'ready';
        facts.push({ type: 'questChanged', actor: 'player', payload: { instanceId, status } });
        break;
      }
      stepIndex = def.steps.indexOf(next);
      // Whoever already stands there has arrived, but not at the end of a fixed way.
      for (const objective of next.objectives) {
        if (isThere(state, objective.proof)) add(objective, 1);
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
    const quests = { ...state.quests, [instanceId]: moved };
    const isSame = stepIndex === quest.stepIndex && status === quest.status;
    return inOrder<undefined>(
      ({ npcs }) => ({
        patch: { quests, npcs: isSame ? npcs : bindCats(npcs, quests, defs) },
        facts,
      }),
      ...effects.map((effect) => apply(effect, instanceId)),
      (now) => (isOver ? finish(now, moved, def, []) : undefined),
    )(state, undefined);
  };

  const isBeside = ({ player, npcs }: State, id: Id): boolean => {
    const cat = npcs[id];
    return cat !== undefined && isInRange(player.pos, cat, reach);
  };

  const report = (state: State, id: Id): Change | undefined => {
    const quest = state.quests[id];
    const def = quest && defOf(quest);
    const end = def?.report;
    if (quest?.status !== 'ready' || !end || !isBeside(state, end.npc)) return undefined;
    const said = { npcId: end.npc, nodeId: end.node };
    return finish(state, quest, def, [{ type: 'npcTalked', actor: 'player', payload: said }]);
  };

  /** The step for which this cat is bound now. */
  const stepOf = (state: State, npc: Id): Step | undefined => {
    const quest = state.quests[state.npcs[npc]?.binding?.id ?? ''];
    return quest && isUnderWay(quest) ? defOf(quest)?.steps[quest.stepIndex] : undefined;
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
        (quest) => isUnderWay(quest) && !quest.processedEventIds.includes(fact.eventId),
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
            ? end && { ...end.lines, [end.npc]: end.node }
            : steps[quest.stepIndex]?.lines;
        const node = spoken?.[npc];
        // A decision is made once, even if the step before it still runs.
        if (node === undefined || quest.choices[node] !== undefined) return [];
        const isDecision = steps.some(({ objectives }) =>
          objectives.some(({ proof }) => proof.kind === 'choice' && proof.node === node),
        );
        const isOffer = openObjectives(quest, def).some(
          ({ proof }) => proof.kind === 'offer' && proof.npcs.includes(npc),
        );
        const isDue = node === end?.node || isDecision || isOffer;
        return [{ node, quest: quest.id, isDue }];
      });
      return lines.find(({ isDue }) => isDue) ?? lines[0];
    },
    leads(state, npc) {
      const guide = stepOf(state, npc)?.guide;
      return guide?.npc === npc ? guide.zone : undefined;
    },
    station: (state, npc) => stepOf(state, npc)?.stations?.[npc],
    mayRest: ({ quests, tutorial }) => {
      const task = runningQuests(quests, defs).find(({ quest }) => quest.id === tutorial.stage);
      const open = task ? openObjectives(task.quest, task.def) : [];
      return open.some(({ proof }) => proof.kind === 'sleep');
    },
  };
}

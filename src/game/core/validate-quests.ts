import type { ContentPack, Effect, Objective, Proof, QuestDef, Step } from './content.ts';
import type { Id } from './ids.ts';
import { stepsFrom } from './quests.ts';

type Pack = Pick<
  ContentPack,
  | 'quests'
  | 'npcs'
  | 'strangers'
  | 'zones'
  | 'prey'
  | 'pois'
  | 'sockets'
  | 'markers'
  | 'encounters'
  | 'dialogs'
  | 'texts'
>;

/** What each way of counting fits to. Everything else counts once. */
const COUNTED: Readonly<Partial<Record<Objective['count'], readonly Proof['kind'][]>>> = {
  duration: ['crouch'],
  hits: ['play'],
  portions: ['catch', 'deposit', 'consume'],
  distinctTarget: ['mark'],
};

/** Every quest can be begun, followed and finished with what the catalog holds. */
export function validateQuests(pack: Pack, report: (path: string, message: string) => void): void {
  const ids = (entries: readonly { id: Id }[]) => new Set(entries.map(({ id }) => id));
  const known = {
    quest: ids(pack.quests),
    npc: ids([...pack.npcs, ...pack.strangers]),
    zone: ids(pack.zones),
    prey: ids(pack.prey),
    socket: ids([...pack.pois, ...pack.sockets]),
    marker: ids(pack.markers),
    encounter: ids(pack.encounters),
  };
  const reference = (path: string, family: keyof typeof known, ...wanted: readonly Id[]) => {
    for (const id of wanted) if (!known[family].has(id)) report(path, `unknown ${family} ${id}`);
  };
  const text = (path: string, key: string | undefined) => {
    if (key !== undefined && !Object.hasOwn(pack.texts, key)) report(path, `missing text ${key}`);
  };
  const positive = (path: string, value: number) => {
    if (!Number.isInteger(value) || value <= 0) report(path, `invalid number ${value}`);
  };
  const unique = (path: string, list: readonly Id[]) => {
    list.forEach((id, index) => {
      if (list.indexOf(id) !== index) report(`${path}:${id}`, 'duplicate ID');
    });
  };

  for (const { id, npc, socket, node, outcomes } of pack.encounters) {
    const path = `encounter:${id}`;
    reference(path, 'npc', npc);
    reference(path, 'socket', socket);
    const options = pack.dialogs.find((dialog) => dialog.id === node)?.options;
    if (!options) report(path, `${node} asks nothing`);
    const answers = Object.values(outcomes).flat();
    if (answers.length === 0) report(path, 'never ends');
    for (const answer of answers) {
      const option = options?.find((one) => one.id === answer);
      if (!option || option.closedKey !== undefined) report(path, `nobody can answer ${answer}`);
    }
  }
  unique(
    'encounter',
    pack.encounters.map(({ id }) => id),
  );

  const checkProof = (path: string, proof: Proof, { guide }: Step) => {
    switch (proof.kind) {
      case 'crouch':
        positive(path, proof.activeMs);
        break;
      case 'visit':
        reference(path, 'zone', proof.zone);
        if (proof.socket !== undefined) reference(path, 'socket', proof.socket);
        break;
      case 'talk':
        reference(path, 'npc', proof.npc);
        break;
      case 'follow':
        reference(path, 'npc', proof.npc);
        reference(path, 'zone', proof.zone);
        if (guide?.npc !== proof.npc || guide.zone !== proof.zone) {
          report(path, 'nobody leads the way');
        }
        break;
      case 'catch':
        if (proof.prey.length === 0) report(path, 'no prey listed');
        reference(path, 'prey', ...proof.prey);
        break;
      case 'deposit':
        reference(path, 'socket', proof.destination);
        break;
      case 'offer':
        if (proof.npcs.length === 0) report(path, 'no cat listed');
        reference(path, 'npc', ...proof.npcs);
        break;
      case 'mark':
        if (proof.allowed.length === 0) report(path, 'no marker listed');
        reference(path, 'marker', ...proof.allowed);
        break;
      case 'inspect':
        reference(path, 'socket', proof.socket);
        if (proof.scentMs !== 0) positive(path, proof.scentMs);
        break;
      case 'encounter': {
        reference(path, 'encounter', proof.encounter);
        const met = pack.encounters.find(({ id }) => id === proof.encounter);
        if (met && !(met.outcomes[proof.outcome]?.length ?? 0)) {
          report(path, `never ends ${proof.outcome}`);
        }
        break;
      }
      case 'play':
      case 'choice':
      case 'scent':
      case 'consume':
      case 'drink':
      case 'sleep':
        break;
    }
  };
  const checkEffect = (path: string, effect: Effect) => {
    if (effect.kind === 'bond') reference(path, 'npc', effect.npc);
    if (effect.kind === 'unlock') reference(path, 'quest', effect.quest);
    if ('amount' in effect) positive(path, effect.amount);
  };

  const checkObjective = (path: string, objective: Objective, step: Step) => {
    const { labelKey, target, proof, count } = objective;
    text(path, labelKey);
    positive(path, target);
    checkProof(path, proof, step);
    if ('activeMs' in proof && (count !== 'duration' || proof.activeMs !== target)) {
      report(path, 'does not measure its time');
    }
    const kinds = COUNTED[count];
    if (kinds && !kinds.includes(proof.kind)) report(path, `cannot count ${count}`);
    if (count === 'once' && target !== 1) report(path, 'counts only once');
    if (proof.kind === 'mark' && target > new Set(proof.allowed).size) {
      report(path, 'more than there are');
    }
    for (const effect of objective.success ?? []) checkEffect(path, effect);
  };

  const checkSteps = ({ steps, binds }: QuestDef, path: string) => {
    unique(
      `${path}/step`,
      steps.map(({ id }) => id),
    );
    if (steps.length === 0) report(path, 'no steps');
    // Progress is kept by objective for the whole quest.
    unique(
      `${path}/objective`,
      steps.flatMap(({ objectives }) => objectives).map(({ id }) => id),
    );
    const isBound = (at: string, cat: Id) => {
      if (!Object.values(binds).includes(cat)) report(at, `${cat} is not bound`);
    };
    for (const step of steps) {
      const { id, objectives, mode, guide, stations = {}, companions = [] } = step;
      const at = `${path}/${id}`;
      text(at, step.hintKey);
      text(at, step.touchHintKey);
      text(at, step.holdHintKey);
      text(at, step.touchHoldHintKey);
      if (!objectives.some(({ isOptional }) => !isOptional)) report(at, 'no objectives');
      if (mode !== 'all' && objectives.some(({ isOptional }) => isOptional)) {
        report(at, 'optional only where everything counts');
      }
      for (const objective of objectives) {
        checkObjective(`${at}/${objective.id}`, objective, step);
      }
      if (guide) {
        isBound(at, guide.npc);
        reference(at, 'zone', guide.zone);
      }
      for (const cat of companions) isBound(at, cat);
      for (const [cat, socket] of Object.entries(stations)) {
        isBound(at, cat);
        reference(at, 'socket', socket);
      }
      for (const effect of step.success) checkEffect(at, effect);
      const { next, endsWith } = step;
      if (next !== undefined && !steps.some((other) => other.id === next)) {
        report(at, `unknown step ${next}`);
      }
      const end = stepsFrom({ steps }, steps.indexOf(step))
        .slice(1)
        .flatMap((later) => later.objectives)
        .find((objective) => objective.id === endsWith);
      if (endsWith !== undefined && (end?.target !== 1 || end.since !== 'questStart')) {
        report(at, `${endsWith} cannot end it early`);
      }
    }

    const reached = new Set<Id>();
    let step = steps[0];
    while (step) {
      if (reached.has(step.id)) {
        report(path, `steps repeat at ${step.id}`);
        break;
      }
      reached.add(step.id);
      const { next } = step;
      step = steps.find(({ id }) => id === next);
    }
    for (const { id } of steps) if (!reached.has(id)) report(`${path}/${id}`, 'unreachable step');
  };

  /** Prey of a quest walks through one zone in which it lives. */
  const checkPrey = ({ prey, steps }: QuestDef, path: string) => {
    if (!prey) return;
    reference(path, 'prey', prey.kind);
    reference(path, 'socket', ...prey.way);
    const places = pack.sockets.filter(({ id }) => prey.way.includes(id));
    const homes = new Set(places.map(({ zone }) => zone));
    if (prey.way.length < 2 || homes.size > 1) report(path, 'prey needs a round in one zone');
    const habitats = pack.prey.find(({ id }) => id === prey.kind)?.habitats ?? [];
    for (const zone of homes) {
      if (!habitats.includes(zone)) report(path, `no ${prey.kind} lives in ${zone}`);
    }
    const uses: readonly Proof['kind'][] = ['scent', 'catch', 'deposit', 'offer', 'consume'];
    const isNeeded = steps.some(({ objectives }) =>
      objectives.some(({ proof }) => uses.includes(proof.kind)),
    );
    if (!isNeeded) report(path, 'nobody needs its prey');
  };

  /** The ball has a place for every hit and one where it stays, all in one zone. */
  const checkBall = ({ ball = [], steps }: QuestDef, path: string) => {
    reference(path, 'socket', ...ball);
    const homes = pack.sockets.filter(({ id }) => ball.includes(id)).map(({ zone }) => zone);
    if (new Set(homes).size > 1) report(path, 'its ball leaves the zone');
    const hits = steps
      .flatMap(({ objectives }) => objectives)
      .filter(({ proof }) => proof.kind === 'play')
      .map(({ target }) => target);
    const needed = hits.length === 0 ? 0 : hits.reduce((sum, target) => sum + target, 1);
    if (ball.length !== needed) report(path, `its ball needs ${needed} places`);
  };

  for (const quest of pack.quests) {
    const path = `quest:${quest.id}`;
    text(path, quest.titleKey);
    reference(path, 'npc', quest.giver, ...Object.values(quest.binds));
    reference(path, 'quest', ...quest.requires);
    const { report: end } = quest;
    if (end) {
      // A cat that nothing binds could be away when the player comes to report.
      if (!Object.values(quest.binds).includes(end.npc)) report(path, 'nobody waits');
      text(path, end.hintKey);
      text(path, end.labelKey);
    }
    for (const effect of quest.rewards) checkEffect(path, effect);
    checkSteps(quest, path);
    checkPrey(quest, path);
    checkBall(quest, path);
    for (const id of quest.isAhead ? [] : quest.requires) {
      if (pack.quests.some((other) => other.id === id && other.isAhead)) {
        report(path, `${id} cannot be finished yet`);
      }
    }
  }
  unique(
    'quest',
    pack.quests.map(({ id }) => id),
  );

  const settled = new Set<Id>();
  const visit = (id: Id, trail: readonly Id[]) => {
    if (settled.has(id)) return;
    if (trail.includes(id)) {
      report(`quest:${id}`, 'requires itself');
      return;
    }
    for (const next of pack.quests.find((quest) => quest.id === id)?.requires ?? []) {
      visit(next, [...trail, id]);
    }
    settled.add(id);
  };
  for (const { id } of pack.quests) visit(id, []);
}

import type { ContentPack, Effect, Objective, Place, Proof, QuestDef } from './content.ts';
import { HABITS } from './content.ts';
import { isAppearance, isCoatVisible } from './creator.ts';
import { HERBS, PREY_KINDS, ZONE_IDS } from './state.ts';
import { validateTalk } from './validate-talk.ts';

/** Lists every broken reference or value. An empty list means the pack is usable. */
export function validateContent(pack: ContentPack): string[] {
  const problems: string[] = [];
  const report = (path: string, message: string) => problems.push(`${path}: ${message}`);

  const unique = (family: string, ids: readonly string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) report(`${family}:${id}`, 'duplicate ID');
      seen.add(id);
    }
    return seen;
  };
  const zones = unique(
    'zone',
    pack.zones.map(({ id }) => id),
  );
  const prey = unique(
    'prey',
    pack.prey.map(({ id }) => id),
  );
  const npcs = unique(
    'npc',
    pack.npcs.map(({ id }) => id),
  );
  const quests = unique(
    'quest',
    pack.quests.map(({ id }) => id),
  );
  const idsOf = (places: readonly Place[]) => places.map(({ id }) => id);
  const sockets = unique('socket', idsOf([...pack.pois, ...pack.sockets]));
  const markers = unique('marker', idsOf(pack.markers));
  unique('herbSpot', idsOf(pack.herbSpots));
  unique('spawn', idsOf(pack.spawns));
  unique(
    'portal',
    pack.portals.map(({ id }) => id),
  );
  const encounters = unique('encounter', pack.encounters);

  const reference = (path: string, family: string, known: Set<string>, id: string) => {
    if (!known.has(id)) report(path, `unknown ${family} ${id}`);
  };
  const text = (path: string, key: string) => {
    if (!Object.hasOwn(pack.texts, key)) report(path, `missing text ${key}`);
  };
  const positive = (path: string, value: number, integer = false) => {
    if (!Number.isFinite(value) || value <= 0 || (integer && !Number.isInteger(value))) {
      report(path, `invalid number ${value}`);
    }
  };

  for (const [key, value] of Object.entries(pack.texts)) {
    if (value.trim() === '' || /[<>]|TODO/.test(value)) report(`text:${key}`, 'unusable text');
  }

  for (const id of ZONE_IDS) reference('zones', 'zone', zones, id);
  for (const zone of pack.zones) {
    const path = `zone:${zone.id}`;
    text(path, zone.labelKey);
    positive(path, zone.width, true);
    positive(path, zone.height, true);
    if (!Number.isInteger(zone.preyCap) || zone.preyCap < 0) report(path, 'invalid prey cap');
    unique(`${path}/edge`, zone.edges);
    for (const edge of zone.edges) {
      const target = pack.zones.find(({ id }) => id === edge);
      if (!target) report(path, `unknown zone ${edge}`);
      else if (edge === zone.id || !target.edges.includes(zone.id)) {
        report(path, `edge to ${edge} is not mutual`);
      }
    }
  }

  for (const { id, zone, to } of pack.portals) {
    const path = `portal:${id}`;
    reference(path, 'zone', zones, zone);
    const target = pack.portals.find((portal) => portal.id === to);
    if (target?.to !== id) report(path, `${to} does not lead back`);
  }
  for (const family of ['pois', 'sockets', 'markers', 'herbSpots', 'spawns'] as const) {
    for (const { id, zone } of pack[family]) reference(`${family}:${id}`, 'zone', zones, zone);
  }
  for (const { id, labelKey, textKey } of pack.pois) {
    text(`poi:${id}`, labelKey);
    text(`poi:${id}`, textKey);
  }

  for (const id of PREY_KINDS) reference('prey', 'prey', prey, id);
  for (const def of pack.prey) {
    const path = `prey:${def.id}`;
    text(path, def.labelKey);
    positive(path, def.portions, true);
    positive(path, def.radius);
    positive(path, def.fleeSpeed);
    if (def.habitats.length === 0) report(path, 'no habitat');
    for (const habitat of def.habitats) {
      reference(path, 'zone', zones, habitat);
      if (pack.zones.some(({ id, preyCap }) => id === habitat && preyCap === 0)) {
        report(path, `habitat ${habitat} holds no prey`);
      }
    }
  }

  for (const herb of HERBS) text('herb', `herb.${herb}`);

  for (const { id, nameKey, roleKey, mentorOf, nest, post, habit, look, seat } of pack.npcs) {
    const path = `npc:${id}`;
    text(path, nameKey);
    text(path, roleKey);
    for (const pupil of mentorOf) if (pupil !== 'player') reference(path, 'npc', npcs, pupil);
    const home = pack.sockets.find((socket) => socket.id === nest && socket.tag === 'sleep');
    if (!home) report(path, `no nest ${nest}`);
    for (const spot of seat === undefined ? [post] : [post, seat]) {
      const place = pack.sockets.find((socket) => socket.id === spot);
      if (!place) report(path, `no place ${spot}`);
      else if (home && place.zone !== home.zone) report(path, `${spot} lies outside the camp`);
    }
    if (!HABITS.includes(habit)) report(path, `unknown habit ${habit}`);
    if (!isAppearance(look) || !isCoatVisible(look)) report(path, 'coat cannot be drawn');
  }
  for (const spot of ['nest', 'post', 'seat'] as const) {
    unique(
      spot,
      pack.npcs.flatMap((npc) => npc[spot] ?? []),
    );
  }
  unique(
    'achievement',
    pack.achievements.map(({ id }) => id),
  );
  for (const { id, titleKey, textKey } of pack.achievements) {
    text(`achievement:${id}`, titleKey);
    text(`achievement:${id}`, textKey);
  }
  validateTalk(pack, report);

  const checkProof = (path: string, proof: Proof) => {
    switch (proof.kind) {
      case 'move':
      case 'crouch':
        positive(path, proof.activeMs, true);
        break;
      case 'visit':
        reference(path, 'zone', zones, proof.zone);
        if (proof.socket !== undefined) reference(path, 'socket', sockets, proof.socket);
        break;
      case 'talk':
        reference(path, 'npc', npcs, proof.npc);
        break;
      case 'follow':
        reference(path, 'npc', npcs, proof.npc);
        reference(path, 'zone', zones, proof.zone);
        break;
      case 'catch':
        if (proof.prey.length === 0) report(path, 'no prey listed');
        for (const id of proof.prey) reference(path, 'prey', prey, id);
        break;
      case 'deposit':
        reference(path, 'socket', sockets, proof.destination);
        break;
      case 'mark':
        if (proof.allowed.length === 0) report(path, 'no marker listed');
        for (const id of proof.allowed) reference(path, 'marker', markers, id);
        break;
      case 'inspect':
        reference(path, 'socket', sockets, proof.socket);
        if (proof.scentMs !== 0) positive(path, proof.scentMs, true);
        break;
      case 'encounter':
        reference(path, 'encounter', encounters, proof.encounter);
        break;
      case 'choice':
      case 'scent':
      case 'consume':
      case 'sleep':
        break;
    }
  };
  const checkEffect = (path: string, effect: Effect) => {
    if (effect.kind === 'bond') reference(path, 'npc', npcs, effect.npc);
    if (effect.kind === 'unlock') reference(path, 'quest', quests, effect.quest);
    if ('amount' in effect) positive(path, effect.amount, true);
  };

  const checkObjective = (path: string, { labelKey, target, proof, count }: Objective) => {
    text(path, labelKey);
    positive(path, target, true);
    checkProof(path, proof);
    const isTimed = 'activeMs' in proof;
    if (isTimed !== (count === 'duration') || (isTimed && proof.activeMs !== target)) {
      report(path, 'does not measure its time');
    }
    if (count === 'once' && target !== 1) report(path, 'counts only once');
  };

  const checkSteps = (quest: QuestDef, path: string) => {
    const ids = unique(
      `${path}/step`,
      quest.steps.map(({ id }) => id),
    );
    if (quest.steps.length === 0) report(path, 'no steps');
    // Progress is kept by objective for the whole quest.
    unique(
      `${path}/objective`,
      quest.steps.flatMap(({ objectives }) => objectives).map(({ id }) => id),
    );
    for (const step of quest.steps) {
      const at = `${path}/${step.id}`;
      text(at, step.hintKey);
      if (step.touchHintKey !== undefined) text(at, step.touchHintKey);
      if (step.objectives.length === 0) report(at, 'no objectives');
      for (const objective of step.objectives) checkObjective(`${at}/${objective.id}`, objective);
      for (const effect of step.success) checkEffect(at, effect);
      if (step.next !== undefined) reference(at, 'step', ids, step.next);
    }

    const reached = new Set<string>();
    let step = quest.steps[0];
    while (step) {
      if (reached.has(step.id)) {
        report(path, `steps repeat at ${step.id}`);
        break;
      }
      reached.add(step.id);
      const { next } = step;
      step = quest.steps.find(({ id }) => id === next);
    }
    for (const id of ids) if (!reached.has(id)) report(`${path}/${id}`, 'unreachable step');
  };
  for (const quest of pack.quests) {
    const path = `quest:${quest.id}`;
    text(path, quest.titleKey);
    reference(path, 'npc', npcs, quest.giver);
    for (const id of quest.requires) reference(path, 'quest', quests, id);
    for (const id of Object.values(quest.binds)) reference(path, 'npc', npcs, id);
    // A cat that nothing binds could be away when the player comes to report.
    if (!Object.values(quest.binds).includes(quest.report.npc)) report(path, 'nobody waits');
    text(path, quest.report.hintKey);
    text(path, quest.report.labelKey);
    for (const effect of quest.rewards) checkEffect(path, effect);
    checkSteps(quest, path);
  }

  const settled = new Set<string>();
  const visit = (id: string, trail: readonly string[]) => {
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

  return problems;
}

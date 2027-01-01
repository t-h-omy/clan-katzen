import type { ContentPack, Place } from './content.ts';
import { HABITS } from './content.ts';
import { isAppearance, isCoatVisible } from './creator.ts';
import { HERBS, PREY_KINDS, ZONE_IDS } from './state.ts';
import { validateQuests } from './validate-quests.ts';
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
  // Both kinds of cats speak and are drawn, so they share their IDs.
  const npcs = unique(
    'npc',
    [...pack.npcs, ...pack.strangers].map(({ id }) => id),
  );
  const idsOf = (places: readonly Place[]) => places.map(({ id }) => id);
  unique('socket', idsOf([...pack.pois, ...pack.sockets]));
  unique('marker', idsOf(pack.markers));
  unique('herbSpot', idsOf(pack.herbSpots));
  unique('spawn', idsOf(pack.spawns));
  unique(
    'portal',
    pack.portals.map(({ id }) => id),
  );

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

  for (const { id, nameKey, roleKey, look, clan } of [...pack.npcs, ...pack.strangers]) {
    const path = `npc:${id}`;
    text(path, nameKey);
    text(path, roleKey);
    if (!isAppearance(look) || !isCoatVisible(look)) report(path, 'coat cannot be drawn');
    const isStranger = pack.strangers.some((cat) => cat.id === id);
    if ((clan === 'thunder') === isStranger) report(path, 'listed with the wrong cats');
  }
  for (const { id, mentorOf, nest, post, habit, seat } of pack.npcs) {
    const path = `npc:${id}`;
    for (const pupil of mentorOf) if (pupil !== 'player') reference(path, 'npc', npcs, pupil);
    const home = pack.sockets.find((socket) => socket.id === nest && socket.tag === 'sleep');
    if (!home) report(path, `no nest ${nest}`);
    for (const spot of seat === undefined ? [post] : [post, seat]) {
      const place = pack.sockets.find((socket) => socket.id === spot);
      if (!place) report(path, `no place ${spot}`);
      else if (home && place.zone !== home.zone) report(path, `${spot} lies outside the camp`);
    }
    if (!HABITS.includes(habit)) report(path, `unknown habit ${habit}`);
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
  validateQuests(pack, report);

  return problems;
}

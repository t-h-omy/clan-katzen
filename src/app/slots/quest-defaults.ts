import { balance } from '../../game/balance/config.ts';
import { content } from '../../game/content/index.ts';
import type { GameState } from '../../game/core/state.ts';
import type { RawEnvelope } from '../../game/persistence/codec.ts';
import type { Json, JsonObject } from '../../game/persistence/json.ts';
import { startBond } from '../../game/systems/clan.ts';
import { createMarkers } from '../../game/systems/new-game.ts';
import { joinLessons } from '../../game/systems/quests.ts';
import { isRecord } from './creation-defaults.ts';

const NEW_IN_CAT = ['relationship', 'bondToday', 'talksToday', 'binding'];

const withBond = (id: string, cat: Json): Json => {
  const def = content.npcs.find((npc) => npc.id === id);
  if (!def || !isRecord(cat)) return cat;
  return { ...cat, relationship: startBond(def, balance), bondToday: 0, talksToday: 0 };
};

/**
 * Builds before K10 knew no quests, no borders and no bonds. Such a game gets all
 * of them as they were on its first morning, so the training can begin.
 */
export function questDefaults({ schemaVersion, gameVersion, payload }: RawEnvelope): JsonObject {
  if (schemaVersion !== 1 || gameVersion !== '0.1.0') return payload;
  const { quests, markers, npcs, schedule, tutorial, world, chronicle } = payload;
  if (!isRecord(quests) || !isRecord(markers) || !isRecord(npcs)) return payload;
  if (!isRecord(schedule) || !isRecord(tutorial) || !isRecord(world)) return payload;
  const daily = schedule['daily'];
  // All fields appeared together. A partial set is a damaged current save.
  if (
    Object.keys(quests).length > 0 ||
    Object.keys(markers).length > 0 ||
    'pinnedQuest' in world ||
    (isRecord(daily) && 'helped' in daily) ||
    (isRecord(chronicle) && 'achievements' in chronicle) ||
    Object.values(npcs).some((cat) => isRecord(cat) && NEW_IN_CAT.some((key) => key in cat))
  )
    return payload;

  const filled = {
    ...payload,
    markers: createMarkers(content, balance),
    npcs: Object.fromEntries(Object.entries(npcs).map(([id, cat]) => [id, withBond(id, cat)])),
    schedule: { ...schedule, ...(isRecord(daily) && { daily: { ...daily, helped: 0 } }) },
    ...(isRecord(chronicle) && { chronicle: { ...chronicle, achievements: [] } }),
  };
  const lessons = joinLessons(filled as unknown as GameState, content.quests);
  return { ...filled, ...lessons } as unknown as JsonObject;
}

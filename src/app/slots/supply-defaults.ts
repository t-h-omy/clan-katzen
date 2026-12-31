import { balance } from '../../game/balance/config.ts';
import { content } from '../../game/content/index.ts';
import type { StateRules } from '../../game/core/check-state.ts';
import { checkState } from '../../game/core/check-state.ts';
import { openLedger } from '../../game/core/ledger.ts';
import type { GameState } from '../../game/core/state.ts';
import type { RawEnvelope } from '../../game/persistence/codec.ts';
import type { Json, JsonObject } from '../../game/persistence/json.ts';
import { createCats } from '../../game/systems/clan.ts';
import { bindCats } from '../../game/systems/quests.ts';
import { withSupply } from '../rules.ts';
import { isRecord } from './creation-defaults.ts';

const NEW_IN_SCHEDULE = ['departures', 'needs', 'daily', 'emergencyDay', 'lastRationDay'];
const mapValues = (record: JsonObject, change: (value: Json) => Json): JsonObject =>
  Object.fromEntries(Object.entries(record).map(([key, value]) => [key, change(value)]));
const numberOf = (owner: Json, key: string, otherwise: number): number => {
  const value = isRecord(owner) ? owner[key] : undefined;
  return typeof value === 'number' ? value : otherwise;
};

/**
 * Builds before K09 saved a camp without cats, meals and hunts, and its prey
 * never spoiled. Such a game gets all of it as if today had begun that way.
 */
export function supplyDefaults(
  { schemaVersion, gameVersion, payload }: RawEnvelope,
  rules: StateRules,
): JsonObject {
  if (schemaVersion !== 1 || gameVersion !== '0.1.0') return payload;
  const { npcs, schedule, world, freshKill } = payload;
  if (!isRecord(npcs) || !isRecord(schedule) || !isRecord(world)) return payload;
  const { zones } = world;
  if (!isRecord(zones) || !Array.isArray(freshKill)) return payload;
  // All fields appeared together. A partial set is a damaged current save.
  if (
    Object.keys(npcs).length > 0 ||
    'chronicle' in payload ||
    NEW_IN_SCHEDULE.some((key) => key in schedule) ||
    Object.values(zones).some((zone) => isRecord(zone) && 'spots' in zone)
  )
    return payload;

  // Everything old is checked first, together with neutral values for the rest.
  const tick = numberOf(payload, 'tick', 0);
  const pile = freshKill.filter((item) => numberOf(item, 'spoilAtTick', Infinity) > tick);
  const portions = pile.reduce<number>(
    (sum, item) => sum + numberOf(item, 'remainingPortions', 0),
    0,
  );
  // Earlier defaults have already added the quests that some of the cats wait for.
  const quests = payload['quests'] as unknown as GameState['quests'];
  const neutral = {
    ...payload,
    npcs: bindCats(createCats(content, balance), quests, content.quests),
    freshKill: pile,
    world: {
      ...world,
      zones: mapValues(zones, (zone) => (isRecord(zone) ? { ...zone, spots: [] } : zone)),
    },
    schedule: {
      ...schedule,
      departures: [],
      needs: Object.fromEntries(rules.clanIds.map((id) => [id, {}])),
      daily: openLedger(portions, 0),
    },
    chronicle: { reports: [], achievements: [] },
  };
  const checked = checkState(neutral, rules);
  return (checked.ok ? withSupply(checked.state) : neutral) as unknown as JsonObject;
}

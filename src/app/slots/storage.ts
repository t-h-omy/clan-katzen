import { balance } from '../../game/balance/config.ts';
import { content } from '../../game/content/index.ts';
import { checkState } from '../../game/core/check-state.ts';
import { memoryBackend } from '../../game/persistence/backend.ts';
import type { Codec } from '../../game/persistence/codec.ts';
import { createCodec } from '../../game/persistence/codec.ts';
import { indexedDbBackend } from '../../game/persistence/indexed-db.ts';
import type { SlotStore } from '../../game/persistence/slot-store.ts';
import { createSlotStore } from '../../game/persistence/slot-store.ts';
import { recoverPositions } from '../../game/world/recover.ts';
import { stateRules } from '../../game/systems/new-game.ts';
import { randomId } from '../random.ts';
import { world } from '../rules.ts';
import { GAME_VERSION } from '../version.ts';
import { creationDefaults } from './creation-defaults.ts';
import { huntDefaults } from './hunt-defaults.ts';
import { playDefaults } from './play-defaults.ts';
import { questDefaults } from './quest-defaults.ts';
import { supplyDefaults } from './supply-defaults.ts';

export const SCHEMA_VERSION = 1;

function gameCodec(): Codec {
  const rules = stateRules(balance, content);
  return createCodec({
    schemaVersion: SCHEMA_VERSION,
    gameVersion: GAME_VERSION,
    migrations: [],
    // Oldest first. The last ones check everything before they feed the clan.
    readDefaults: (save) => {
      const steps = [creationDefaults, questDefaults, huntDefaults, playDefaults];
      const payload = steps.reduce((now, fill) => fill({ ...save, payload: now }), save.payload);
      return supplyDefaults({ ...save, payload }, rules);
    },
    check: (payload) => checkState(payload, rules),
    settle: (state) => recoverPositions(state, world, content.markers, balance.movement.radius),
    newId: randomId,
    now: () => new Date(),
  });
}

/**
 * Undefined when the browser denies storage. The player then decides about guest
 * mode. It is never entered silently.
 */
export async function openDurableStore(
  findFactory: () => IDBFactory | undefined = () => globalThis.indexedDB,
): Promise<SlotStore | undefined> {
  try {
    // Reading the property alone may throw when storage is blocked.
    const factory = findFactory();
    if (!factory) return undefined;
    const backend = indexedDbBackend({ factory });
    await backend.readLastSlot();
    return createSlotStore(backend, gameCodec());
  } catch {
    return undefined;
  }
}

/** Same rules as durable storage, but lost when the page closes. */
export function openGuestStore(): SlotStore {
  return createSlotStore(memoryBackend(), gameCodec());
}

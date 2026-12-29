import { checkState } from '../../src/game/core/check-state.ts';
import type { SaveEnvelope } from '../../src/game/core/save.ts';
import type { GameState } from '../../src/game/core/state.ts';
import type { CodecOptions, Migration } from '../../src/game/persistence/codec.ts';
import { createCodec, digest } from '../../src/game/persistence/codec.ts';
import type { JsonObject } from '../../src/game/persistence/json.ts';
import { rulesForState, sliceGame } from './game.ts';

export const encodeText = (text: string) => new TextEncoder().encode(text);
export const toObject = (bytes: Uint8Array) =>
  JSON.parse(new TextDecoder().decode(bytes)) as SaveEnvelope;

/** IDs `save-1`, `save-2`, one second apart. */
export function codecFixture(changes: Partial<CodecOptions> = {}) {
  let count = 0;
  return createCodec({
    schemaVersion: 1,
    gameVersion: '0.0.0-test',
    migrations: [],
    check: (payload) => checkState(payload, rulesForState),
    settle: (state) => ({ state, corrections: [], problems: [] }),
    newId: () => `save-${(count += 1)}`,
    now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, count)),
    ...changes,
  });
}

/** Changes a payload and signs it again, so only the state itself is wrong. */
export async function resign(bytes: Uint8Array, change: (state: GameState) => void) {
  const envelope = toObject(bytes);
  change(envelope.payload);
  envelope.sha256 = await digest(envelope.payload);
  return encodeText(JSON.stringify(envelope));
}

/** Synthetic schema 3. Schema 1 had no address, schema 2 no combat assist. */
export function legacyCodec(secondStep: 'works' | 'invalid' | 'throws' = 'works') {
  const migrations: Migration[] = [
    {
      from: 1,
      migrate: (payload) => ({
        ...payload,
        version: 2,
        player: { address: 'neutral', ...(payload['player'] as JsonObject) },
      }),
      check: ({ player }) => ('address' in (player as JsonObject) ? [] : ['address']),
    },
    {
      from: 2,
      migrate: (payload) => {
        if (secondStep === 'throws') throw new Error('synthetic');
        const settings = payload['settings'] as JsonObject;
        return { ...payload, version: 3, settings: { combatAssist: false, ...settings } };
      },
      check: () => (secondStep === 'invalid' ? ['synthetic'] : []),
    },
  ];
  return codecFixture({
    schemaVersion: 3,
    migrations,
    check: (payload) => {
      const { version, ...rest } = payload as { version: number };
      if (version !== 3) return { ok: false, problems: ['version'] };
      const result = checkState({ ...rest, version: 1 }, rulesForState);
      return result.ok ? { ok: true, state: payload as GameState } : result;
    },
  });
}

export async function legacySave() {
  const encoded = await codecFixture().encode({
    slotId: '1',
    parentSaveId: null,
    payload: sliceGame(),
  });
  if (!encoded.ok) throw new Error('fixture');
  return resign(encoded.bytes, (state) => {
    delete (state.player as Partial<GameState['player']>).address;
    delete (state.settings as Partial<GameState['settings']>).combatAssist;
  });
}
export const legacyState = (): GameState => ({ ...sliceGame(), version: 3 as unknown as 1 });

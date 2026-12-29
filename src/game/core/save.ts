import type { GameState, SaveReason } from './state.ts';
import { SAVE_REASONS } from './state.ts';

export const SLOT_IDS = ['1', '2', '3'] as const;
export type SlotId = (typeof SLOT_IDS)[number];

/** Wire format of exports and stored generations. */
export interface SaveEnvelope {
  schemaVersion: number;
  gameVersion: string;
  slotId: SlotId;
  saveId: string;
  parentSaveId: string | null;
  /** UTC, `YYYY-MM-DDTHH:mm:ss.sssZ`. */
  createdAt: string;
  reason: SaveReason;
  payload: GameState;
  /** Over the canonical payload. Detects damage, proves no authorship. */
  sha256: string;
}

export type SaveProblem =
  'tooLarge' | 'malformed' | 'newerSchema' | 'olderSchema' | 'badChecksum' | 'invalidState';

export type StorageProblem = 'conflict' | 'quota' | 'blocked' | 'unavailable' | 'aborted';

/** Listed once each, in the fixed order. */
export function orderReasons(reasons: readonly SaveReason[]): SaveReason[] {
  return SAVE_REASONS.filter((reason) => reasons.includes(reason));
}

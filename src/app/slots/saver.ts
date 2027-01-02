import type { SlotId } from '../../game/core/save.ts';
import { orderReasons } from '../../game/core/save.ts';
import type { Session } from '../../game/core/session.ts';
import type { SaveReason } from '../../game/core/state.ts';
import type { ExportResult, SlotStore, StoreProblem } from '../../game/persistence/slot-store.ts';

export type SaverStatus =
  | { kind: 'idle' }
  /** Requested, but the game is not at a safe point yet. */
  | { kind: 'pending' }
  | { kind: 'saving' }
  | { kind: 'saved' }
  /** Stays until a save succeeds. `held` means the game waits for it. */
  | { kind: 'unsaved'; problem: StoreProblem; held: boolean };

export interface SaverOptions {
  store: SlotStore;
  session: Session;
  slotId: SlotId;
  /** Revision of the loaded or created save. */
  revision: number;
  onChange?: () => void;
}
export interface Saver {
  readonly status: SaverStatus;
  /** Of the save that this game has loaded or written last. */
  readonly revision: number;
  /** Requested but not yet written, including those of a failed save. */
  readonly reasons: readonly SaveReason[];
  /** Collects reasons until the next flush. */
  request(...reasons: SaveReason[]): void;
  /**
   * Writes the collected reasons. Call at a stable, safe boundary. After a failed
   * `mandatory` save the game stays held until `flush` succeeds or the session ends.
   */
  flush(mandatory?: boolean): Promise<boolean>;
  emergencyExport(): Promise<ExportResult>;
  /** Ends the saver with its session. Late results are ignored. */
  retire(): void;
}

export function createSaver({ store, session, slotId, ...options }: SaverOptions): Saver {
  let { revision } = options;
  let status: SaverStatus = { kind: 'idle' };
  let pending: SaveReason[] = [];
  let retired = false;
  let last: Promise<boolean> = Promise.resolve(true);
  /** Capture of a failed mandatory save. The session still waits for it. */
  let held: { operation: number; reasons: SaveReason[] } | undefined;

  const show = (next: SaverStatus) => {
    status = next;
    options.onChange?.();
  };
  const settle = (operation: number, committed: boolean) =>
    session.settleWrite({ generation: session.generation, operation, committed });
  // A queued request must never outlive a fatal hit or starvation step.
  const unsubscribe = session.subscribe(() => {
    if (!session.view().dead) return;
    retired = true;
    pending = [];
    unsubscribe();
    show({ kind: 'idle' });
  });

  const save = async (mandatory: boolean): Promise<boolean> => {
    if (held) {
      // Nothing has moved since, so the same boundary is captured again.
      settle(held.operation, false);
      pending = orderReasons([...held.reasons, ...pending]);
      mandatory = true;
      held = undefined;
    }
    if (pending.length === 0) return true;
    const reasons = pending;
    const capture = session.capture(reasons);
    if (!capture.ok) return false;
    pending = [];
    show({ kind: 'saving' });
    const result = await store.commit(slotId, revision, capture.state).catch((error: unknown) => {
      // The game waits for an answer and would stand still without one.
      reportError(error);
      return { ok: false, problem: 'unavailable' } as const;
    });
    if (retired) return false;
    if (result.ok) {
      revision = result.revision;
      settle(capture.operation, true);
      show(pending.length > 0 ? { kind: 'pending' } : { kind: 'saved' });
      return true;
    }
    if (mandatory) held = { operation: capture.operation, reasons };
    else {
      settle(capture.operation, false);
      pending = orderReasons([...reasons, ...pending]);
    }
    show({ kind: 'unsaved', problem: result.problem, held: mandatory });
    return false;
  };

  return {
    get status() {
      return status;
    },
    get revision() {
      return revision;
    },
    get reasons() {
      return held ? orderReasons([...held.reasons, ...pending]) : pending;
    },
    request(...reasons) {
      if (retired) return;
      pending = orderReasons([...pending, ...reasons]);
      if (status.kind === 'idle' || status.kind === 'saved') show({ kind: 'pending' });
    },
    flush(mandatory = false) {
      // One write at a time. A later flush takes what was requested meanwhile. An error in
      // one of them must not stand in the way of all that follow.
      last = last
        .then(() => !retired && save(mandatory))
        .catch((error: unknown) => {
          reportError(error);
          return false;
        });
      return last;
    },
    emergencyExport() {
      const state = session.snapshot();
      if (retired || state.player.hp <= 0) {
        return Promise.resolve({
          ok: false,
          problem: 'invalidState',
          details: ['Unsafe checkpoint'],
        });
      }
      return store.emergencyExport(slotId, state);
    },
    retire() {
      retired = true;
      unsubscribe();
    },
  };
}

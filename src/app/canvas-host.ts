import type { OpenStage, Stage, StageEvents } from '../game/core/stage.ts';

export interface Mount {
  /** Resolves with false when the mount was released before the stage opened. */
  readonly opened: Promise<boolean>;
  /** Undefined until it has opened and after the release. */
  readonly stage: Stage | undefined;
  release(): Promise<void>;
}

export interface CanvasHost {
  mount(parent: HTMLElement, events: StageEvents): Mount;
}

/**
 * Serializes stages. A new one opens only after the previous one has closed, so a
 * strict remount or fast route change never leaves two canvases or frame loops.
 */
export function createCanvasHost(load: () => Promise<OpenStage>): CanvasHost {
  let tail: Promise<unknown> = Promise.resolve();

  return {
    mount(parent, events) {
      let released = false;
      /** What a stage tells while it closes is of no interest. */
      const open =
        <T extends unknown[]>(tell: (...words: T) => void) =>
        (...words: T) => {
          if (!released) tell(...words);
        };
      let stage: Stage | undefined;
      let closing: Promise<void> | undefined;

      const opened = tail.then(async () => {
        if (released) return false;
        const openStage = await load();
        // Released is set by the cleanup while the module loads.
        if (isReleased()) return false;
        stage = await openStage(parent, {
          onFrame: open(events.onFrame),
          onStep: open(events.onStep),
          onError: open(events.onError),
          onLost: open(events.onLost),
          onBack: open(events.onBack),
          onGone: open(events.onGone),
        });
        return !isReleased();
      });
      const isReleased = () => released;
      tail = opened.catch(() => undefined);

      return {
        opened,
        get stage() {
          return released ? undefined : stage;
        },
        release() {
          released = true;
          closing ??= tail.then(() => stage?.close());
          tail = closing.catch(() => undefined);
          return closing;
        },
      };
    },
  };
}

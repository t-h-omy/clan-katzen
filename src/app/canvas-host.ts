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
    mount(parent, { onFrame, onStep, onError }) {
      let released = false;
      let stage: Stage | undefined;
      let closing: Promise<void> | undefined;

      const opened = tail.then(async () => {
        if (released) return false;
        const open = await load();
        // Released is set by the cleanup while the module loads.
        if (isReleased()) return false;
        stage = await open(parent, {
          onFrame: (now) => {
            if (!released) onFrame(now);
          },
          onStep,
          onError: (error, inARow) => {
            if (!released) onError(error, inARow);
          },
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

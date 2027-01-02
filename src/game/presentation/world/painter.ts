import type { ZoneDef } from '../../core/content.ts';
import type { Piece } from './ground.ts';
import type { Order, Painted } from './ground.worker.ts';

export interface Painter {
  /** Tells `onPainted` once the floor is there. Without a word it never comes. */
  order(zone: ZoneDef): void;
  close(): void;
}
export type HirePainter = (onPainted: (id: string, pieces: Piece[]) => void) => Painter;

/** One worker that paints the floors of zones, one after the other. */
export const hirePainter: HirePainter = (onPainted) => {
  const worker = new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener('message', ({ data }: MessageEvent<Painted>) => {
    onPainted(data.id, data.pieces);
  });
  worker.addEventListener('error', (event) => {
    // Without a painter the floor is painted when somebody steps on it.
    event.preventDefault();
  });
  return {
    order: ({ id, width, height, map: { ground, detail } }) => {
      const order = { id, floor: { width, height, map: { ground, detail } } };
      worker.postMessage(order satisfies Order);
    },
    close: () => {
      worker.terminate();
    },
  };
};

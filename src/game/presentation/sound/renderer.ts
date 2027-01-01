import type { SoundKey } from './keys.ts';
import type { Rendered } from './render.worker.ts';
import type { Channels } from './tape.ts';

/** Gives the samples of a sound. */
export interface Renderer {
  render(key: SoundKey): Promise<Channels>;
  close(): void;
}
interface Order {
  sound: Promise<Channels>;
  resolve: (sound: Channels) => void;
  reject: (reason: Error) => void;
}

/** Everything is rendered by one worker, one sound after the other. */
export function createRenderer(): Renderer {
  const worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
  const orders = new Map<SoundKey, Order>();
  worker.addEventListener('message', ({ data }: MessageEvent<Rendered>) => {
    orders.get(data.key)?.resolve(data.channels);
    orders.delete(data.key);
  });
  worker.addEventListener('error', (event) => {
    // The page would report it as an error of the game, which goes on without sound.
    event.preventDefault();
    for (const { reject } of orders.values()) reject(new Error('no sound'));
    orders.clear();
  });
  return {
    render: (key) => {
      const known = orders.get(key);
      if (known) return known.sound;
      let order: Omit<Order, 'sound'> | undefined;
      const sound = new Promise<Channels>((resolve, reject) => {
        order = { resolve, reject };
      });
      if (order) orders.set(key, { sound, ...order });
      worker.postMessage(key);
      return sound;
    },
    close: () => {
      worker.terminate();
    },
  };
}

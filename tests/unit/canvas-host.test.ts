import { expect, test } from 'vitest';
import { createCanvasHost } from '../../src/app/canvas-host.ts';

const parent = {} as HTMLElement;
const still = { draw: () => undefined, toWorld: () => undefined };

function fixture() {
  const log: string[] = [];
  let frame: (now: number) => void = () => undefined;
  let count = 0;
  const host = createCanvasHost(() =>
    Promise.resolve((_parent, onFrame) => {
      count += 1;
      const id = count;
      log.push(`open ${id}`);
      frame = onFrame;
      return Promise.resolve({
        ...still,
        close: async () => {
          await Promise.resolve();
          log.push(`close ${id}`);
        },
      });
    }),
  );
  return {
    host,
    log,
    tick: (now: number) => {
      frame(now);
    },
  };
}

test('a strict remount opens one stage', async () => {
  const { host, log } = fixture();
  const first = host.mount(parent, () => undefined);
  void first.release();
  const second = host.mount(parent, () => undefined);
  expect(await first.opened).toBe(false);
  expect(await second.opened).toBe(true);
  expect(first.stage).toBeUndefined();
  expect(second.stage).toBeDefined();
  expect(log).toEqual(['open 1']);
});

test('the next stage waits for the previous teardown', async () => {
  const { host, log } = fixture();
  const first = host.mount(parent, () => undefined);
  await first.opened;
  void first.release();
  await host.mount(parent, () => undefined).opened;
  expect(log).toEqual(['open 1', 'close 1', 'open 2']);
});

test('a released mount gets no frames and closes once', async () => {
  const { host, log, tick } = fixture();
  const frames: number[] = [];
  const mount = host.mount(parent, (now) => frames.push(now));
  await mount.opened;
  tick(1);
  const closed = mount.release();
  tick(2);
  await Promise.all([closed, mount.release()]);
  expect(frames).toEqual([1]);
  expect(log).toEqual(['open 1', 'close 1']);
});

test('a failed load does not block the next mount', async () => {
  let attempts = 0;
  const host = createCanvasHost(() => {
    attempts += 1;
    return attempts === 1
      ? Promise.reject(new Error('offline'))
      : Promise.resolve(() => Promise.resolve({ ...still, close: () => Promise.resolve() }));
  });
  await expect(host.mount(parent, () => undefined).opened).rejects.toThrow('offline');
  expect(await host.mount(parent, () => undefined).opened).toBe(true);
});

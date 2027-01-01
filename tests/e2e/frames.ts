import type { Page } from '@playwright/test';

/** Counts frame callbacks per displayed frame. One driver means at most one. */
export async function watchFrameDrivers(page: Page): Promise<() => Promise<{ most: number }>> {
  await page.addInitScript(() => {
    const perFrame = new Map<number, number>();
    const native = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      native((now) => {
        perFrame.set(now, (perFrame.get(now) ?? 0) + 1);
        callback(now);
      });
    Object.assign(window, { frameCounts: perFrame });
  });
  return () =>
    page.evaluate(async () => {
      const counts = (window as unknown as { frameCounts: Map<number, number> }).frameCounts;
      counts.clear();
      while (counts.size < 5) await new Promise((done) => setTimeout(done, 100));
      return { most: Math.max(0, ...counts.values()) };
    });
}

/** Counts what is drawn into pictures of any kind, with or without a graphics card. */
export async function watchDrawing(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const counter = { drawn: 0 };
    Object.assign(window, { drawCounter: counter });
    const count = <T extends object>(kind: { prototype: T }, names: (keyof T)[]) => {
      for (const name of names) {
        const native = kind.prototype[name] as (...all: unknown[]) => unknown;
        kind.prototype[name] = function (this: T, ...all: unknown[]) {
          counter.drawn += 1;
          return native.apply(this, all);
        } as T[keyof T];
      }
    };
    count(WebGLRenderingContext, ['drawArrays', 'drawElements', 'clear']);
    count(WebGL2RenderingContext, ['drawArrays', 'drawElements', 'clear']);
    count(CanvasRenderingContext2D, ['drawImage', 'fill', 'fillRect', 'stroke']);
  });
  return () =>
    page.evaluate(
      () => (window as unknown as { drawCounter: { drawn: number } }).drawCounter.drawn,
    );
}

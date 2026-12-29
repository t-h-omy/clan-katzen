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

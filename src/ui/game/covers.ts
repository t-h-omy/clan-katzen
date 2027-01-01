import type { Cover } from '../../game/core/stage.ts';

/** Everything that stays. Messages and answers come and go. */
export const LASTING =
  '.hud-status, .vitals, .supply, .hud-time, .hud-buttons, .task, .goal, .turn-hint, .stick, .cluster';

/**
 * How the display reaches into the picture. Below what stands over the middle one line stays
 * free for a message. It uses nothing from outside, because the browser tests let it run
 * within the page.
 */
export function coversOf(hud: Element, lasting: string): Cover[] {
  const { innerWidth: width, innerHeight: height } = window;
  const letters = parseFloat(getComputedStyle(document.documentElement).fontSize);
  /** With its edges and the gap. The styles set it more closely on a small screen. */
  const line = width < 600 || height <= 480 ? 1.15 * letters + 16 : 2.5 * letters;
  /** Pixels that a small cat needs beside the middle. */
  const half = 20;
  return [...hud.querySelectorAll(lasting)].flatMap((part): Cover[] => {
    const { left, right, top, bottom } = part.getBoundingClientRect();
    if (right <= left || bottom <= top) return [];
    if (part.matches('.turn-hint, .stick, .cluster')) {
      return [{ from: 'bottom', reach: height - top, spare: 0, start: left, end: right }];
    }
    if (left < width / 2 + half && right > width / 2 - half) {
      return [{ from: 'top', reach: bottom, spare: line, start: 0, end: width }];
    }
    // On a low screen nothing fits below the task, and a thumb rests there.
    return part.matches('.task')
      ? [{ from: 'left', reach: right, spare: 0, start: 0, end: height }]
      : [{ from: 'top', reach: bottom, spare: 0, start: left, end: right }];
  });
}

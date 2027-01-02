import Phaser from 'phaser';
import type { OpenStage, Stage, StageEvents } from '../core/stage.ts';
import { createPace } from './pace.ts';
import type { Room } from './room.ts';
import { watchRoom } from './room.ts';
import { TitleScene } from './title-scene.ts';
import { hirePainter } from './world/painter.ts';
import { WorldScene } from './world/world-scene.ts';

/** What works only now and then works the second time. A canvas needs no graphics card at all. */
const WAYS = [Phaser.AUTO, Phaser.AUTO, Phaser.CANVAS] as const;
/** A start that takes longer has failed without a word. */
const START_MS = 8000;
/** The graphics card gets so long to come to itself before the next try. */
const REST_MS = 400;
/** After so many failed pictures in a row, or so long without a graphics card, none will come. */
const [GIVE_UP, GONE_MS] = [90, 5000];
/** While nobody looks at the page there are no pictures, and that time does not count. */
const LONGEST_GAP_MS = 100;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Phaser's loop is the single frame driver. Its physics and audio stay off. */
export const openStage: OpenStage = async (parent, events) => {
  const room = watchRoom(parent as HTMLElement);
  await room.opened();
  let reason: unknown;
  for (const [index, type] of WAYS.entries()) {
    if (index > 0) await wait(REST_MS);
    try {
      return await start(parent as HTMLElement, room, type, events);
    } catch (error) {
      reason = error;
    }
  }
  room.close();
  throw reason;
};

async function start(
  parent: HTMLElement,
  room: Room,
  type: (typeof WAYS)[number],
  events: StageEvents,
): Promise<Stage> {
  const world = new WorldScene(events.onStep, hirePainter);
  let game: Phaser.Game | undefined;
  try {
    game = new Phaser.Game({
      type,
      // The canvas is put on the page below, and its size is kept there as well.
      parent: null,
      backgroundColor: '#14211d',
      banner: false,
      audio: { noAudio: true },
      // The app listens itself. Phaser would swallow every tap on the canvas.
      input: { keyboard: false, gamepad: false, mouse: false, touch: false },
      scale: { mode: Phaser.Scale.NONE, width: room.width, height: room.height },
      // Nothing uses them, and they would take most of the memory and half of the start.
      disablePreFX: true,
      disablePostFX: true,
      scene: [TitleScene, world],
    });
    drive(game, room, events);
    await ready(game);
    game.scene.start('world');
    game.canvas.setAttribute('aria-hidden', 'true');
    parent.append(game.canvas);
  } catch (error) {
    world.close();
    if (game) discard(game);
    throw error;
  }
  const { canvas, loop, events: signals } = game;
  const running = game;
  return {
    draw: (frame, spareMs) => {
      world.show(frame, spareMs);
    },
    prepare: (zone) => {
      world.prepare(zone);
    },
    toWorld: (clientX, clientY) => {
      const { left, top } = canvas.getBoundingClientRect();
      return world.toWorld(clientX - left, clientY - top);
    },
    close: () =>
      new Promise((closed) => {
        signals.once(Phaser.Core.Events.DESTROY, () => {
          world.close();
          room.close();
          closed();
        });
        running.destroy(true);
        // Teardown runs in the next step, which a sleeping loop would never reach.
        loop.wake();
      }),
  };
}

/** Phaser tells when it has started, but not that it never will. */
const ready = ({ events, canvas }: Phaser.Game) =>
  new Promise<void>((resolve, reject) => {
    const fail = (what: string) => () => {
      reject(new Error(what));
    };
    const timer = setTimeout(fail('The picture has not started in time'), START_MS);
    canvas.addEventListener('webglcontextlost', fail('The graphics card is gone'), { once: true });
    events.once(Phaser.Core.Events.READY, () => {
      clearTimeout(timer);
      resolve();
    });
  });

/** Gives back what a failed start has taken. Its loop does not run, so it would never end. */
function discard(game: Phaser.Game): void {
  try {
    game.destroy(true);
    game.headlessStep(0, 0);
  } catch {
    // Half of it was never there.
  }
}

/** Stands between the loop and every single picture, before the first one. */
function drive(
  game: Phaser.Game,
  room: Room,
  { onFrame, onError, onLost, onBack, onGone }: StageEvents,
): void {
  const draw = game.step.bind(game);
  const isDue = createPace();
  let failed = 0;
  let last = 0;
  /** Without a graphics card for so long. */
  let lostMs: number | undefined;

  const look = (passedMs: number) => {
    const { renderer, canvas } = game;
    if (!('gl' in renderer && renderer.contextLost)) {
      if (lostMs === undefined) return;
      lostMs = undefined;
      canvas.style.visibility = '';
      onBack();
      return;
    }
    // Empty as it is, it would shine white behind the words that the game waits.
    if (lostMs === undefined) canvas.style.visibility = 'hidden';
    onLost();
    const before = lostMs ?? 0;
    lostMs = before + Math.min(passedMs, LONGEST_GAP_MS);
    if (before < GONE_MS && lostMs >= GONE_MS) onGone(new Error('The graphics card is gone'));
  };
  const fit = () => {
    const { width, height } = game.scale;
    if (room.width !== width || room.height !== height) game.scale.resize(room.width, room.height);
  };
  game.step = (time, delta) => {
    if (!isDue(time)) return;
    try {
      look(time - last);
      last = time;
      onFrame(time);
      // Pages of the menu hide the picture. What nobody sees is not drawn either: without a
      // graphics card the browser falls behind with it and then stands still for minutes.
      const isSeen = room.width > 0 && getComputedStyle(game.canvas).visibility !== 'hidden';
      if (!isSeen || room.height === 0) game.headlessStep(time, delta);
      else {
        fit();
        draw(time, delta);
      }
      failed = 0;
    } catch (error) {
      // Phaser asks for the next picture only after this one, so it would stop for good.
      failed += 1;
      if (failed === 1) onError(error);
      if (failed === GIVE_UP) onGone(error);
    }
  };
}

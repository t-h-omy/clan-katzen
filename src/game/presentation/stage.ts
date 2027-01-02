import Phaser from 'phaser';
import type { OpenStage } from '../core/stage.ts';
import { TitleScene } from './title-scene.ts';
import { hirePainter } from './world/painter.ts';
import { WorldScene } from './world/world-scene.ts';

/** Phaser's loop is the single frame driver. Its physics and audio stay off. */
export const openStage: OpenStage = (parent, { onFrame, onStep, onError }) =>
  new Promise((resolve) => {
    const world = new WorldScene(onStep, hirePainter);
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: parent as HTMLElement,
      backgroundColor: '#14211d',
      banner: false,
      audio: { noAudio: true },
      // The app listens itself. Phaser would swallow every tap on the canvas.
      input: { keyboard: false, gamepad: false, mouse: false, touch: false },
      scale: { mode: Phaser.Scale.RESIZE },
      scene: [TitleScene, world],
    });
    game.events.on(Phaser.Core.Events.PRE_STEP, () => {
      onFrame(performance.now());
    });
    game.events.once(Phaser.Core.Events.READY, () => {
      game.canvas.setAttribute('aria-hidden', 'true');
      // Pages of the menu hide the picture. What nobody sees is not drawn either: without a
      // graphics card the browser falls behind with it and then stands still for minutes.
      const draw = game.step.bind(game);
      let failed = 0;
      game.step = (time, delta) => {
        try {
          if (getComputedStyle(game.canvas).visibility === 'hidden') game.headlessStep(time, delta);
          else draw(time, delta);
          failed = 0;
        } catch (error) {
          // Phaser asks for the next picture only after this one, so it would stop for good.
          failed += 1;
          onError(error, failed);
        }
      };
      game.scene.start('world');
      resolve({
        draw: (frame) => {
          world.show(frame);
        },
        toWorld: (clientX, clientY) => {
          const { left, top } = game.canvas.getBoundingClientRect();
          return world.toWorld(clientX - left, clientY - top);
        },
        close: () =>
          new Promise((closed) => {
            game.events.once(Phaser.Core.Events.DESTROY, () => {
              world.close();
              closed();
            });
            game.destroy(true);
            // Teardown runs in the next step, which a sleeping loop would never reach.
            game.loop.wake();
          }),
      });
    });
  });

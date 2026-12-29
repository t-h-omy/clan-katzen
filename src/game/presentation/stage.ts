import Phaser from 'phaser';
import type { OpenStage } from '../core/stage.ts';
import { TitleScene } from './title-scene.ts';

/** Phaser's loop is the single frame driver. Its physics and audio stay off. */
export const openStage: OpenStage = (parent, onFrame) =>
  new Promise((resolve) => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: parent as HTMLElement,
      backgroundColor: '#14211d',
      banner: false,
      audio: { noAudio: true },
      input: { keyboard: false, gamepad: false },
      scale: { mode: Phaser.Scale.RESIZE },
      scene: TitleScene,
    });
    game.events.on(Phaser.Core.Events.PRE_STEP, () => {
      onFrame(performance.now());
    });
    game.events.once(Phaser.Core.Events.READY, () => {
      game.canvas.setAttribute('aria-hidden', 'true');
      resolve({
        close: () =>
          new Promise((closed) => {
            game.events.once(Phaser.Core.Events.DESTROY, () => {
              closed();
            });
            game.destroy(true);
            // Teardown runs in the next step, which a sleeping loop would never reach.
            game.loop.wake();
          }),
      });
    });
  });

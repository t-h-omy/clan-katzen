import Phaser from 'phaser';

/** Evening forest behind the main menu. */
export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  create(): void {
    const art = this.add.graphics();
    const draw = () => {
      paintForest(art, this.scale.width, this.scale.height);
    };
    draw();
    this.scale.on(Phaser.Scale.Events.RESIZE, draw);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, draw);
    });
  }
}

function paintForest(art: Phaser.GameObjects.Graphics, width: number, height: number): void {
  art.clear();
  art.fillGradientStyle(0x1b2f3a, 0x1b2f3a, 0x4a5a4c, 0x4a5a4c, 1);
  art.fillRect(0, 0, width, height);
  art
    .fillStyle(0xf0dfb0, 0.9)
    .fillCircle(width * 0.78, height * 0.2, Math.min(width, height) * 0.06);
  const layers = [
    { color: 0x2c4238, base: 0.72, size: 0.34, step: 58 },
    { color: 0x20332b, base: 0.84, size: 0.42, step: 84 },
    { color: 0x14211d, base: 1, size: 0.5, step: 118 },
  ];
  for (const { color, base, size, step } of layers) {
    art.fillStyle(color, 1);
    art.fillRect(0, height * base - 2, width, height);
    for (let index = 0; index * step < width + step; index += 1) {
      const tall = height * size * (0.72 + ((index * 37) % 29) / 100);
      const x = index * step + ((index * 53) % 23);
      const foot = height * base;
      for (const part of [0, 0.24, 0.48]) {
        const half = step * (0.62 - part * 0.7);
        art.fillTriangle(
          x - half,
          foot - tall * part,
          x + half,
          foot - tall * part,
          x,
          foot - tall * (part + 0.52),
        );
      }
    }
  }
}

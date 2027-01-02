import Phaser from 'phaser';
import type { Raster } from '../cat/render.ts';

/** Hands a painted picture to the graphics card. Each dot of it stays a sharp square. */
export function upload(
  { textures, game: { renderer } }: Phaser.Scene,
  key: string,
  { width, height, data }: Raster,
  isOpaque = false,
): void {
  if ('gl' in renderer) {
    // Straight from memory. By way of a canvas it would be copied three times.
    const pixels = new Uint8Array(data.buffer);
    if (!isOpaque) {
      textures.addUint8Array(key, pixels, width, height);
      return;
    }
    // Without anything to look through, the colors need no work. That makes it ten times as fast.
    const { NEAREST, CLAMP_TO_EDGE: edge, RGBA } = renderer.gl;
    const size = [width, height] as const;
    textures.addGLTexture(
      key,
      renderer.createTexture2D(0, NEAREST, NEAREST, edge, edge, RGBA, pixels, ...size, false),
    );
    return;
  }
  const texture = textures.createCanvas(key, width, height);
  if (!texture) return;
  texture.context.putImageData(new ImageData(data, width, height), 0, 0);
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

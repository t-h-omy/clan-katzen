import { describe, expect, it } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { AROUND, cutGround, DOTS, paintGround } from '../../src/game/presentation/world/ground.ts';

describe('the floor', () => {
  const zone = content.zones.find(({ id }) => id === 'camp');
  if (!zone) throw new Error('no camp');
  const floor = paintGround(zone, AROUND);

  it('covers the map and what can be seen beside it', () => {
    expect(floor.width).toBe((AROUND.left + zone.width + AROUND.right) * DOTS);
    expect(floor.height).toBe((AROUND.above + zone.height + AROUND.below) * DOTS);
  });

  it('has no hole, so that the graphics card may take the colors as they are', () => {
    let holes = 0;
    for (let at = 3; at < floor.data.length; at += 4) if (floor.data[at] !== 255) holes += 1;
    expect(holes).toBe(0);
  });

  it('is cut into pieces that together are the same picture', () => {
    const pieces = cutGround(floor);
    expect(pieces.length).toBeGreaterThan(3);
    const again = new Uint8ClampedArray(floor.data.length);
    let pixels = 0;
    for (const { x, y, raster } of pieces) {
      pixels += raster.width * raster.height;
      for (let row = 0; row < raster.height; row += 1) {
        const line = raster.data.subarray(row * raster.width * 4, (row + 1) * raster.width * 4);
        again.set(line, ((y + row) * floor.width + x) * 4);
      }
    }
    expect(pixels).toBe(floor.width * floor.height);
    expect(Buffer.compare(Buffer.from(again.buffer), Buffer.from(floor.data.buffer))).toBe(0);
  });
});

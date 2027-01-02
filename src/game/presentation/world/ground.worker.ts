import type { Floor, Piece } from './ground.ts';
import { AROUND, cutGround, paintGround } from './ground.ts';

export interface Order {
  id: string;
  floor: Floor;
}
export interface Painted {
  id: string;
  pieces: Piece[];
}

/** Paints beside the game, so that nobody has to wait at the border of two zones. */
self.addEventListener('message', ({ data: { id, floor } }: MessageEvent<Order>) => {
  const painted: Painted = { id, pieces: cutGround(paintGround(floor, AROUND)) };
  self.postMessage(painted, { transfer: painted.pieces.map(({ raster }) => raster.data.buffer) });
});

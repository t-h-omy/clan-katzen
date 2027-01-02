import type Phaser from 'phaser';
import type { ZoneDef } from '../../core/content.ts';
import type { Piece } from './ground.ts';
import { AROUND, cutGround, DOT, DOTS, paintGround, TILE } from './ground.ts';
import type { HirePainter, Painter } from './painter.ts';
import type { Outlook } from './signs.ts';
import { upload } from './upload.ts';

/** A painted floor takes ten megabytes, so only so many are kept. */
const KEPT = 4;
/** A piece of it comes to the graphics card so many tiles before it can be seen. */
const AHEAD = 6;
/** Below everything, also below the trees beyond the northern edge of a map. */
const LAND_DEPTH = -1e6;

interface Part {
  key: string;
  piece: Piece;
  image?: Phaser.GameObjects.Image;
}

/**
 * The floor of the world. To paint one takes long enough to be noticed, so somebody else does
 * that while the cat is still on its way there. If it is not ready in time, it is painted here.
 */
export class Land {
  readonly #scene: Phaser.Scene;
  #hire: HirePainter | undefined;
  #painter: Painter | undefined;
  /** Oldest first. */
  readonly #painted = new Map<string, Piece[]>();
  readonly #ordered = new Set<string>();
  #parts: Part[] = [];
  #light = 0xffffff;

  constructor(scene: Phaser.Scene, hire?: HirePainter) {
    this.#scene = scene;
    this.#hire = hire;
  }

  /** The cat may soon be there. */
  prepare(zone: ZoneDef | undefined): void {
    if (!zone || !this.#hire) return;
    if (this.#painted.has(zone.id) || this.#ordered.has(zone.id)) return;
    this.#ordered.add(zone.id);
    try {
      this.#painter ??= this.#hire((id, pieces) => {
        this.#ordered.delete(id);
        this.#keep(id, pieces);
      });
      this.#painter.order(zone);
    } catch {
      this.#hire = undefined;
    }
  }

  enter(zone: ZoneDef): void {
    for (const { key, image } of this.#parts) {
      if (!image) continue;
      image.destroy();
      this.#scene.textures.remove(key);
    }
    const pieces = this.#painted.get(zone.id) ?? cutGround(paintGround(zone, AROUND));
    this.#keep(zone.id, pieces);
    this.#parts = pieces.map((piece, at) => ({ key: `ground/${at}`, piece }));
  }

  #keep(id: string, pieces: Piece[]): void {
    this.#painted.delete(id);
    this.#painted.set(id, pieces);
    for (const oldest of this.#painted.keys()) {
      if (this.#painted.size <= KEPT) return;
      this.#painted.delete(oldest);
    }
  }

  shine(light: number): void {
    this.#light = light;
    for (const { image } of this.#parts) image?.setTint(light);
  }

  /** What can be seen has to be there. Of the rest one piece at a time is enough. */
  update(view: Outlook): void {
    let isFree = true;
    for (const part of this.#parts) {
      const isSeen = isWithin(part.piece, view, 0);
      if (!part.image && (isSeen || (isFree && isWithin(part.piece, view, AHEAD)))) {
        isFree = isSeen && isFree;
        part.image = this.#show(part);
      }
      part.image?.setVisible(isSeen);
    }
  }
  #show({ key, piece }: Part): Phaser.GameObjects.Image {
    upload(this.#scene, key, piece.raster, true);
    return this.#scene.add
      .image(piece.x * DOT - AROUND.left * TILE, piece.y * DOT - AROUND.above * TILE, key)
      .setOrigin(0)
      .setScale(DOT)
      .setDepth(LAND_DEPTH)
      .setTint(this.#light);
  }

  close(): void {
    this.#hire = undefined;
    this.#painter?.close();
  }
}

/** Whether a piece lies in the view or so many tiles beside it. */
function isWithin({ x, y, raster }: Piece, view: Outlook, more: number): boolean {
  const [left, top] = [x / DOTS - AROUND.left, y / DOTS - AROUND.above];
  const [halfWidth, halfHeight] = [view.width / 2 + more, view.height / 2 + more];
  return (
    left < view.x + halfWidth &&
    left + raster.width / DOTS > view.x - halfWidth &&
    top < view.y + halfHeight &&
    top + raster.height / DOTS > view.y - halfHeight
  );
}

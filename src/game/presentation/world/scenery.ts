import type Phaser from 'phaser';
import type { ZoneDef } from '../../core/content.ts';
import type { SceneFrame } from '../../core/stage.ts';
import type { Vec2 } from '../../core/state.ts';
import { DETAIL_RULES } from '../../core/terrain.ts';
import { ATLAS, propName } from './atlas.ts';
import { AROUND, DOT, TILE } from './ground.ts';
import type { PlacedProp } from './props.ts';
import { FLAT_DEPTH, isFlat, propAt } from './props.ts';
import type { Outlook } from './signs.ts';

/** This much of a crown is left while somebody stands behind it. */
const CANOPY_ALPHA = 0.3;
/** Pixels to each side of the paws that belong to a cat. */
const HALF_A_CAT = 14;
/** Tiles that a picture may reach beyond its own, with the small shift of its place. */
export const REACH = { side: 1.5, up: 3, down: 0.75 } as const;
/** So many tiles more than needed are laid out, or it would happen all the time. */
const SPARE = 1;

interface Standing extends PlacedProp {
  name: string;
  /** Its picture in pixels. */
  left: number;
  top: number;
  width: number;
  height: number;
  isCanopy: boolean;
  alpha: number;
  /** Shows it while it is near. */
  bob: Phaser.GameObjects.Bob | undefined;
  /** The last picture in which it stood in front of somebody. */
  hides: number;
}
interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const NOTHING: Box = { left: 0, right: -1, top: 0, bottom: -1 };

/**
 * Everything that stands in a zone. A forest has thousands of trees, so only those near the
 * view are there at all: each row of tiles is one object, which costs hardly more than a
 * single picture and lies between the cats in front of it and those behind it.
 */
export class Scenery {
  readonly #scene: Phaser.Scene;
  readonly #anchors: ReadonlyMap<string, Vec2>;
  #zone: ZoneDef | undefined;
  /** For each tile what stands there, or null. Filled as soon as somebody asks. */
  #known: (Standing | null | undefined)[] = [];
  /** The tiles whose things are laid out. */
  #laid = NOTHING;
  readonly #rows: Phaser.GameObjects.Blitter[] = [];
  readonly #flat: Phaser.GameObjects.Blitter;
  readonly #near: Standing[] = [];
  /** Crowns that are not entirely there. */
  readonly #thin = new Set<Standing>();
  #light = 0xffffff;
  #picture = 0;

  constructor(scene: Phaser.Scene, anchors: ReadonlyMap<string, Vec2>) {
    this.#scene = scene;
    this.#anchors = anchors;
    this.#flat = scene.add.blitter(0, 0, ATLAS).setDepth(FLAT_DEPTH);
  }

  enter(zone: ZoneDef): void {
    this.#zone = zone;
    this.#known = [];
    this.#laid = NOTHING;
    this.#thin.clear();
    for (const blitter of [this.#flat, ...this.#rows]) blitter.setVisible(false);
  }

  /** Puts all of it into this light. */
  shine(light: number): void {
    this.#light = light;
    for (const { bob } of this.#near) bob?.setTint(light);
  }

  update(frame: SceneFrame, { x, y, width, height }: Outlook, share: number): void {
    const need: Box = {
      left: Math.floor(x - width / 2 - REACH.side),
      right: Math.floor(x + width / 2 + REACH.side),
      top: Math.floor(y - height / 2 - REACH.down),
      bottom: Math.floor(y + height / 2 + REACH.up),
    };
    const { left, right, top, bottom } = this.#laid;
    if (need.left < left || need.right > right || need.top < top || need.bottom > bottom) {
      this.#laid = {
        left: need.left - SPARE,
        right: need.right + SPARE,
        top: need.top - SPARE,
        bottom: need.bottom + SPARE,
      };
      // This is how far the view can go before they are laid out again.
      const more = SPARE + 1;
      this.#lay({
        left: (x - width / 2 - more) * TILE,
        right: (x + width / 2 + more) * TILE,
        top: (y - height / 2 - more) * TILE,
        bottom: (y + height / 2 + more) * TILE,
      });
    }
    this.#lookThrough(frame, share);
  }

  #at(x: number, y: number): Standing | null {
    if (!this.#zone) return null;
    const { left, right, above, below } = AROUND;
    const [columns, rows] = [left + this.#zone.width + right, above + this.#zone.height + below];
    const [column, row] = [x + left, y + above];
    if (column < 0 || row < 0 || column >= columns || row >= rows) return null;
    const index = row * columns + column;
    let prop = this.#known[index];
    if (prop === undefined) {
      prop = this.#standing(propAt(this.#zone, x, y));
      this.#known[index] = prop;
    }
    return prop;
  }

  #standing(prop: PlacedProp | undefined): Standing | null {
    if (!prop) return null;
    const { kind, variant, x, y } = prop;
    const name = propName(kind, variant);
    const anchor = this.#anchors.get(name) ?? { x: 0, y: 0 };
    const { width, height } = this.#scene.textures.getFrame(ATLAS, name);
    return {
      ...prop,
      name,
      left: x - anchor.x,
      top: y - anchor.y,
      width,
      height,
      isCanopy: kind !== 'cliff' && DETAIL_RULES[kind].canopy === true,
      ...{ alpha: 1, bob: undefined, hides: 0 },
    };
  }

  /** Gives every row what stands on its tiles and reaches into this part of the picture. */
  #lay(seen: Box): void {
    for (const prop of this.#near) prop.bob = undefined;
    this.#near.length = 0;
    const flat: Standing[] = [];
    const { left, right, top, bottom } = this.#laid;
    const count = bottom - top + 1;
    for (let at = 0; at < count; at += 1) {
      const y = top + at;
      const row: Standing[] = [];
      for (let x = left; x <= right; x += 1) {
        const prop = this.#at(x, y);
        if (!prop || prop.left > seen.right || prop.left + prop.width < seen.left) continue;
        if (prop.top > seen.bottom || prop.top + prop.height < seen.top) continue;
        (isFlat(prop.kind) ? flat : row).push(prop);
      }
      const blitter = (this.#rows[at] ??= this.#scene.add.blitter(0, 0, ATLAS));
      this.#fill(blitter.setDepth((y + 1) * TILE - DOT), row);
    }
    for (const unused of this.#rows.slice(count)) this.#fill(unused, []);
    this.#fill(this.#flat, flat);
  }

  #fill(blitter: Phaser.GameObjects.Blitter, props: Standing[]): void {
    const bobs = blitter.children.list;
    // Later ones lie in front.
    props.sort((a, b) => a.depth - b.depth);
    props.forEach((prop, at) => {
      const bob = bobs[at] ?? blitter.create(0, 0, prop.name);
      prop.bob = bob
        .reset(prop.left, prop.top, prop.name)
        .setTint(this.#light)
        .setAlpha(prop.alpha);
      this.#near.push(prop);
    });
    for (let at = props.length; at < bobs.length; at += 1) bobs[at]?.setVisible(false);
    blitter.setVisible(props.length > 0);
  }

  /** Crowns in front of a cat, a target or a prey let the player look through. */
  #lookThrough({ cats, target, aim }: SceneFrame, share: number): void {
    this.#picture += 1;
    for (const { pos } of cats) this.#uncover(pos);
    if (target) this.#uncover(target);
    if (aim) this.#uncover(aim.target);
    for (const prop of this.#thin) {
      const goal = prop.hides === this.#picture ? CANOPY_ALPHA : 1;
      const alpha = prop.alpha + (goal - prop.alpha) * share;
      prop.alpha = Math.abs(goal - alpha) < 0.02 ? goal : alpha;
      prop.bob?.setAlpha(prop.alpha);
      if (prop.alpha === 1) this.#thin.delete(prop);
    }
  }
  #uncover(pos: Vec2): void {
    const [x, y] = [pos.x * TILE, pos.y * TILE];
    const [column, row] = [Math.floor(pos.x), Math.floor(pos.y)];
    for (let down = -1; down <= REACH.up + 1; down += 1) {
      for (let side = -3; side <= 3; side += 1) {
        const prop = this.#at(column + side, row + down);
        if (!prop?.isCanopy || y >= prop.depth || y <= prop.top) continue;
        if (x + HALF_A_CAT <= prop.left || x - HALF_A_CAT >= prop.left + prop.width) continue;
        prop.hides = this.#picture;
        this.#thin.add(prop);
      }
    }
  }
}

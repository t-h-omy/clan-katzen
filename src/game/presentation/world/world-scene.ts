import Phaser from 'phaser';
import { offsetOf } from '../../core/ids.ts';
import type { SceneCat, SceneFrame } from '../../core/stage.ts';
import type { Vec2 } from '../../core/state.ts';
import { DETAIL_RULES } from '../../core/terrain.ts';
import { FrameCache } from '../cat/frame-cache.ts';
import type { Direction, Pose } from '../cat/pose.ts';
import { POSE_FRAMES } from '../cat/pose.ts';
import type { Raster } from '../cat/render.ts';
import { ANCHOR, CELL, catKey, renderCat } from '../cat/render.ts';
import { Camera } from './camera.ts';
import { paintGround, TILE } from './ground.ts';
import { isFlat, paintProp, PROP_KINDS, propsOf, VARIANTS } from './props.ts';
import type { ThingKind } from './things.ts';
import { paintThing, THING_KINDS } from './things.ts';

const ATLAS = 'props';
const ATLAS_WIDTH = 1024;
/** Enough for a camp full of cats that walk about. */
const CAT_FRAMES = 420;
const CANOPY_ALPHA = 0.3;
const EASE_MS = 80;
/** Tiles covered by one round of paws. */
const STRIDE = { walk: 1.1, run: 1.9, crouch: 0.7 };
/** Time per picture while a cat holds still. */
const BEAT_MS = { idle: 420, sit: 900, groom: 260, sleep: 1300, eat: 230 };
/** Size of a shadow, and how much of it a kit has. */
const [SHADOW, SMALL] = [{ width: 24, height: 10 }, 0.62];
/** Tiles a prop may reach beyond its place. */
const REACH = 4;
const [AMBER, INK] = [0xffd56b, 0x17241e];
const FLAT_DEPTH = -3;
/** Below the mark, or a full pile would hide it. The front lies on what is behind it. */
const THING_DEPTH = -2.5;
const MARK_DEPTH = -2;
const SHADOW_DEPTH = -1;
/** A thing rests in the middle of its mark. */
const THING_DROP = 4;
/** Above crowns and rocks, and this far above the paws of a cat or a kit. */
const [BADGE_DEPTH, BADGE_HEIGHT, LOW_BADGE_HEIGHT] = [1e6, 46, 34];

interface Standing {
  image: Phaser.GameObjects.Image;
  isCanopy: boolean;
}
interface Walker {
  image: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  key: string;
  pos: Vec2;
  walked: number;
  /** Own time, so that the cats do not breathe in step. */
  lateMs: number;
}

const thingName = (kind: ThingKind, isOld: boolean) => `thing/${kind}${isOld ? '/old' : ''}`;
/** Nearest cardinal direction. Horizontal wins on exact diagonals. */
function directionOf({ x, y }: Vec2): Direction {
  if (Math.abs(x) >= Math.abs(y)) return x < 0 ? 'west' : 'east';
  return y < 0 ? 'north' : 'south';
}

/** Draws the described world and nothing else. It never changes the game. */
export class WorldScene extends Phaser.Scene {
  readonly #view = new Camera();
  #next: SceneFrame | undefined;
  #zone: string | undefined;
  #ground: Phaser.GameObjects.Image | undefined;
  #props: Standing[] = [];
  readonly #cats = new Map<string, Walker>();
  readonly #things = new Map<string, Phaser.GameObjects.Image>();
  #marks: Phaser.GameObjects.Graphics | undefined;
  #badge: Phaser.GameObjects.Graphics | undefined;
  #anchors = new Map<string, Vec2>();
  #frames: FrameCache<string> | undefined;
  #lastMs = 0;
  #shown: (Vec2 & { tile: number }) | undefined;

  constructor() {
    super('world');
  }

  show(frame: SceneFrame | undefined): void {
    this.#next = frame;
  }

  /** Tile position below a point of the canvas in CSS pixels. */
  toWorld(x: number, y: number): Vec2 | undefined {
    if (!this.#shown || !this.#next) return undefined;
    const { width, height } = this.scale;
    const { tile } = this.#shown;
    return {
      x: this.#shown.x + (x - width / 2) / tile,
      y: this.#shown.y + (y - height / 2) / tile,
    };
  }

  create(): void {
    this.#frames = new FrameCache<string>(CAT_FRAMES, (key) => {
      this.textures.remove(key);
    });
    this.#marks = this.add.graphics().setDepth(MARK_DEPTH);
    this.#badge = this.add.graphics().setDepth(BADGE_DEPTH);
    this.scene.setVisible(false);
  }

  override update(): void {
    const frame = this.#next;
    this.scene.setVisible(frame !== undefined);
    this.scene.setVisible(frame === undefined, 'title');
    const player = frame?.cats[0];
    if (!frame || !player) {
      this.#shown = undefined;
      return;
    }
    if (this.#zone !== frame.zone.id) this.#enter(frame);
    const share = frame.motion
      ? 1 - Math.exp(-Math.max(0, frame.nowMs - this.#lastMs) / EASE_MS)
      : 1;
    this.#lastMs = frame.nowMs;

    const view = this.#view.update({
      zone: frame.zone.id,
      map: frame.zone,
      screen: this.scale,
      zoom: frame.zoom,
      player: player.pos,
      heading: player.moving ? player.facing : undefined,
      focus: frame.focus,
      nowMs: frame.nowMs,
      motion: frame.motion,
    });
    this.#shown = view;
    this.cameras.main.setZoom(view.tile / TILE).centerOn(view.x * TILE, view.y * TILE);
    this.#drawThings(frame);
    this.#drawCats(frame, view);
    this.#drawProps(frame, view, share);
    this.#drawMarks(frame);
    this.#drawBadge(frame);
  }

  #enter({ zone, motion }: SceneFrame): void {
    this.#buildAtlas();
    this.#ground?.destroy();
    for (const { image } of this.#props) image.destroy();
    if (this.textures.exists('ground')) this.textures.remove('ground');
    this.#upload('ground', paintGround(zone));
    this.#ground = this.add.image(0, 0, 'ground').setOrigin(0).setDepth(-10);
    this.#props = propsOf(zone).map(({ kind, variant, x, y }) => {
      const name = `${kind}/${variant}`;
      const anchor = this.#anchors.get(name) ?? { x: 0, y: 0 };
      const image = this.add
        .image(x - anchor.x, y - anchor.y, ATLAS, name)
        .setOrigin(0)
        .setDepth(isFlat(kind) ? FLAT_DEPTH : y);
      return { image, isCanopy: kind !== 'cliff' && DETAIL_RULES[kind].canopy === true };
    });
    if (motion) this.cameras.main.fadeIn(220, 20, 33, 29);
    this.#zone = zone.id;
  }

  #upload(key: string, raster: Raster): void {
    const texture = this.textures.createCanvas(key, raster.width, raster.height);
    if (!texture) return;
    texture.context.putImageData(new ImageData(raster.data, raster.width, raster.height), 0, 0);
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  #buildAtlas(): void {
    if (this.textures.exists(ATLAS)) return;
    const pictures = [
      ...PROP_KINDS.flatMap((kind) =>
        Array.from({ length: VARIANTS }, (_, variant) => ({
          name: `${kind}/${variant}`,
          ...paintProp(kind, variant),
        })),
      ),
      ...THING_KINDS.flatMap((kind) =>
        [false, true].map((isOld) => ({
          name: thingName(kind, isOld),
          ...paintThing(kind, { isOld }),
        })),
      ),
    ].sort((a, b) => b.raster.height - a.raster.height);
    let [x, y, row] = [0, 0, 0];
    const places = pictures.map(({ name, raster, anchor }) => {
      if (x + raster.width > ATLAS_WIDTH) [x, y, row] = [0, y + row + 1, 0];
      const place = { name, raster, x, y };
      this.#anchors.set(name, anchor);
      x += raster.width + 1;
      row = Math.max(row, raster.height);
      return place;
    });
    const texture = this.textures.createCanvas(ATLAS, ATLAS_WIDTH, y + row);
    if (!texture) return;
    for (const { name, raster, ...at } of places) {
      const image = new ImageData(raster.data, raster.width, raster.height);
      texture.context.putImageData(image, at.x, at.y);
      texture.add(name, 0, at.x, at.y, raster.width, raster.height);
    }
    texture.refresh();
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  #drawThings({ things }: SceneFrame): void {
    const present = new Set(things.map(({ id }) => id));
    for (const [id, image] of this.#things) {
      if (present.has(id)) continue;
      image.destroy();
      this.#things.delete(id);
    }
    for (const { id, kind, pos, isOld } of things) {
      const name = thingName(kind, isOld);
      const image = this.#things.get(id) ?? this.add.image(0, 0, ATLAS, name).setOrigin(0);
      this.#things.set(id, image);
      const anchor = this.#anchors.get(name) ?? { x: 0, y: 0 };
      image
        .setFrame(name)
        .setPosition(pos.x * TILE - anchor.x, pos.y * TILE + THING_DROP - anchor.y)
        .setDepth(THING_DEPTH + pos.y / 1000);
    }
  }

  #isNear({ x, y }: Vec2, view: Vec2 & { tile: number }): boolean {
    const [halfWidth, halfHeight] = [this.scale.width, this.scale.height].map(
      (size) => size / view.tile / 2 + 2,
    ) as [number, number];
    return Math.abs(x - view.x) < halfWidth && Math.abs(y - view.y) < halfHeight;
  }

  #drawCats(frame: SceneFrame, view: Vec2 & { tile: number }): void {
    const { tile } = view;
    const present = new Set(frame.cats.map(({ id }) => id));
    const order = [...present].sort();
    for (const [id, { image, shadow, key }] of this.#cats) {
      if (present.has(id)) continue;
      image.destroy();
      shadow.destroy();
      this.#frames?.release(key);
      this.#cats.delete(id);
    }
    frame.cats.forEach((cat, index) => {
      const known = this.#cats.get(cat.id);
      const walker = known ?? {
        image: this.add.image(0, 0, ATLAS).setOrigin(ANCHOR.x / CELL, ANCHOR.y / CELL),
        shadow: this.add
          .ellipse(0, 0, SHADOW.width, SHADOW.height, INK, 0.28)
          .setScale(cat.young ? SMALL : 1)
          .setDepth(SHADOW_DEPTH),
        key: '',
        pos: cat.pos,
        walked: 0,
        lateMs: offsetOf(cat.id, 4000),
      };
      this.#cats.set(cat.id, walker);
      const step = Math.hypot(cat.pos.x - walker.pos.x, cat.pos.y - walker.pos.y);
      walker.walked += step < 1 ? step : 0;
      walker.pos = cat.pos;
      // Pictures are drawn when somebody can see them.
      const isNear = this.#isNear(cat.pos, view);
      walker.image.setVisible(isNear);
      walker.shadow.setVisible(isNear);
      if (!isNear) return;
      this.#dress(walker, cat, frame, index === 0 && frame.outline);
      const snap = (value: number) => (Math.round(value * tile) / tile) * TILE;
      const [x, y] = [snap(cat.pos.x), snap(cat.pos.y)];
      // IDs decide between cats at the same height, so they never flicker.
      walker.image.setPosition(x, y).setDepth(cat.pos.y * TILE + order.indexOf(cat.id) / 1000);
      walker.shadow.setPosition(x, y + 1);
    });
  }

  #dress(walker: Walker, cat: SceneCat, frame: SceneFrame, rim: boolean): void {
    let pose: Pose = 'idle';
    let phase = 0;
    if (cat.moving || cat.gait === 'crouch') {
      const gait = cat.gait === 'crouch' ? 'crouch' : cat.gait === 'sprint' ? 'run' : 'walk';
      pose = gait;
      if (cat.moving) phase = Math.floor((walker.walked / STRIDE[gait]) * POSE_FRAMES[gait]);
    } else {
      // Without motion a raised paw would stay in the air.
      const rest = cat.rest === 'groom' && !frame.motion ? 'sit' : (cat.rest ?? 'idle');
      pose = rest;
      if (frame.motion) phase = Math.floor((frame.nowMs + walker.lateMs) / BEAT_MS[rest]);
    }
    const picture = {
      pose,
      frame: phase % POSE_FRAMES[pose],
      direction: directionOf(cat.facing),
      rim,
      young: cat.young === true,
    };
    const key = catKey(cat.look, picture);
    if (key === walker.key) return;
    this.#frames?.acquire(key, () => {
      this.#upload(key, renderCat(cat.look, picture));
      return key;
    });
    walker.image.setTexture(key);
    if (walker.key) this.#frames?.release(walker.key);
    walker.key = key;
  }

  /** Shows what is near and lets the player look through crowns. */
  #drawProps(frame: SceneFrame, view: Vec2 & { tile: number }, share: number): void {
    const [halfWidth, halfHeight] = [
      (this.scale.width / view.tile / 2 + REACH) * TILE,
      (this.scale.height / view.tile / 2 + REACH) * TILE,
    ];
    const [cx, cy] = [view.x * TILE, view.y * TILE];
    const hidden = frame.cats.map(({ pos }) => ({ x: pos.x * TILE, y: pos.y * TILE }));
    if (frame.target) hidden.push({ x: frame.target.x * TILE, y: frame.target.y * TILE });
    for (const { image, isCanopy } of this.#props) {
      const near = Math.abs(image.x - cx) < halfWidth && Math.abs(image.y - cy) < halfHeight;
      image.setVisible(near);
      if (!isCanopy || !near) continue;
      const covers = hidden.some(
        ({ x, y }) =>
          y < image.depth && y > image.y && x + 14 > image.x && x - 14 < image.x + image.width,
      );
      const goal = covers ? CANOPY_ALPHA : 1;
      const alpha = image.alpha + (goal - image.alpha) * share;
      image.setAlpha(Math.abs(goal - alpha) < 0.02 ? goal : alpha);
    }
  }

  /** Points down at the cat with whom the quest goes on. */
  #drawBadge({ cats, nowMs, motion }: SceneFrame): void {
    const badge = this.#badge;
    if (!badge) return;
    badge.clear();
    const cat = cats.find(({ isSought }) => isSought);
    if (!cat) return;
    const float = motion ? Math.sin(nowMs / 320) * 2 : 0;
    const x = cat.pos.x * TILE;
    const y = cat.pos.y * TILE - (cat.young ? LOW_BADGE_HEIGHT : BADGE_HEIGHT) + float;
    for (const [color, grow] of [
      [INK, 3],
      [AMBER, 0],
    ] as const) {
      badge.fillStyle(color, 1);
      badge.fillTriangle(x - 8 - grow, y - 5 - grow, x + 8 + grow, y - 5 - grow, x, y + 7 + grow);
      badge.fillCircle(x, y - 11, 3 + grow);
    }
  }

  #drawMarks({ target, waypoint, nowMs, motion }: SceneFrame): void {
    const marks = this.#marks;
    if (!marks) return;
    marks.clear();
    if (target) {
      const swell = motion ? Math.sin(nowMs / 260) * 1.5 : 0;
      for (const [color, width] of [
        [INK, 5],
        [AMBER, 2],
      ] as const) {
        marks.lineStyle(width, color, 1);
        marks.strokeEllipse(target.x * TILE, target.y * TILE, 34 + swell * 2, 18 + swell);
      }
    }
    if (waypoint) {
      const [x, y] = [waypoint.x * TILE, waypoint.y * TILE];
      for (const [color, grow] of [
        [INK, 2],
        [AMBER, 0],
      ] as const) {
        marks.fillStyle(color, 1);
        marks.fillEllipse(x, y + 3, 10 + grow, 8 + grow);
        for (const [dx, dy] of [
          [-7, -3],
          [-2.5, -7],
          [2.5, -7],
          [7, -3],
        ] as const) {
          marks.fillCircle(x + dx, y + dy, 2.2 + grow / 2);
        }
      }
    }
  }
}

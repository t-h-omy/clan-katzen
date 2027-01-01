import Phaser from 'phaser';
import { offsetOf } from '../../core/ids.ts';
import type { SceneCat, SceneFrame, SceneSmell } from '../../core/stage.ts';
import type { Vec2 } from '../../core/state.ts';
import { DETAIL_RULES } from '../../core/terrain.ts';
import { FrameCache } from '../cat/frame-cache.ts';
import type { Direction, Pose } from '../cat/pose.ts';
import { DIRECTIONS, POSE_FRAMES } from '../cat/pose.ts';
import type { Raster } from '../cat/render.ts';
import { ANCHOR, CELL, catKey, renderCat } from '../cat/render.ts';
import { Camera } from './camera.ts';
import type { CritterPose } from './critters.ts';
import { CRITTER_FRAMES, CRITTER_KINDS, critterName, isCritter, paintCritter } from './critters.ts';
import { paintGround, TILE } from './ground.ts';
import { isFlat, paintProp, PROP_KINDS, propsOf, VARIANTS } from './props.ts';
import {
  drawAim,
  drawBadge,
  drawEffect,
  drawNotice,
  drawScent,
  drawTarget,
  drawWaypoint,
  drawWind,
  EFFECT_MS,
} from './signs.ts';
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
const SMALL_STRIDE = { walk: 0.45, flee: 0.9 };
/** Time per picture while a cat holds still. */
const BEAT_MS = { idle: 420, sit: 900, groom: 260, sleep: 1300, eat: 230 };
const SMALL_BEAT_MS = 280;
/** Pixels between the paws and the ground in the middle of a jump. */
const LEAP_HEIGHT = 7;
/** GDD §14: a catch holds the picture for a moment. The game goes on below. */
const FREEZE_MS = 60;
const SCENT_FADE_MS = 150;
/** Prey never pops up or vanishes at once. */
const [COME_MS, GO_MS] = [300, 160];
/** Size of a shadow, and how much of it a kit has. */
const [SHADOW, SMALL] = [{ width: 24, height: 10 }, 0.62];
/** Tiles a prop may reach beyond its place. */
const REACH = 4;
const INK = 0x17241e;
/** Takes some color out of the world while the cat follows its nose. */
const HAZE = { color: 0x8f9a93, alpha: 0.32 };
const FLAT_DEPTH = -3;
/** Below the mark, or a full pile would hide it. The front lies on what is behind it. */
const THING_DEPTH = -2.5;
const MARK_DEPTH = -2;
const SHADOW_DEPTH = -1;
/** A thing rests in the middle of its mark. */
const THING_DROP = 4;
/** All above crowns and rocks. */
const [HAZE_DEPTH, AIR_DEPTH, BADGE_DEPTH] = [1e6, 1e6 + 1, 1e6 + 2];
/** This far above the paws of a cat or a kit. */
const [BADGE_HEIGHT, LOW_BADGE_HEIGHT] = [46, 34];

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
interface Critter {
  image: Phaser.GameObjects.Image;
  pos: Vec2;
  walked: number;
  lateMs: number;
  bornMs: number;
  notice: number;
  noticedMs: number;
}

const thingName = (kind: ThingKind, isOld: boolean) => `thing/${kind}${isOld ? '/old' : ''}`;
/** Picture of the jump. Three of the five belong to the way through the air. */
const leapFrame = ({ phase, share }: NonNullable<SceneCat['leap']>): number => {
  if (phase === 'coil') return 0;
  return phase === 'land' ? 4 : 1 + Math.min(2, Math.floor(share * 3));
};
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
  readonly #prey = new Map<string, Critter>();
  /** Has just hidden or been caught. */
  #gone: { image: Phaser.GameObjects.Image; sinceMs: number }[] = [];
  readonly #glides = new Map<number, Phaser.GameObjects.Image>();
  #haze: Phaser.GameObjects.Rectangle | undefined;
  /** Below the cats. */
  #marks: Phaser.GameObjects.Graphics | undefined;
  /** Above everything: scents, wind and leaves, and the signs over heads. */
  #air: Phaser.GameObjects.Graphics | undefined;
  #badge: Phaser.GameObjects.Graphics | undefined;
  #anchors = new Map<string, Vec2>();
  #frames: FrameCache<string> | undefined;
  #lastMs = 0;
  /** The catch whose moment holds the picture. */
  #held: number | undefined;
  /** How far the world has given way to its scents, from 0 to 1, and what was there last. */
  #scent = 0;
  #smells: readonly SceneSmell[] = [];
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
    this.#haze = this.add.rectangle(0, 0, 1, 1, HAZE.color).setDepth(HAZE_DEPTH);
    this.#air = this.add.graphics().setDepth(AIR_DEPTH);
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
    if (this.#isHeld(frame)) return;
    if (this.#zone !== frame.zone.id) this.#enter(frame);
    const passedMs = Math.max(0, frame.nowMs - this.#lastMs);
    const share = frame.motion ? 1 - Math.exp(-passedMs / EASE_MS) : 1;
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
    this.#drawPrey(frame);
    this.#drawCats(frame, view);
    this.#drawProps(frame, view, share);
    this.#drawMarks(frame);
    this.#drawAir(frame, view, passedMs);
    this.#drawBadge(frame);
  }

  /** Draws the first picture of a catch and keeps it for its moment. */
  #isHeld({ effects, nowMs, motion }: SceneFrame): boolean {
    const hit = effects.find(
      ({ kind, startMs }) => kind === 'caught' && nowMs >= startMs && nowMs < startMs + FREEZE_MS,
    );
    const isHeld = motion && hit !== undefined && this.#held === hit.id;
    this.#held = hit?.id;
    return isHeld;
  }

  #enter({ zone, motion, prey }: SceneFrame): void {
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
    for (const { image } of [...this.#prey.values(), ...this.#gone]) image.destroy();
    this.#prey.clear();
    this.#gone = [];
    // What is there already has not just come.
    for (const { id, pos } of prey) this.#prey.set(id, this.#bear(id, pos, -Infinity));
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
      ...CRITTER_KINDS.flatMap((kind) =>
        (Object.keys(CRITTER_FRAMES) as CritterPose[]).flatMap((pose) =>
          DIRECTIONS.flatMap((direction) =>
            Array.from({ length: CRITTER_FRAMES[pose] }, (_, at) => ({
              name: critterName(kind, pose, direction, at),
              ...paintCritter(kind, pose, direction, at),
            })),
          ),
        ),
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

  #bear(id: string, pos: Vec2, bornMs: number): Critter {
    const image = this.add.image(0, 0, ATLAS).setOrigin(0);
    const lateMs = offsetOf(id, 1000);
    return { image, pos, walked: 0, lateMs, bornMs, notice: 0, noticedMs: 0 };
  }

  #drawPrey({ prey, nowMs, motion }: SceneFrame): void {
    const present = new Set(prey.map(({ id }) => id));
    for (const [id, { image }] of this.#prey) {
      if (present.has(id)) continue;
      this.#gone.push({ image, sinceMs: nowMs });
      this.#prey.delete(id);
    }
    this.#gone = this.#gone.filter(({ image, sinceMs }) => {
      const left = motion ? 1 - (nowMs - sinceMs) / GO_MS : 0;
      if (left > 0) image.setAlpha(Math.min(1, left));
      else image.destroy();
      return left > 0;
    });
    for (const { id, kind, pos, facing, gait, notice } of prey) {
      if (!isCritter(kind)) continue;
      const critter = this.#prey.get(id) ?? this.#bear(id, pos, nowMs);
      this.#prey.set(id, critter);
      critter.walked += Math.hypot(pos.x - critter.pos.x, pos.y - critter.pos.y);
      critter.pos = pos;
      if (critter.notice !== notice) {
        critter.notice = notice;
        critter.noticedMs = nowMs;
      }
      let pose: CritterPose = notice > 0 ? 'alert' : 'idle';
      let phase = motion ? (nowMs + critter.lateMs) / SMALL_BEAT_MS : 0;
      if (gait !== 'still') {
        pose = gait;
        phase = (critter.walked / SMALL_STRIDE[gait]) * CRITTER_FRAMES[gait];
      }
      const frame = Math.floor(phase) % CRITTER_FRAMES[pose];
      const name = critterName(kind, pose, directionOf(facing), frame);
      const anchor = this.#anchors.get(name) ?? { x: 0, y: 0 };
      critter.image
        .setFrame(name)
        .setPosition(Math.round(pos.x * TILE) - anchor.x, Math.round(pos.y * TILE) - anchor.y)
        .setDepth(pos.y * TILE)
        .setAlpha(motion ? Math.min(1, (nowMs - critter.bornMs) / COME_MS) : 1);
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
      // Whoever was never near enough has no picture yet.
      if (key) this.#frames?.release(key);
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
      const isUp = frame.motion && cat.leap?.phase === 'air';
      const lift = isUp ? Math.sin((cat.leap?.share ?? 0) * Math.PI) * LEAP_HEIGHT : 0;
      // IDs decide between cats at the same height, so they never flicker.
      walker.image
        .setPosition(x, y - lift)
        .setDepth(cat.pos.y * TILE + order.indexOf(cat.id) / 1000);
      walker.shadow.setPosition(x, y + 1);
    });
  }

  #dress(walker: Walker, cat: SceneCat, frame: SceneFrame, rim: boolean): void {
    let pose: Pose = 'idle';
    let phase = 0;
    if (cat.leap) {
      pose = 'pounce';
      phase = leapFrame(cat.leap);
    } else if (!cat.rest && (cat.moving || cat.gait === 'crouch')) {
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
    for (const sight of [frame.target, frame.aim?.target]) {
      if (sight) hidden.push({ x: sight.x * TILE, y: sight.y * TILE });
    }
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

  /** What lies on the ground: the target, the way and where a jump would end. */
  #drawMarks(frame: SceneFrame): void {
    const marks = this.#marks;
    if (!marks) return;
    marks.clear();
    const { target, waypoint, aim, cats } = frame;
    if (target) drawTarget(marks, target, frame);
    if (waypoint) drawWaypoint(marks, waypoint);
    if (aim && cats[0]) drawAim(marks, cats[0].pos, aim);
  }

  /** Everything that floats: scents, wind, leaves and what glides to the pile. */
  #drawAir(frame: SceneFrame, view: Vec2 & { tile: number }, passedMs: number): void {
    const { nowMs, motion, smells, wind, effects, cats } = frame;
    const [air, haze, player] = [this.#air, this.#haze, cats[0]];
    if (!air || !haze || !player) return;
    air.clear();
    const change = passedMs / SCENT_FADE_MS;
    this.#scent = Math.min(1, Math.max(0, this.#scent + (smells ? change : -change)));
    if (smells) this.#smells = smells;
    const strength = this.#scent;
    const outlook = {
      x: view.x,
      y: view.y,
      width: this.scale.width / view.tile,
      height: this.scale.height / view.tile,
    };
    haze
      .setVisible(strength > 0)
      .setPosition(view.x * TILE, view.y * TILE)
      .setDisplaySize((outlook.width + 2) * TILE, (outlook.height + 2) * TILE)
      .setAlpha(HAZE.alpha * strength);
    if (wind) drawWind(air, wind, outlook, { nowMs, motion, strength });
    if (strength > 0) drawScent(air, player.pos, this.#smells, { nowMs, motion, strength });
    for (const effect of effects) {
      drawEffect(air, effect, { sinceMs: nowMs - effect.startMs, motion });
    }
    this.#drawGlides(frame);
  }

  /** A delivered piece flies to the pile. Without motion it just lies there. */
  #drawGlides({ effects, nowMs, motion }: SceneFrame): void {
    const running = new Set<number>();
    for (const { id, pos, glide, startMs, kind } of motion ? effects : []) {
      const share = (nowMs - startMs) / EFFECT_MS[kind];
      if (!glide || share < 0 || share >= 1) continue;
      running.add(id);
      const name = thingName(glide.kind, false);
      const image =
        this.#glides.get(id) ?? this.add.image(0, 0, ATLAS, name).setOrigin(0).setDepth(AIR_DEPTH);
      this.#glides.set(id, image);
      const anchor = this.#anchors.get(name) ?? { x: 0, y: 0 };
      const eased = share * share * (3 - 2 * share);
      const height = 10 + Math.sin(share * Math.PI) * 16;
      image.setPosition(
        (pos.x + (glide.to.x - pos.x) * eased) * TILE - anchor.x,
        (pos.y + (glide.to.y - pos.y) * eased) * TILE - anchor.y - height * (1 - share),
      );
    }
    for (const [id, image] of this.#glides) {
      if (running.has(id)) continue;
      image.destroy();
      this.#glides.delete(id);
    }
  }

  /** Signs above heads: with whom the quest goes on, and what the prey has noticed. */
  #drawBadge(frame: SceneFrame): void {
    const badge = this.#badge;
    if (!badge) return;
    badge.clear();
    const cat = frame.cats.find(({ isSought }) => isSought);
    if (cat) drawBadge(badge, cat.pos, cat.young ? LOW_BADGE_HEIGHT : BADGE_HEIGHT, frame);
    for (const { id, pos, notice } of frame.prey) {
      const sinceMs = frame.nowMs - (this.#prey.get(id)?.noticedMs ?? 0);
      if (notice > 0) drawNotice(badge, pos, notice as 1 | 2, { sinceMs, motion: frame.motion });
    }
  }
}

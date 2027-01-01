import Phaser from 'phaser';
import { offsetOf } from '../../core/ids.ts';
import type { SceneCat, SceneFrame, SceneSmell, StageEvents } from '../../core/stage.ts';
import type { Vec2 } from '../../core/state.ts';
import { DETAIL_RULES } from '../../core/terrain.ts';
import { FrameCache } from '../cat/frame-cache.ts';
import type { Direction, Pose } from '../cat/pose.ts';
import { DIRECTIONS, POSE_FRAMES } from '../cat/pose.ts';
import type { CatFrame, Raster } from '../cat/render.ts';
import { ANCHOR, CELL, catKey, renderCat } from '../cat/render.ts';
import { giveOf } from './body.ts';
import { brushOn } from './brush.ts';
import { Camera } from './camera.ts';
import type { CritterPose } from './critters.ts';
import { CRITTER_FRAMES, CRITTER_KINDS, critterName, isCritter, paintCritter } from './critters.ts';
import type { Print } from './footfall.ts';
import { drawPrint, isOver } from './footfall.ts';
import { drawBeams, drawFallingLeaves, drawFireflies } from './glow.ts';
import { AROUND, DOT, paintGround, TILE } from './ground.ts';
import type { Light } from './light.ts';
import { Daylight, lightAt, litBy } from './light.ts';
import { moonlit } from './moon.ts';
import { materialAt, Paws, STRIDE } from './paws.ts';
import { paintProp, PROP_KINDS, propsOf, VARIANTS } from './props.ts';
import {
  drawAim,
  drawBadge,
  drawBond,
  drawCall,
  drawEffect,
  drawNotice,
  drawScent,
  drawTarget,
  drawWaypoint,
  drawWind,
  EFFECT_MS,
} from './signs.ts';
import type { Outlook, Pen } from './signs.ts';
import type { ThingKind } from './things.ts';
import { paintThing, THING_KINDS } from './things.ts';

const ATLAS = 'props';
const ATLAS_WIDTH = 1024;
/** Enough for a camp full of cats that walk about. */
export const CAT_FRAMES = 420;
const CANOPY_ALPHA = 0.3;
const EASE_MS = 80;
const SMALL_STRIDE = { walk: 0.45, flee: 0.9 };
/** Time per picture while a cat holds still. */
const BEAT_MS = { idle: 420, sit: 900, listen: 550, groom: 260, sleep: 1300, eat: 230, greet: 320 };
const SMALL_BEAT_MS = 280;
/** Pixels between the paws and the ground in the middle of a jump. */
const LEAP_HEIGHT = 7;
/** GDD §16.3: a catch holds the picture for a moment. The game goes on below. */
const FREEZE_MS = 60;
const SCENT_FADE_MS = 150;
/** GDD §16.3: the ground shows at most six steps in a second. */
const PRINT_MS = 170;
/** A caught animal lies at the paws for so much of the time, then the cat takes it up. */
const LYING = 0.55;
/** Prey never pops up or vanishes at once. */
const [COME_MS, GO_MS] = [300, 160];
/** Size of a shadow, and how much of it a kit has. */
const [SHADOW, SMALL] = [{ width: 24, height: 10 }, 0.62];
/** Tiles a prop may reach beyond its place. */
const REACH = 4;
const INK = 0x17241e;
/** Takes some color out of the world while the cat follows its nose. */
const HAZE = { color: 0x8f9a93, alpha: 0.32 };
/** Below the mark, or a full pile would hide it. The front lies on what is behind it. */
const THING_DEPTH = -2.5;
const MARK_DEPTH = -2;
const SHADOW_DEPTH = -1;
/** A thing rests in the middle of its mark. */
const THING_DROP = 4;
/** All above crowns and rocks. */
const [GLOW_DEPTH, HAZE_DEPTH, AIR_DEPTH, BADGE_DEPTH] = [1e6, 1e6 + 1, 1e6 + 2, 1e6 + 3];
/** Darkens everything alike where the browser cannot color single pictures. */
const VEIL = { color: 0x1b2b56, alpha: 0.4 };
/** This far above the paws of a cat or a kit. */
const [BADGE_HEIGHT, LOW_BADGE_HEIGHT] = [46, 34];

interface Standing extends Vec2 {
  image: Phaser.GameObjects.Image;
  isCanopy: boolean;
  /** In the picture or close to it. */
  isNear: boolean;
}
/** What is drawn anew for every picture. */
interface Layer {
  graphics: Phaser.GameObjects.Graphics;
  pen: Pen;
}
/** Something that changes its picture all the time. */
interface Dressed {
  image: Phaser.GameObjects.Image;
  key: string;
}
interface Walker extends Dressed {
  shadow: Phaser.GameObjects.Ellipse;
  /** Lies around the own cat at night. */
  moon?: Dressed;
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
  readonly #daylight = new Daylight();
  /** What the time of day makes of all colors. */
  #light: Light = lightAt(12 * 60, 'newleaf');
  /** Where the clan celebrates, or has just celebrated. */
  #feast: Vec2 | undefined;
  #veil: Phaser.GameObjects.Rectangle | undefined;
  /** Light itself: beams of the sun and fireflies. */
  #glow: Layer | undefined;
  #haze: Phaser.GameObjects.Rectangle | undefined;
  /** Below the cats. */
  #marks: Layer | undefined;
  /** Above everything: scents, wind and leaves, and the signs over heads. */
  #air: Layer | undefined;
  #badge: Layer | undefined;
  #anchors = new Map<string, Vec2>();
  #frames: FrameCache<string> | undefined;
  #lastMs = 0;
  /** The catch whose moment holds the picture. */
  #held: number | undefined;
  /** How far the world has given way to its scents, from 0 to 1, and what was there last. */
  #scent = 0;
  #smells: readonly SceneSmell[] = [];
  #shown: (Vec2 & { tile: number }) | undefined;
  readonly #paws = new Paws();
  #prints: Print[] = [];
  #printed = 0;
  readonly #onStep: StageEvents['onStep'];

  constructor(onStep: StageEvents['onStep']) {
    super('world');
    this.#onStep = onStep;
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
    this.#marks = this.#layer(MARK_DEPTH);
    if (this.#isCanvas) {
      this.#veil = this.add.rectangle(0, 0, 1, 1, VEIL.color).setDepth(GLOW_DEPTH);
    }
    this.#glow = this.#layer(GLOW_DEPTH);
    this.#glow.graphics.setBlendMode(Phaser.BlendModes.ADD);
    this.#haze = this.add.rectangle(0, 0, 1, 1, HAZE.color).setDepth(HAZE_DEPTH);
    this.#air = this.#layer(AIR_DEPTH);
    this.#badge = this.#layer(BADGE_DEPTH);
    this.scene.setVisible(false);
  }

  get #isCanvas(): boolean {
    return this.game.renderer.type === Phaser.CANVAS;
  }

  #layer(depth: number): Layer {
    const graphics = this.add.graphics().setDepth(depth);
    // A canvas has circles of its own, and there the triangles would show their edges.
    return { graphics, pen: this.#isCanvas ? graphics : brushOn(graphics) };
  }

  /** Empties a layer and draws on it. One without anything on it costs nothing. */
  #paint(layer: Layer | undefined, draw: (pen: Pen) => void): void {
    if (!layer) return;
    layer.graphics.clear();
    draw(layer.pen);
    layer.graphics.setVisible(layer.graphics.commandBuffer.length > 0);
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
    this.#feast = frame.feast ?? this.#feast;
    const light = this.#daylight.at({
      ...frame,
      isFeast: frame.feast !== undefined,
      isSpeech: frame.focus !== undefined,
    });
    const isNew = this.#zone !== frame.zone.id || light.land !== this.#light.land;
    this.#light = light;
    if (this.#zone !== frame.zone.id) this.#enter(frame);
    if (isNew) this.#shine();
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
      covers: frame.covers,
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
    const outlook = {
      x: view.x,
      y: view.y,
      width: this.scale.width / view.tile,
      height: this.scale.height / view.tile,
    };
    this.#drawGlow(frame, outlook);
    this.#drawAir(frame, outlook, passedMs);
    this.#drawBadge(frame);
  }

  /** Puts ground and scenery into the light of this minute. Everything else moves anyway. */
  #shine(): void {
    this.#ground?.setTint(this.#light.land);
    for (const { image } of this.#props) image.setTint(this.#light.land);
  }

  #drawGlow({ nowMs, motion, zone, season }: SceneFrame, outlook: Outlook): void {
    const { dark, beams } = this.#light;
    this.#veil
      ?.setVisible(dark > 0)
      .setAlpha(VEIL.alpha * dark)
      .setPosition(outlook.x * TILE, outlook.y * TILE)
      .setDisplaySize((outlook.width + 2) * TILE, (outlook.height + 2) * TILE);
    this.#paint(this.#glow, (pen) => {
      if (this.#feast && beams > 0) {
        drawBeams(pen, this.#feast, { nowMs, motion, strength: beams });
      }
      const isWarm = season === 'newleaf' || season === 'greenleaf';
      if (dark > 0 && isWarm) {
        drawFireflies(pen, { ...outlook, map: zone }, { nowMs, motion, strength: dark });
      }
    });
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
    this.#upload('ground', paintGround(zone, AROUND));
    this.#ground = this.add
      .image(-AROUND.left * TILE, -AROUND.above * TILE, 'ground')
      .setOrigin(0)
      .setScale(DOT)
      .setDepth(-10);
    this.#props = propsOf(zone, AROUND).map(({ kind, variant, x, y, depth }) => {
      const name = `${kind}/${variant}`;
      const anchor = this.#anchors.get(name) ?? { x: 0, y: 0 };
      const place = { x: x - anchor.x, y: y - anchor.y };
      // Not in the list of what is drawn until it comes near. Phaser sorts that all the time.
      const image = new Phaser.GameObjects.Image(this, place.x, place.y, ATLAS, name)
        .setOrigin(0)
        .setDepth(depth);
      const isCanopy = kind !== 'cliff' && DETAIL_RULES[kind].canopy === true;
      return { ...place, image, isCanopy, isNear: false };
    });
    if (motion) this.cameras.main.fadeIn(220, 20, 33, 29);
    this.#zone = zone.id;
    for (const { image } of [...this.#prey.values(), ...this.#gone]) image.destroy();
    this.#prey.clear();
    this.#gone = [];
    this.#prints = [];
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
        .setDepth(THING_DEPTH + pos.y / 1000)
        .setTint(this.#light.things);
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
        .setTint(this.#light.life)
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
    for (const [id, walker] of this.#cats) {
      if (present.has(id)) continue;
      walker.shadow.destroy();
      for (const { image, key } of [walker, walker.moon ?? []].flat()) {
        image.destroy();
        // Whoever was never near enough has no picture yet.
        if (key) this.#frames?.release(key);
      }
      this.#cats.delete(id);
    }
    frame.cats.forEach((cat, index) => {
      const known = this.#cats.get(cat.id);
      const walker: Walker = known ?? {
        ...this.#undressed(),
        shadow: this.add
          .ellipse(0, 0, SHADOW.width, SHADOW.height, INK, 0.28)
          .setScale(cat.young ? SMALL : 1)
          .setDepth(SHADOW_DEPTH),
        pos: cat.pos,
        walked: 0,
        lateMs: offsetOf(cat.id, 4000),
      };
      this.#cats.set(cat.id, walker);
      const step = Math.hypot(cat.pos.x - walker.pos.x, cat.pos.y - walker.pos.y);
      walker.walked += step < 1 ? step : 0;
      walker.pos = cat.pos;
      if (index === 0) this.#tread(walker, cat, frame);
      // Pictures are drawn when somebody can see them.
      const isNear = this.#isNear(cat.pos, view);
      walker.image.setVisible(isNear);
      walker.shadow.setVisible(isNear);
      if (!isNear) return;
      const picture = this.#pictureOf(walker, cat, frame, index === 0 && frame.outline);
      const key = catKey(cat.look, picture);
      this.#dress(walker, key, () => renderCat(cat.look, picture));
      const snap = (value: number) => (Math.round(value * tile) / tile) * TILE;
      const [x, y] = [snap(cat.pos.x), snap(cat.pos.y)];
      const isUp = frame.motion && cat.leap?.phase === 'air';
      const lift = isUp ? Math.sin((cat.leap?.share ?? 0) * Math.PI) * LEAP_HEIGHT : 0;
      const isGiving = frame.motion && index === 0;
      const { shift, scale } = giveOf(isGiving ? frame.effects : [], cat.facing, frame.nowMs);
      // IDs decide between cats at the same height, so they never flicker.
      const depth = cat.pos.y * TILE + order.indexOf(cat.id) / 1000;
      const place = (image: Phaser.GameObjects.Image) =>
        image.setPosition(x + shift.x, y + shift.y - lift).setScale(scale.x, scale.y);
      place(walker.image).setDepth(depth).setTint(this.#light.life);
      walker.shadow.setPosition(x + shift.x, y + shift.y + 1);
      if (index > 0) return;
      // The outline of the settings is brighter and goes all around.
      const moonlight = frame.outline ? 0 : this.#light.dark;
      if (moonlight > 0) {
        walker.moon ??= this.#undressed();
        this.#dress(walker.moon, `${key}/moon`, () => moonlit(renderCat(cat.look, picture)));
        place(walker.moon.image)
          .setDepth(depth - 1 / 2000)
          .setAlpha(moonlight);
      }
      walker.moon?.image.setVisible(moonlight > 0);
    });
  }

  #undressed(): Dressed {
    const image = this.add.image(0, 0, ATLAS).setOrigin(ANCHOR.x / CELL, ANCHOR.y / CELL);
    return { image, key: '' };
  }
  /** Changes a picture. Each is painted once and then kept for a while. */
  #dress(dressed: Dressed, key: string, paint: () => Raster): void {
    if (key === dressed.key) return;
    this.#frames?.acquire(key, () => {
      this.#upload(key, paint());
      return key;
    });
    dressed.image.setTexture(key);
    if (dressed.key) this.#frames?.release(dressed.key);
    dressed.key = key;
  }

  /** Tells about every paw that touches the ground, also after a jump. */
  #tread(
    { walked }: Walker,
    { pos, facing, gait, moving, leap }: SceneCat,
    { zone, nowMs, motion }: SceneFrame,
  ): void {
    const tread = this.#paws.touch(
      moving && gait !== 'idle' ? gait : undefined,
      walked,
      leap?.phase,
    );
    this.#prints = this.#prints.filter((print) => motion && !isOver(print, nowMs));
    if (!tread) return;
    const step = { material: materialAt(zone, pos), tread };
    this.#onStep(step);
    const last = this.#prints.at(-1)?.startMs ?? -Infinity;
    if (!motion || nowMs - last < PRINT_MS) return;
    this.#printed += 1;
    this.#prints.push({ ...step, pos, facing, startMs: nowMs, index: this.#printed });
  }

  #pictureOf(walker: Walker, cat: SceneCat, frame: SceneFrame, rim: boolean): CatFrame {
    let pose: Pose = 'idle';
    let phase = 0;
    if (cat.leap) {
      pose = 'pounce';
      phase = leapFrame(cat.leap);
    } else if (!cat.rest && (cat.moving || cat.gait === 'crouch')) {
      const tread = cat.gait === 'idle' ? 'walk' : cat.gait;
      pose = tread === 'sprint' ? 'run' : tread;
      if (cat.moving) phase = Math.floor((walker.walked / STRIDE[tread]) * POSE_FRAMES[pose]);
    } else {
      // Without motion a raised paw would stay in the air, and an ear at the side.
      const isBusy = cat.rest === 'groom' || cat.rest === 'listen';
      const rest = isBusy && !frame.motion ? 'sit' : (cat.rest ?? 'idle');
      pose = rest;
      if (frame.motion) phase = Math.floor((frame.nowMs + walker.lateMs) / BEAT_MS[rest]);
    }
    return {
      pose,
      frame: phase % POSE_FRAMES[pose],
      direction: directionOf(cat.facing),
      rim,
      young: cat.young === true,
    };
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
    for (const prop of this.#props) {
      const isNear = Math.abs(prop.x - cx) < halfWidth && Math.abs(prop.y - cy) < halfHeight;
      if (isNear !== prop.isNear) {
        prop.isNear = isNear;
        if (isNear) prop.image.addToDisplayList();
        else prop.image.removeFromDisplayList();
      }
      if (!isNear || !prop.isCanopy) continue;
      const { image } = prop;
      const covers = hidden.some(
        ({ x, y }) =>
          y < image.depth && y > prop.y && x + 14 > prop.x && x - 14 < prop.x + image.width,
      );
      const goal = covers ? CANOPY_ALPHA : 1;
      const alpha = image.alpha + (goal - image.alpha) * share;
      image.setAlpha(Math.abs(goal - alpha) < 0.02 ? goal : alpha);
    }
  }

  /** What lies on the ground: the target, the way and where a jump would end. */
  #drawMarks(frame: SceneFrame): void {
    const { target, waypoint, aim, cats, nowMs } = frame;
    this.#paint(this.#marks, (pen) => {
      for (const print of this.#prints) drawPrint(pen, print, nowMs, this.#light.land);
      if (target) drawTarget(pen, target, frame);
      if (waypoint) drawWaypoint(pen, waypoint);
      if (aim && cats[0]) drawAim(pen, cats[0].pos, aim);
    });
  }

  /** Everything that floats: scents, wind, leaves and what glides to the pile. */
  #drawAir(frame: SceneFrame, outlook: Outlook, passedMs: number): void {
    const { nowMs, motion, smells, wind, effects, cats, feast } = frame;
    const [haze, player] = [this.#haze, cats[0]];
    if (!haze || !player) return;
    const change = passedMs / SCENT_FADE_MS;
    this.#scent = Math.min(1, Math.max(0, this.#scent + (smells ? change : -change)));
    if (smells) this.#smells = smells;
    const strength = this.#scent;
    haze
      .setVisible(strength > 0)
      .setFillStyle(litBy(HAZE.color, this.#light.land))
      .setPosition(outlook.x * TILE, outlook.y * TILE)
      .setDisplaySize((outlook.width + 2) * TILE, (outlook.height + 2) * TILE)
      .setAlpha(HAZE.alpha * strength);
    this.#paint(this.#air, (pen) => {
      if (feast) drawFallingLeaves(pen, feast, { nowMs, motion });
      if (wind) drawWind(pen, wind, outlook, { nowMs, motion, strength });
      if (strength > 0) drawScent(pen, player.pos, this.#smells, { nowMs, motion, strength });
      for (const effect of effects) {
        drawEffect(pen, effect, { sinceMs: nowMs - effect.startMs, motion });
      }
    });
    this.#drawGlides(frame);
  }

  /**
   * A delivered piece flies to the pile, a caught one from the ground to the cat. Without
   * motion the first just lies there, and the second stays where it has been caught.
   */
  #drawGlides({ effects, nowMs, motion }: SceneFrame): void {
    const running = new Set<number>();
    for (const { id, pos, glide, startMs, kind } of effects) {
      const since = (nowMs - startMs) / EFFECT_MS[kind];
      if (!glide || since < 0 || since >= 1 || (!motion && kind === 'delivered')) continue;
      const isCatch = kind === 'caught';
      const isLying = isCatch && (!motion || since < LYING);
      const share = isLying ? 0 : isCatch ? (since - LYING) / (1 - LYING) : since;
      running.add(id);
      const name = thingName(glide.kind, false);
      const image =
        this.#glides.get(id) ?? this.add.image(0, 0, ATLAS, name).setOrigin(0).setDepth(AIR_DEPTH);
      image.setTint(this.#light.life);
      this.#glides.set(id, image);
      const anchor = this.#anchors.get(name) ?? { x: 0, y: 0 };
      const eased = share * share * (3 - 2 * share);
      // Up from the ground into the mouth, or out of the bag down onto the pile.
      const height = isCatch ? eased * 12 : (10 + Math.sin(share * Math.PI) * 16) * (1 - share);
      image.setPosition(
        (pos.x + (glide.to.x - pos.x) * eased) * TILE - anchor.x,
        (pos.y + (glide.to.y - pos.y) * eased) * TILE - anchor.y - height,
      );
      if (isCatch) image.setAlpha(Math.min(1, (1 - share) * 3));
    }
    for (const [id, image] of this.#glides) {
      if (running.has(id)) continue;
      image.destroy();
      this.#glides.delete(id);
    }
  }

  /** Signs above heads: with whom the quest goes on, and what the prey has noticed. */
  #drawBadge({ cats, effects, prey, nowMs, motion }: SceneFrame): void {
    const heightOf = ({ young }: SceneCat) => (young ? LOW_BADGE_HEIGHT : BADGE_HEIGHT);
    this.#paint(this.#badge, (pen) => {
      for (const cat of cats) {
        const { id, pos } = cat;
        if (cat.isSought) drawBadge(pen, pos, heightOf(cat), { nowMs, motion });
        if (!cat.isCalling) continue;
        drawCall(pen, pos, heightOf(cat) - 8, { nowMs, motion, lateMs: offsetOf(id, 900) });
      }
      for (const { kind, cat: friend, startMs } of effects) {
        const at = kind === 'bond' && cats.find(({ id }) => id === friend);
        if (at) drawBond(pen, at.pos, heightOf(at), { sinceMs: nowMs - startMs, motion });
      }
      for (const { id, pos, notice } of prey) {
        const sinceMs = nowMs - (this.#prey.get(id)?.noticedMs ?? 0);
        if (notice > 0) drawNotice(pen, pos, notice as 1 | 2, { sinceMs, motion });
      }
    });
  }
}

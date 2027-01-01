import type { Stroke } from './pen.ts';

/** Something in the picture, as the scene has left it. */
export class FakeObject {
  readonly kind: string;
  texture = '';
  frame = '';
  x = 0;
  y = 0;
  width = 32;
  tint = 0xffffff;
  alpha = 1;
  depth = 0;
  scale = { x: 1, y: 1 };
  blend = 0;
  fill = 0;
  isVisible = true;
  isGone = false;
  /** What has been drawn on it since it was last empty. Phaser looks at it as well. */
  commandBuffer: Stroke[] = [];

  constructor(kind: string) {
    this.kind = kind;
    for (const name of ['fillStyle', 'lineStyle', 'fillCircle', 'fillEllipse', 'fillPoints']) {
      this.#draws(name);
    }
    for (const name of ['strokeEllipse', 'lineBetween', 'fillTriangle']) this.#draws(name);
  }
  #draws(name: string) {
    const draw = (...args: unknown[]) =>
      this.commandBuffer.push({ name, args: structuredClone(args) } as Stroke);
    Object.assign(this, { [name]: draw });
  }
  #with(changes: Partial<FakeObject>): this {
    return Object.assign(this, changes);
  }
  setOrigin = () => this;
  setDisplaySize = () => this;
  setPosition = (x: number, y: number) => this.#with({ x, y });
  setTexture = (texture: string) => this.#with({ texture });
  setFrame = (frame: string) => this.#with({ frame });
  setTint = (tint: number) => this.#with({ tint });
  setAlpha = (alpha: number) => this.#with({ alpha });
  setDepth = (depth: number) => this.#with({ depth });
  setScale = (x: number, y = x) => this.#with({ scale: { x, y } });
  setVisible = (isVisible: boolean) => this.#with({ isVisible });
  setBlendMode = (blend: number) => this.#with({ blend });
  setFillStyle = (fill: number) => this.#with({ fill });
  addToDisplayList = () => this;
  removeFromDisplayList = () => this;
  clear = () => this.#with({ commandBuffer: [] });
  destroy = () => this.#with({ isGone: true });
}

/** As much of a scene of Phaser as the world needs. Nobody sees it, but all of it can be read. */
class FakeScene {
  /** Kind of the renderer for the next scene. */
  static renderer = 2;
  readonly all: FakeObject[] = [];
  readonly scale = { width: 960, height: 540 };
  readonly game = { renderer: { type: FakeScene.renderer } };
  readonly scene = { setVisible: () => undefined };

  make(kind: string, fields: Partial<FakeObject> = {}): FakeObject {
    const object = Object.assign(new FakeObject(kind), fields);
    this.all.push(object);
    return object;
  }
  readonly add = {
    image: (x: number, y: number, texture: string, frame = '') =>
      this.make('image', { x, y, texture, frame }),
    rectangle: () => this.make('rectangle'),
    ellipse: () => this.make('ellipse'),
    graphics: () => this.make('graphics'),
  };
  /** How large each painted picture is. */
  readonly pictures = new Map<string, { width: number; height: number }>();
  readonly textures = {
    exists: (key: string) => this.pictures.has(key),
    remove: (key: string) => this.pictures.delete(key),
    createCanvas: (key: string, width: number, height: number) => {
      // Like the real one: the old picture has to go first.
      if (this.pictures.has(key)) return null;
      this.pictures.set(key, { width, height });
      const context = { putImageData: () => undefined };
      const nothing = () => undefined;
      return { context, refresh: nothing, setFilter: nothing, add: nothing };
    },
  };
  readonly cameras = {
    main: {
      x: 0,
      y: 0,
      zoom: 1,
      fadeIn: () => undefined,
      setZoom(zoom: number) {
        return Object.assign(this, { zoom });
      },
      centerOn(x: number, y: number) {
        return Object.assign(this, { x, y });
      },
    },
  };
}
class FakeImage extends FakeObject {
  constructor(scene: FakeScene, x: number, y: number, texture: string, frame: string) {
    super('image');
    Object.assign(this, { x, y, texture, frame });
    scene.all.push(this);
  }
}

/** Takes the place of the module. The world scene knows nothing else of it. */
export const phaser = {
  Scene: FakeScene,
  GameObjects: { Image: FakeImage },
  Textures: { FilterMode: { NEAREST: 1 } },
  BlendModes: { ADD: 1 },
  CANVAS: 1,
  WEBGL: 2,
};
export type { FakeScene };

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
  clear = () => this.#with({ commandBuffer: [] });
  destroy = () => this.#with({ isGone: true });
}

/** Many pictures of one atlas in the same depth. */
class FakeBlitter extends FakeObject {
  readonly children = { list: [] as FakeBob[] };
  readonly #scene: FakeScene;
  constructor(scene: FakeScene, texture: string) {
    super('blitter');
    this.#scene = scene;
    this.texture = texture;
  }
  create = (x: number, y: number, frame: string) => {
    const bob = new FakeBob(this).reset(x, y, frame);
    this.#scene.all.push(bob);
    this.children.list.push(bob);
    return bob;
  };
}
class FakeBob extends FakeObject {
  readonly parent: FakeBlitter;
  constructor(parent: FakeBlitter) {
    super('bob');
    this.parent = parent;
    this.texture = parent.texture;
  }
  reset = (x: number, y: number, frame: string) =>
    Object.assign(this, { x, y, frame, alpha: 1, isVisible: true });
}

/** As much of a scene of Phaser as the world needs. Nobody sees it, but all of it can be read. */
class FakeScene {
  /** Kind of the renderer for the next scene. */
  static renderer = 2;
  readonly all: FakeObject[] = [];
  readonly scale = { width: 960, height: 540 };
  readonly game = {
    renderer: {
      type: FakeScene.renderer,
      // Only a renderer for the graphics card has this.
      ...(FakeScene.renderer === 2 && {
        gl: {},
        createTexture2D: (...args: unknown[]) => ({ width: args[7], height: args[8] }),
      }),
    },
  };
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
    blitter: (_x: number, _y: number, texture: string) => {
      const blitter = new FakeBlitter(this, texture);
      this.all.push(blitter);
      return blitter;
    },
  };
  /** How large each painted picture is. */
  readonly pictures = new Map<string, { width: number; height: number }>();
  /** Parts of these pictures, each with its name. */
  readonly #frames = new Map<string, { width: number; height: number }>();
  readonly textures = {
    exists: (key: string) => this.pictures.has(key),
    remove: (key: string) => this.pictures.delete(key),
    getFrame: (key: string, name: string) => this.#frames.get(`${key}/${name}`),
    createCanvas: (key: string, width: number, height: number) => {
      // Like the real one: the old picture has to go first.
      if (this.pictures.has(key)) return null;
      this.pictures.set(key, { width, height });
      const context = { putImageData: () => undefined };
      const nothing = () => undefined;
      const add = (name: string, ...[, , , wide, high]: number[]) =>
        this.#frames.set(`${key}/${name}`, { width: wide ?? 0, height: high ?? 0 });
      return { context, refresh: nothing, setFilter: nothing, add };
    },
    addUint8Array: (key: string, data: Uint8Array, width: number, height: number) => {
      if (this.pictures.has(key) || data.length !== width * height * 4) return null;
      this.pictures.set(key, { width, height });
      return {};
    },
    addGLTexture: (key: string, { width, height }: { width: number; height: number }) => {
      if (this.pictures.has(key)) return null;
      this.pictures.set(key, { width, height });
      return {};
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
/** Takes the place of the module. The world scene knows nothing else of it. */
export const phaser = {
  Scene: FakeScene,
  Textures: { FilterMode: { NEAREST: 1 } },
  BlendModes: { ADD: 1 },
  CANVAS: 1,
  WEBGL: 2,
};
export type { FakeBlitter, FakeBob, FakeScene };

import type { Raster } from '../cat/render.ts';
import { DOT } from './ground.ts';
import { hills } from './noise.ts';

export interface Prop {
  raster: Raster;
  /** Point that stands on the center of the tile's lower edge. */
  anchor: { x: number; y: number };
}
export type Shades = readonly [dark: number, low: number, middle: number, light: number];
const OUTLINE = 0x18231d;
/** Light grey that everything old fades to. */
const FADED = 0xc4beb0;

/** Dots of one picture, 0 where it stays clear. */
export class Sketch {
  readonly #dots: Uint32Array;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.#dots = new Uint32Array(width * height);
  }

  dot(x: number, y: number, color: number): void {
    const [column, row] = [Math.round(x), Math.round(y)];
    if (column < 0 || row < 0 || column >= this.width || row >= this.height) return;
    this.#dots[row * this.width + column] = 0xff000000 | color;
  }

  box(x: number, y: number, width: number, height: number, color: number): void {
    for (let row = 0; row < height; row += 1)
      for (let column = 0; column < width; column += 1) this.dot(x + column, y + row, color);
  }

  line(x: number, y: number, toX: number, toY: number, color: number): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(toX - x), Math.abs(toY - y))));
    for (let at = 0; at <= steps; at += 1)
      this.dot(x + ((toX - x) * at) / steps, y + ((toY - y) * at) / steps, color);
  }

  /** Uneven round mass, lit from the upper left. */
  blob(x: number, y: number, rx: number, ry: number, shades: Shades, salt: number): void {
    for (let row = Math.floor(y - ry - 1); row <= y + ry + 1; row += 1) {
      for (let column = Math.floor(x - rx - 1); column <= x + rx + 1; column += 1) {
        const [u, v] = [(column - x) / rx, (row - y) / ry];
        const edge = 0.82 + hills(column, row, 3, salt) * 0.36;
        if (u * u + v * v > edge * edge) continue;
        const clump = (hills(column, row, 2.6, salt + 1) - 0.5) * 1.5;
        const light = 1.65 - u * 0.75 - v * 1.25 + clump;
        this.dot(column, row, shades[Math.min(3, Math.max(0, Math.floor(light)))] ?? 0);
      }
    }
  }

  /** Dark rim on all clear dots that touch the picture. */
  rim(color = OUTLINE): void {
    const before = this.#dots.slice();
    const filled = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < this.width && y < this.height && before[y * this.width + x] !== 0;
    for (let y = 0; y < this.height; y += 1)
      for (let x = 0; x < this.width; x += 1)
        if (
          !filled(x, y) &&
          (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))
        )
          this.dot(x, y, color);
  }

  /** Soft shadow under the picture. */
  shadow(x: number, y: number, rx: number, ry: number): void {
    for (let row = Math.floor(y - ry); row <= y + ry; row += 1)
      for (let column = Math.floor(x - rx); column <= x + rx; column += 1) {
        const at = row * this.width + column;
        if (row < 0 || column < 0 || row >= this.height || column >= this.width) continue;
        if (((column - x) / rx) ** 2 + ((row - y) / ry) ** 2 <= 1 && this.#dots[at] === 0)
          this.#dots[at] = 0x4a0d1712;
      }
  }

  /** Takes most of the color out. Shadows stay. */
  fade(): void {
    this.#dots.forEach((dot, at) => {
      if (dot >>> 24 !== 255) return;
      const channels = [16, 8, 0].map((shift) => (dot >> shift) & 255);
      const grey = channels.reduce((sum, value) => sum + value, 0) / 3;
      const faded = channels.map((value, index) => {
        const goal = (FADED >> (16 - index * 8)) & 255;
        return Math.round((value * 0.35 + grey * 0.65) * 0.6 + goal * 0.4);
      });
      const [red = 0, green = 0, blue = 0] = faded;
      this.#dots[at] = 0xff000000 | (red << 16) | (green << 8) | blue;
    });
  }

  /** `size` is the width of one dot in pixels. */
  raster(size = DOT): Raster {
    const [width, height] = [this.width * size, this.height * size];
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1)
      for (let x = 0; x < width; x += 1) {
        const dot = this.#dots[Math.floor(y / size) * this.width + Math.floor(x / size)] ?? 0;
        data.set([(dot >> 16) & 255, (dot >> 8) & 255, dot & 255, dot >>> 24], (y * width + x) * 4);
      }
    return { width, height, data };
  }
}

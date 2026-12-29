import type {
  Area,
  HerbSpotDef,
  MarkerDef,
  Place,
  PoiDef,
  SocketDef,
  SocketTag,
  SpawnDef,
  SpawnTag,
  ZoneMap,
} from '../../core/content.ts';
import type { ClanId, ForeignClan, Herb, ZoneId } from '../../core/state.ts';
import type { Detail, Ground } from '../../core/terrain.ts';
import { DETAILS, GROUNDS } from '../../core/terrain.ts';
import { portals } from '../portals.ts';

type Point = readonly [x: number, y: number];
export interface Brush {
  ground?: Ground;
  detail?: Detail;
}
interface Scatter {
  /** Repeated names make a kind more common. */
  details: readonly Detail[];
  /** Share of tiles from 0 to 1. */
  density: number;
  on: readonly Ground[];
}
export interface ZoneContent {
  id: ZoneId;
  width: number;
  height: number;
  map: ZoneMap;
  foreign?: Area & { clan: ForeignClan };
  pois: PoiDef[];
  sockets: SocketDef[];
  markers: MarkerDef[];
  herbSpots: HerbSpotDef[];
  spawns: SpawnDef[];
}

/** Same numbers for the same tile on every device. */
function noise(seed: number, x: number, y: number): number {
  let hash = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  hash = Math.imul(hash ^ x, 0xc2b2ae35);
  hash = Math.imul(hash ^ (hash >>> 13) ^ y, 0x27d4eb2f);
  return ((hash ^ (hash >>> 15)) >>> 0) / 2 ** 32;
}

/** Draws one zone in whole tiles. Later strokes cover earlier ones. */
export class ZoneAuthor {
  readonly content: ZoneContent;
  private readonly seed: number;

  constructor(id: ZoneId, width: number, height: number, base: Ground, seed: number) {
    const ground = new Uint8Array(width * height).fill(GROUNDS.indexOf(base));
    const detail = new Uint8Array(width * height);
    this.seed = seed;
    this.content = {
      id,
      width,
      height,
      map: { ground, detail },
      pois: [],
      sockets: [],
      markers: [],
      herbSpots: [],
      spawns: [],
    };
  }

  private fill(covers: (x: number, y: number) => boolean, { ground, detail }: Brush): void {
    const { width, height, map } = this.content;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (!covers(x, y)) continue;
        if (ground) map.ground[y * width + x] = GROUNDS.indexOf(ground);
        if (detail) map.detail[y * width + x] = DETAILS.indexOf(detail);
      }
    }
  }

  rect(left: number, top: number, width: number, height: number, brush: Brush): void {
    this.fill((x, y) => x >= left && y >= top && x < left + width && y < top + height, brush);
  }
  /** Tiles whose centre lies in the oval, or in the ring between `inner` and 1. */
  oval([cx, cy]: Point, rx: number, ry: number, brush: Brush, inner = 0): void {
    this.fill((x, y) => {
      const [dx, dy] = [(x - cx) / rx, (y - cy) / ry];
      const distance = dx * dx + dy * dy;
      return distance <= 1 && distance >= inner * inner;
    }, brush);
  }
  /** Band around a line through the points. */
  stroke(points: readonly Point[], radius: number, brush: Brush): void {
    points.slice(1).forEach(([bx, by], index) => {
      const [ax, ay] = points[index] ?? [bx, by];
      const [dx, dy] = [bx - ax, by - ay];
      const length = dx * dx + dy * dy || 1;
      this.fill((x, y) => {
        const along = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length));
        const [ex, ey] = [x - ax - dx * along, y - ay - dy * along];
        return ex * ex + ey * ey <= radius * radius;
      }, brush);
    });
  }
  /** A trodden way without obstacles. */
  trail(points: readonly Point[], radius = 1.2): void {
    this.stroke(points, radius + 0.8, { detail: 'none' });
    this.stroke(points, radius, { ground: 'path' });
  }
  /** Loose plants on the given grounds. Runs before trails and landmarks. */
  scatter({ details, density, on }: Scatter): void {
    const { width, map } = this.content;
    const salt = this.seed + details.length * 131 + Math.floor(density * 1000);
    map.detail.forEach((existing, tile) => {
      const [x, y] = [tile % width, Math.floor(tile / width)];
      const ground = GROUNDS[map.ground[tile] ?? 0];
      if (existing !== 0 || !ground || !on.includes(ground)) return;
      if (noise(salt, x, y) >= density) return;
      const kind = details[Math.floor(noise(salt + 1, x, y) * details.length)] ?? 'none';
      map.detail[tile] = DETAILS.indexOf(kind);
    });
  }
  /** Soft patches of another ground. */
  patches(ground: Ground, share: number, size = 6): void {
    const at = (x: number, y: number) => noise(this.seed + 77, x, y);
    this.fill(
      (x, y) => {
        const [column, row] = [Math.floor(x / size), Math.floor(y / size)];
        const [u, v] = [(x % size) / size, (y % size) / size];
        const top = at(column, row) * (1 - u) + at(column + 1, row) * u;
        const bottom = at(column, row + 1) * (1 - u) + at(column + 1, row + 1) * u;
        return top * (1 - v) + bottom * v < share;
      },
      { ground },
    );
  }
  /** Closes the map with an uneven wall and opens it at every portal. */
  border(detail: Detail, depth = 2): void {
    const { id, width, height } = this.content;
    this.fill(
      (x, y) => {
        const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
        return edge < depth || (edge === depth && noise(this.seed + 5, x, y) < 0.5);
      },
      { detail },
    );
    for (const { zone, side, offset, width: opening } of portals) {
      if (zone !== id) continue;
      const long = depth + 5;
      const brush: Brush = { ground: 'path', detail: 'none' };
      if (side === 'north') this.rect(offset, 0, opening, long, brush);
      if (side === 'south') this.rect(offset, height - long, opening, long, brush);
      if (side === 'west') this.rect(0, offset, long, opening, brush);
      if (side === 'east') this.rect(width - long, offset, long, opening, brush);
    }
  }
  clear(center: Point, radius: number): void {
    this.oval(center, radius, radius, { detail: 'none' });
  }

  private place(id: string, [x, y]: Point): Place {
    return { id, zone: this.content.id, x: x + 0.5, y: y + 0.5 };
  }
  poi(id: string, icon: PoiDef['icon'], at: Point): void {
    const texts = { labelKey: `poi.${id}`, textKey: `poi.${id}.text` };
    this.content.pois.push({ ...this.place(id, at), ...texts, icon });
  }
  /** Numbered from 1 when there are several. */
  sockets(tag: SocketTag, name: string, ...points: Point[]): void {
    points.forEach((at, index) => {
      this.clear(at, 0.5);
      const id = points.length > 1 ? `${name}${index + 1}` : name;
      this.content.sockets.push({ ...this.place(id, at), tag });
    });
  }
  marker(id: string, clan: ForeignClan, at: Point): void {
    this.clear(at, 1.5);
    this.content.markers.push({ ...this.place(id, at), clan });
  }
  herb(id: string, herb: Herb, at: Point): void {
    this.clear(at, 1);
    this.content.herbSpots.push({ ...this.place(id, at), herb });
  }
  spawns(tags: SpawnTag[], points: readonly Point[], clan: ClanId = 'thunder'): void {
    for (const at of points) {
      this.clear(at, 1);
      const { id: zone, spawns } = this.content;
      spawns.push({ ...this.place(`${zone}Spawn${spawns.length + 1}`, at), clan, tags });
    }
  }
}

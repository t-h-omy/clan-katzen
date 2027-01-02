/** Writes review sheets to a folder: node scripts/assets/contact-sheets.ts [folder] */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { npcs } from '../../src/game/content/npcs.ts';
import { DEFAULT_APPEARANCE } from '../../src/game/core/creator.ts';
import type { Appearance } from '../../src/game/core/state.ts';
import { APPEARANCE_OPTIONS } from '../../src/game/core/state.ts';
import type { Pose } from '../../src/game/presentation/cat/pose.ts';
import { DIRECTIONS, POSE_FRAMES } from '../../src/game/presentation/cat/pose.ts';
import type { Raster } from '../../src/game/presentation/cat/render.ts';
import { renderCat, renderPortrait } from '../../src/game/presentation/cat/render.ts';
import { BALL_FRAMES, paintBall } from '../../src/game/presentation/world/ball.ts';
import {
  CRITTER_FRAMES,
  CRITTER_KINDS,
  paintCritter,
} from '../../src/game/presentation/world/critters.ts';
import type { CritterPose } from '../../src/game/presentation/world/critters.ts';
import { paintProp, PROP_KINDS, VARIANTS } from '../../src/game/presentation/world/props.ts';
import { paintThing, THING_KINDS } from '../../src/game/presentation/world/things.ts';
import { encodePng } from './png.ts';

const folder = process.argv[2] ?? 'test-results/contact-sheets';
const GROUND = [0x6f, 0x86, 0x55];

/** Rows of rasters on grass green, enlarged without smoothing. */
function sheet(rows: Raster[][], zoom: number): Raster {
  const cell = Math.max(...rows.flat().map(({ width }) => width));
  const width = Math.max(...rows.map((row) => row.length)) * cell * zoom;
  const height = rows.length * cell * zoom;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [px, py] = [Math.floor(x / zoom), Math.floor(y / zoom)];
      const raster = rows[Math.floor(py / cell)]?.[Math.floor(px / cell)];
      const isInside = raster !== undefined && px % cell < raster.width;
      const from = isInside ? ((py % cell) * raster.width + (px % cell)) * 4 : 0;
      const share = isInside ? (raster.data[from + 3] ?? 0) / 255 : 0;
      const at = (y * width + x) * 4;
      GROUND.forEach((ground, channel) => {
        const color = share > 0 ? (raster?.data[from + channel] ?? 0) : 0;
        data[at + channel] = ground + (color - ground) * share;
      });
      data[at + 3] = 255;
    }
  }
  return { width, height, data };
}

const look = (changes: Partial<Appearance>): Appearance => ({ ...DEFAULT_APPEARANCE, ...changes });
mkdirSync(folder, { recursive: true });
const save = (name: string, rows: Raster[][], zoom = 3) => {
  writeFileSync(join(folder, `${name}.png`), encodePng(sheet(rows, zoom)));
  console.log(join(folder, `${name}.png`));
};

const poses = Object.keys(POSE_FRAMES) as Pose[];
const sample = look({
  baseColor: 'ginger',
  pattern: 'tabby',
  patternColor: 'brown',
  rightEye: 'blue',
});
save(
  'poses',
  poses.flatMap((pose) =>
    [DIRECTIONS.slice(0, 2), DIRECTIONS.slice(2)].map((pair) =>
      pair.flatMap((direction) =>
        Array.from({ length: POSE_FRAMES[pose] }, (_, frame) =>
          renderCat(sample, { pose, frame, direction }),
        ),
      ),
    ),
  ),
  2,
);

const views = (appearance: Appearance) => [
  renderPortrait(appearance),
  ...DIRECTIONS.map((direction) => renderCat(appearance, { pose: 'idle', frame: 0, direction })),
];
for (const [option, values] of Object.entries(APPEARANCE_OPTIONS)) {
  const extra =
    option === 'patternColor' || option === 'pattern'
      ? { baseColor: 'gray' as const, pattern: 'tabby' as const }
      : {};
  save(
    `option-${option}`,
    values.map((value) => views(look({ ...extra, [option]: value }))),
  );
}
// Every cat of the clan from all sides and in its quiet moments, two sheets of eight.
for (const part of [0, 1]) {
  save(
    `cast-${String(part + 1)}`,
    npcs.slice(part * 8, part * 8 + 8).map(({ look: own, role }) => {
      const young = role === 'kit';
      return [
        renderPortrait(own, young),
        ...DIRECTIONS.map((direction) =>
          renderCat(own, { pose: 'idle', frame: 0, direction, young }),
        ),
        ...(['walk', 'sit', 'groom', 'sleep', 'eat'] as const).map((pose) =>
          renderCat(own, { pose, frame: 1, direction: pose === 'walk' ? 'east' : 'south', young }),
        ),
      ];
    }),
    2,
  );
}
save(
  'coats',
  APPEARANCE_OPTIONS.pattern.map((pattern) =>
    APPEARANCE_OPTIONS.baseColor.map((baseColor) =>
      renderCat(
        look({ baseColor, pattern, patternColor: baseColor === 'white' ? 'gray' : 'white' }),
        { pose: 'walk', frame: 1, direction: 'east' },
      ),
    ),
  ),
);
save(
  'pairs',
  APPEARANCE_OPTIONS.baseColor.map((baseColor) =>
    APPEARANCE_OPTIONS.patternColor.map((patternColor) =>
      renderCat(look({ baseColor, pattern: 'tabby', patternColor }), {
        pose: 'idle',
        frame: 0,
        direction: 'east',
      }),
    ),
  ),
  2,
);
save(
  'world-props',
  PROP_KINDS.map((kind) =>
    Array.from({ length: VARIANTS }, (_, variant) => paintProp(kind, variant).raster),
  ),
);
save(
  'world-things',
  THING_KINDS.map((kind) => [
    paintThing(kind, { dot: 1 }).raster,
    paintThing(kind, { dot: 1, isOld: true }).raster,
  ]),
  6,
);
save('world-ball', [Array.from({ length: BALL_FRAMES }, (_, frame) => paintBall(frame).raster)], 6);
save(
  'world-critters',
  CRITTER_KINDS.flatMap((kind) =>
    (Object.keys(CRITTER_FRAMES) as CritterPose[]).map((pose) =>
      DIRECTIONS.flatMap((direction) =>
        Array.from(
          { length: CRITTER_FRAMES[pose] },
          (_, frame) => paintCritter(kind, pose, direction, frame).raster,
        ),
      ),
    ),
  ),
  4,
);

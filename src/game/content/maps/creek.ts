import { ZoneAuthor } from './author.ts';

const map = new ZoneAuthor('creek', 80, 64, 'grass', 41);
map.patches('meadow', 0.5);
map.border('tree', 2);
map.scatter({
  details: ['tree', 'fern', 'bush', 'fern'],
  density: 0.15,
  on: ['grass', 'meadow'],
});

const stream: [number, number][] = [
  [38, 0],
  [36, 12],
  [41, 24],
  [38, 36],
  [35, 48],
  [40, 63],
];
map.stroke(stream, 5, { ground: 'mud', detail: 'none' });
map.stroke(stream, 5, { detail: 'reeds' });
map.stroke(stream, 3.6, { ground: 'shallow', detail: 'none' });
for (const pool of [
  [37, 6],
  [39, 18],
  [36, 54],
] as const) {
  map.oval(pool, 2, 4, { ground: 'deep' });
}

map.trail([
  [0, 38],
  [14, 38],
  [28, 36],
  [38, 34],
  [50, 33],
  [79, 32],
]);
map.trail([
  [20, 0],
  [20, 18],
  [22, 36],
]);
map.trail([
  [58, 0],
  [57, 16],
  [54, 32],
]);
// A second dry way over a fallen trunk.
map.stroke(
  [
    [31, 12],
    [42, 12],
  ],
  1,
  { ground: 'path', detail: 'none' },
);
map.rect(23, 5, 1, 1, { detail: 'signpost' });
map.rect(55, 5, 1, 1, { detail: 'signpost' });

map.oval([29, 50], 3, 3, { ground: 'gravel', detail: 'none' });
map.oval([62, 48], 7, 5, { ground: 'meadow', detail: 'none' });
map.poi('crossing', 'water', [38, 34]);
map.poi('featherBank', 'feather', [29, 50]);
map.poi('herbMeadow', 'herb', [62, 48]);

map.sockets('waypoint', 'creekWay', [30, 36], [28, 48], [60, 46], [57, 18]);
map.sockets('moss', 'creekMoss', [47, 40]);
map.sockets('feather', 'creekFeather', [27, 51], [45, 14]);
map.herb('marigold1', 'marigold', [64, 50]);
map.herb('marigold2', 'marigold', [12, 26]);
map.herb('yarrow2', 'yarrow', [70, 18]);
map.spawns(
  ['frog'],
  [
    [31, 6],
    [43, 6],
    [31, 58],
    [45, 58],
    [33, 24],
    [45, 48],
  ],
);
map.spawns(
  ['vole', 'thrush'],
  [
    [8, 10],
    [10, 54],
    [66, 8],
    [70, 56],
    [54, 58],
    [72, 40],
    [28, 20],
  ],
);
map.spawns(
  ['patrol'],
  [
    [72, 12],
    [20, 56],
  ],
);

export const creek = map.content;

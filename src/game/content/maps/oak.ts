import { ZoneAuthor } from './author.ts';

const map = new ZoneAuthor('oak', 96, 64, 'leaves', 37);
map.patches('grass', 0.5, 8);
map.border('oak', 2);
map.scatter({
  details: ['tree', 'oak', 'bush', 'fern', 'fern', 'bush', 'tree'],
  density: 0.24,
  on: ['leaves', 'grass'],
});

map.oval([24, 46], 7, 5, { ground: 'meadow', detail: 'none' });
map.oval([24, 46], 7, 5, { detail: 'fern' }, 0.75);
map.oval([48, 30], 6, 5, { ground: 'grass', detail: 'none' });
map.oval([70, 43], 5, 4, { ground: 'grass', detail: 'none' });

map.trail([
  [12, 63],
  [13, 52],
  [22, 40],
  [34, 33],
  [44, 32],
]);
map.trail([
  [42, 63],
  [43, 48],
  [48, 34],
]);
map.trail([
  [76, 63],
  [76, 50],
  [64, 37],
  [52, 32],
]);
map.trail([
  [0, 30],
  [18, 29],
  [34, 33],
]);
map.trail([
  [46, 0],
  [46, 14],
  [45, 26],
]);
map.trail([
  [95, 30],
  [80, 31],
  [64, 32],
  [52, 31],
]);
map.trail(
  [
    [22, 40],
    [24, 45],
  ],
  0.8,
);
map.trail(
  [
    [72, 45],
    [71, 43],
  ],
  0.8,
);

// Thorns with room on both ends.
map.oval([66, 18], 11, 5, { detail: 'none' });
map.rect(59, 17, 14, 2, { detail: 'thorns' });

map.rect(48, 29, 2, 2, { detail: 'oak' });
map.rect(68, 42, 4, 1, { detail: 'log' });
map.rect(15, 57, 1, 1, { detail: 'signpost' });
map.rect(45, 57, 1, 1, { detail: 'signpost' });
map.rect(73, 57, 1, 1, { detail: 'signpost' });

map.poi('oldOak', 'tree', [48, 30]);
map.poi('fernGlade', 'fern', [24, 46]);
map.poi('hollowLog', 'log', [70, 42]);

map.sockets('waypoint', 'oakWay', [44, 32], [24, 43], [72, 45], [46, 15]);
map.sockets('trace', 'oakTrace', [54, 22], [32, 25]);
map.sockets('trace', 'borderTrace', [70, 34]);
map.sockets('moss', 'oakMoss', [38, 48]);
map.sockets('feather', 'oakFeather', [57, 41]);
map.herb('cobweb2', 'cobweb', [30, 16]);
map.herb('cobweb3', 'cobweb', [84, 44]);
const prey = ['mouse', 'vole', 'squirrel', 'thrush', 'sparrow', 'rabbit'] as const;
map.spawns(
  [...prey],
  [
    [8, 10],
    [24, 8],
    [10, 40],
    [30, 56],
    [54, 56],
    [60, 8],
    [86, 10],
    [88, 40],
    [86, 56],
    [66, 48],
    [30, 22],
    [80, 22],
  ],
);
map.spawns(
  ['fox', 'patrol'],
  [
    [20, 16],
    [76, 10],
    [60, 52],
  ],
);

export const oak = map.content;

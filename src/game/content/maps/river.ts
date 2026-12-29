import { ZoneAuthor } from './author.ts';

const map = new ZoneAuthor('river', 80, 48, 'grass', 53);
map.patches('meadow', 0.45);
map.border('tree', 2);
map.scatter({
  details: ['bush', 'reeds', 'tree', 'fern'],
  density: 0.13,
  on: ['grass', 'meadow'],
});
map.content.foreign = { clan: 'river', x: 74, y: 0, width: 6, height: 48 };

const water: [number, number][] = [
  [42, 0],
  [45, 12],
  [48, 24],
  [44, 36],
  [46, 47],
];
map.stroke(water, 7, { ground: 'gravel', detail: 'none' });
map.stroke(water, 5, { ground: 'shallow' });
map.stroke(water, 3.2, { ground: 'deep' });
map.stroke(
  [
    [37, 8],
    [36, 18],
  ],
  2,
  { ground: 'mud', detail: 'reeds' },
);
// Gravel bank across the river, shallow ford further south.
map.stroke(
  [
    [38, 25],
    [58, 24],
  ],
  2,
  { ground: 'gravel', detail: 'none' },
);
map.stroke(
  [
    [36, 38],
    [54, 38],
  ],
  1.6,
  { ground: 'shallow', detail: 'none' },
);

map.trail([
  [0, 24],
  [18, 25],
  [38, 25],
]);
map.trail([
  [58, 24],
  [69, 24],
]);
map.trail(
  [
    [69, 10],
    [68, 24],
    [69, 38],
  ],
  0.8,
);
map.trail(
  [
    [26, 25],
    [33, 14],
  ],
  0.8,
);

map.poi('reedBank', 'reeds', [34, 13]);
map.poi('gravel', 'gravel', [48, 25]);
map.sockets('waypoint', 'riverWay', [30, 25], [58, 24], [66, 17]);
map.sockets('trace', 'riverTrace', [66, 30]);
map.marker('R1', 'river', [70, 10]);
map.marker('R2', 'river', [70, 24]);
map.marker('R3', 'river', [70, 38]);
map.spawns(
  ['frog', 'shrew'],
  [
    [34, 6],
    [32, 42],
    [56, 6],
    [57, 42],
    [8, 10],
    [8, 40],
    [66, 5],
    [64, 43],
  ],
);
map.spawns(
  ['patrol'],
  [
    [60, 12],
    [60, 36],
    [16, 38],
  ],
);
map.spawns(
  ['patrol'],
  [
    [76, 7],
    [76, 24],
    [76, 41],
  ],
  'river',
);

export const river = map.content;

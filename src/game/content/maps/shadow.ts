import { ZoneAuthor } from './author.ts';

const map = new ZoneAuthor('shadow', 80, 48, 'mud', 83);
map.patches('needles', 0.55);
map.border('pine', 1);
map.scatter({
  details: ['pine', 'fern', 'log', 'reeds', 'tree', 'bush'],
  density: 0.14,
  on: ['needles', 'mud'],
});
map.content.foreign = { clan: 'shadow', x: 0, y: 0, width: 80, height: 6 };

for (const [x, y] of [
  [20, 34],
  [28, 38],
  [14, 40],
  [60, 40],
] as const) {
  map.oval([x, y], 5, 3, { ground: 'shallow', detail: 'none' });
  map.oval([x, y], 2.5, 1.5, { ground: 'deep' });
}
map.oval([58, 30], 5, 4, { ground: 'needles', detail: 'none' });

map.trail([
  [0, 24],
  [16, 25],
  [38, 26],
]);
map.trail([
  [38, 47],
  [38, 26],
  [40, 11],
]);
map.trail(
  [
    [38, 26],
    [56, 30],
  ],
  0.8,
);
map.trail(
  [
    [16, 11],
    [28, 12],
    [40, 11],
    [52, 12],
    [66, 11],
  ],
  0.8,
);
map.trail(
  [
    [22, 25],
    [24, 31],
    [24, 35],
  ],
  0.8,
);
map.oval([60, 20], 9, 4, { detail: 'none' });
map.rect(54, 19, 12, 2, { detail: 'thorns' });
map.rect(57, 29, 3, 2, { detail: 'root' });

map.poi('darkRoot', 'root', [58, 30]);
map.poi('marsh', 'marsh', [24, 34]);
map.sockets('waypoint', 'shadowWay', [36, 26], [40, 14], [55, 29]);
map.sockets('trace', 'shadowTrace', [48, 14]);
map.sockets('trace', 'badgerTrace3', [48, 34]);
map.marker('S1', 'shadow', [16, 10]);
map.marker('S2', 'shadow', [40, 10]);
map.marker('S3', 'shadow', [66, 10]);
map.herb('juniper2', 'juniper', [70, 32]);
map.spawns(
  ['frog', 'shrew'],
  [
    [6, 34],
    [6, 14],
    [30, 43],
    [48, 43],
    [74, 40],
    [74, 15],
    [28, 18],
    [52, 24],
  ],
);
map.spawns(
  ['patrol', 'badger'],
  [
    [10, 18],
    [72, 24],
  ],
);
map.spawns(
  ['patrol'],
  [
    [16, 3],
    [40, 3],
    [66, 3],
  ],
  'shadow',
);

export const shadow = map.content;

import { ZoneAuthor } from './author.ts';

const map = new ZoneAuthor('pine', 80, 64, 'needles', 71);
map.patches('leaves', 0.3);
map.border('pine', 2);
map.scatter({
  details: ['pine', 'pine', 'pine', 'fern', 'root', 'bush'],
  density: 0.2,
  on: ['needles', 'leaves'],
});

map.oval([15, 16], 7, 6, { ground: 'mud', detail: 'none' });
map.oval([42, 28], 7, 5, { ground: 'grass', detail: 'none' });
map.oval([64, 14], 5, 4, { ground: 'leaves', detail: 'none' });
map.oval([66, 46], 7, 5, { ground: 'leaves', detail: 'none' });

map.trail([
  [24, 63],
  [25, 48],
  [32, 36],
  [40, 29],
]);
map.trail([
  [58, 63],
  [56, 48],
  [50, 36],
  [44, 29],
]);
map.trail([
  [79, 28],
  [64, 29],
  [44, 28],
]);
map.trail(
  [
    [38, 27],
    [26, 22],
    [20, 18],
  ],
  0.8,
);
map.trail(
  [
    [64, 28],
    [64, 17],
  ],
  0.8,
);
map.trail(
  [
    [55, 46],
    [62, 46],
  ],
  0.8,
);

map.rect(13, 14, 4, 1, { detail: 'root' });
map.rect(13, 15, 1, 1, { detail: 'root' });
map.rect(16, 15, 1, 1, { detail: 'root' });
map.rect(61, 13, 1, 3, { detail: 'root' });
map.rect(66, 13, 1, 3, { detail: 'root' });
map.rect(61, 12, 6, 1, { detail: 'root' });
map.oval([40, 47], 9, 4, { detail: 'none' });
map.rect(35, 46, 11, 2, { detail: 'thorns' });
map.rect(27, 57, 1, 1, { detail: 'signpost' });
map.rect(55, 57, 1, 1, { detail: 'signpost' });

map.poi('foxDen', 'fox', [15, 15]);
map.poi('pineGlade', 'tree', [42, 28]);
map.poi('rootArch', 'root', [64, 14]);
map.sockets('waypoint', 'pineWay', [40, 30], [26, 47], [64, 24]);
map.sockets('trace', 'ruinedDen', [28, 12]);
map.sockets('quest', 'wanderer', [50, 18]);
map.sockets('quest', 'escapeRoute', [54, 24], [64, 32]);
map.sockets('trace', 'badgerTrace', [52, 42], [60, 44]);
// Five to six tiles from one to the next.
map.sockets('lure', 'lure', [62, 46], [67, 48], [70, 43]);
map.herb('cobweb1', 'cobweb', [36, 14]);
map.herb('juniper1', 'juniper', [12, 40]);
map.herb('juniper3', 'juniper', [72, 38]);
map.spawns(
  ['mouse', 'squirrel', 'shrew'],
  [
    [8, 30],
    [8, 56],
    [40, 6],
    [72, 7],
    [40, 57],
    [72, 56],
    [28, 5],
    [70, 20],
    [16, 46],
  ],
);
map.spawns(['fox'], [[15, 18]]);
map.spawns(['badger'], [[66, 45]]);
map.spawns(
  ['fox', 'badger', 'patrol'],
  [
    [54, 8],
    [12, 50],
  ],
);

export const pine = map.content;

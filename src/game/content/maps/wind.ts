import { ZoneAuthor } from './author.ts';

const map = new ZoneAuthor('wind', 80, 48, 'meadow', 61);
map.patches('grass', 0.45);
map.border('rock', 1);
map.scatter({
  details: ['gorse', 'gorse', 'gorse', 'rock', 'tree'],
  density: 0.07,
  on: ['meadow', 'grass'],
});
map.content.foreign = { clan: 'wind', x: 0, y: 0, width: 6, height: 48 };

map.oval([32, 15], 9, 5, { ground: 'grass', detail: 'none' });
map.stroke(
  [
    [24, 9],
    [32, 7],
    [40, 9],
  ],
  1.1,
  { detail: 'cliff' },
);
map.oval([58, 13], 8, 5, { detail: 'gorse' }, 0.6);

map.trail([
  [38, 47],
  [38, 34],
  [36, 26],
]);
map.trail([
  [79, 24],
  [60, 24],
  [36, 26],
  [11, 24],
]);
map.trail(
  [
    [36, 26],
    [33, 16],
  ],
  0.8,
);
map.trail(
  [
    [60, 24],
    [58, 14],
  ],
  0.8,
);
map.trail(
  [
    [11, 8],
    [12, 24],
    [11, 39],
  ],
  0.8,
);
map.oval([22, 36], 9, 4, { detail: 'none' });
map.rect(16, 35, 11, 2, { detail: 'thorns' });

map.poi('gorse', 'gorse', [58, 14]);
map.poi('hill', 'hill', [32, 15]);
map.sockets('waypoint', 'windWay', [38, 34], [60, 25], [34, 18], [14, 25]);
map.sockets('trace', 'windTrace', [14, 30]);
map.marker('W1', 'wind', [10, 8]);
map.marker('W2', 'wind', [10, 24]);
map.marker('W3', 'wind', [10, 39]);
map.herb('yarrow1', 'yarrow', [50, 36]);
map.herb('yarrow3', 'yarrow', [70, 12]);
map.spawns(
  ['vole', 'sparrow', 'rabbit'],
  [
    [14, 5],
    [14, 43],
    [46, 5],
    [48, 43],
    [74, 5],
    [74, 42],
    [30, 42],
    [66, 34],
  ],
);
map.spawns(
  ['patrol'],
  [
    [20, 12],
    [22, 30],
    [68, 40],
  ],
);
map.spawns(
  ['patrol'],
  [
    [3, 7],
    [3, 24],
    [3, 41],
  ],
  'wind',
);

export const wind = map.content;

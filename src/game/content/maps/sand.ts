import { ZoneAuthor } from './author.ts';

const map = new ZoneAuthor('sand', 64, 48, 'grass', 23);
map.patches('meadow', 0.45);
map.border('tree', 2);
map.scatter({
  details: ['tree', 'fern', 'fern', 'bush', 'fern'],
  density: 0.16,
  on: ['grass', 'meadow'],
});

// The pit: open sand, a rock face behind it.
map.oval([32, 25], 17, 11, { ground: 'grass', detail: 'none' });
map.oval([32, 25], 15, 9, { ground: 'sand' });
map.stroke(
  [
    [22, 14],
    [30, 12],
    [38, 13],
    [44, 16],
  ],
  1.2,
  { ground: 'sand', detail: 'cliff' },
);

// Fenced twoleg land.
map.rect(4, 38, 15, 8, { ground: 'meadow', detail: 'fence' });
map.rect(5, 39, 13, 6, { detail: 'none' });

map.trail([
  [63, 24],
  [52, 24],
  [44, 25],
]);
map.trail([
  [14, 0],
  [14, 14],
  [22, 22],
]);
map.trail([
  [48, 0],
  [48, 14],
  [50, 24],
]);
map.trail([
  [16, 34],
  [18, 28],
  [22, 24],
]);
map.rect(17, 5, 1, 1, { detail: 'signpost' });
map.rect(45, 5, 1, 1, { detail: 'signpost' });
map.oval([19, 33], 2.5, 2.5, { detail: 'none' });
map.rect(19, 33, 1, 1, { detail: 'stump' });

map.poi('training', 'training', [32, 24]);
map.poi('oldStump', 'stump', [19, 33]);

map.sockets('waypoint', 'sandWay', [42, 25], [25, 21], [35, 31], [50, 24]);
map.sockets('lesson', 'lessonMentor', [43, 28]);
map.sockets('lesson', 'lessonStart', [41, 28]);
// First mouse: five tiles from the start, then six tiles of flight.
map.sockets('lesson', 'lessonMouse', [36, 28], [33, 28], [30, 28]);
map.sockets('lesson', 'dummy', [30, 22], [32, 21], [34, 22]);
map.sockets('retreat', 'retreatMark', [24, 27]);
map.sockets('trace', 'sandTrace', [42, 36], [32, 39], [23, 41]);
map.sockets('moss', 'sandMoss', [54, 34]);
map.herb('marigold3', 'marigold', [9, 24]);
map.spawns(
  ['mouse', 'shrew', 'sparrow'],
  [
    [6, 8],
    [6, 30],
    [56, 8],
    [57, 41],
    [33, 5],
    [27, 43],
    [58, 32],
    [8, 18],
  ],
);

export const sand = map.content;

import { ZoneAuthor } from './author.ts';

const map = new ZoneAuthor('clearing', 64, 48, 'grass', 97);
map.patches('leaves', 0.35);
map.border('oak', 2);
map.scatter({
  details: ['tree', 'bush', 'fern', 'fern'],
  density: 0.2,
  on: ['grass', 'leaves'],
});
map.oval([32, 24], 17, 13, { ground: 'meadow', detail: 'none' });

map.trail([
  [0, 24],
  [14, 24],
  [26, 24],
]);
map.trail([
  [32, 47],
  [32, 32],
]);
map.trail([
  [16, 0],
  [17, 10],
  [27, 19],
]);
map.trail([
  [46, 0],
  [45, 10],
  [37, 19],
]);
map.rect(19, 5, 1, 1, { detail: 'signpost' });
map.rect(43, 5, 1, 1, { detail: 'signpost' });

for (const [x, y] of [
  [21, 15],
  [42, 15],
  [21, 32],
  [42, 32],
] as const) {
  map.rect(x, y, 2, 2, { detail: 'oak' });
}
map.rect(31, 21, 3, 2, { ground: 'gravel', detail: 'rock' });
map.oval([54, 38], 6, 4, { ground: 'mud', detail: 'none' });
map.oval([55, 39], 4, 2.5, { ground: 'shallow' });

map.poi('gatheringRock', 'rock', [32, 22]);
map.sockets('seat', 'seatThunder', [30, 27], [32, 27], [34, 27], [30, 29], [34, 29], [32, 29]);
map.sockets('seat', 'seatRiver', [38, 25], [40, 25], [38, 27], [40, 27]);
map.sockets('seat', 'seatWind', [24, 25], [26, 25], [24, 27], [26, 27]);
map.sockets('seat', 'seatShadow', [30, 17], [32, 17], [34, 17], [32, 15]);
map.sockets('quest', 'assembly', [32, 25]);
map.sockets('quest', 'neutralShore', [49, 36]);
map.sockets('waypoint', 'clearingWay', [17, 24], [32, 35], [46, 24]);
map.sockets('quest', 'clearingEntrance', [10, 24], [32, 40]);

export const clearing = map.content;

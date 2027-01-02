import { ZoneAuthor } from './author.ts';

const map = new ZoneAuthor('camp', 48, 40, 'grass', 11);
map.patches('meadow', 0.42);
map.border('tree', 2);
map.scatter({ details: ['tree', 'bush', 'bush', 'fern'], density: 0.3, on: ['grass', 'meadow'] });

// Bramble wall around the sand hollow. The way in from the west is the main gate.
map.oval([26, 20], 18, 16, { ground: 'grass', detail: 'bramble' });
map.oval([26, 20], 16, 14, { ground: 'sand', detail: 'none' });
map.oval([5, 24], 4, 5, { ground: 'sand', detail: 'none' });
map.trail(
  [
    [0, 24],
    [12, 23],
    [22, 20],
  ],
  1.4,
);
map.trail(
  [
    [30, 0],
    [30, 10],
    [28, 16],
  ],
  1.4,
);
map.trail(
  [
    [47, 20],
    [40, 20],
    [31, 20],
  ],
  1.4,
);

const den = (x: number, y: number, open: readonly [number, number], radius = 2) => {
  map.oval([x, y], radius + 1.3, radius + 1.3, { ground: 'den', detail: 'bramble' });
  map.oval([x, y], radius, radius, { detail: 'none' });
  map.stroke([[x, y], open], 1, { detail: 'none' });
};
den(19, 10, [22, 14]);
den(37, 13, [33, 16], 2.4);
den(37, 27, [33, 24], 2.2);
den(14, 16, [18, 18]);
den(17, 29, [21, 26], 2.4);
den(29, 31, [28, 26]);

map.rect(23, 7, 4, 3, { ground: 'gravel', detail: 'rock' });
map.oval([23, 24], 1.8, 1.4, { ground: 'path' });
map.oval([11, 29], 2, 2, { ground: 'shallow', detail: 'none' });
map.stroke(
  [
    [12, 28],
    [15, 24],
  ],
  1,
  { ground: 'path', detail: 'none' },
);

map.poi('highRock', 'rock', [24, 9]);
map.poi('leaderDen', 'den', [21, 12]);
map.poi('warriorDen', 'den', [35, 15]);
map.poi('apprenticeDen', 'den', [35, 25]);
map.poi('healerDen', 'den', [16, 17]);
map.poi('nursery', 'den', [19, 27]);
map.poi('elderDen', 'den', [29, 28]);
map.poi('pile', 'pile', [23, 24]);
map.poi('water', 'water', [12, 28]);

const nests = (name: string, ...points: [number, number][]) => {
  map.sockets('sleep', name, ...points);
  for (const [x, y] of points) map.rect(x, y, 1, 1, { detail: 'nest' });
};
nests('sleepLeader', [18, 9]);
nests('sleepHealer', [13, 15]);
nests('sleepWarrior', [37, 11], [39, 13], [38, 12], [36, 12], [38, 14], [37, 15], [35, 13]);
nests('sleepApprentice', [38, 28], [36, 28], [37, 26]);
nests('sleepNursery', [16, 30], [18, 30], [15, 28]);
nests('sleepElder', [28, 32], [30, 32]);

// The way from the middle of the camp to the speaker stays free.
map.sockets('waypoint', 'campSpeaker', [24, 10]);
map.sockets('waypoint', 'campMeeting', [22, 13], [26, 13], [28, 13], [22, 15], [27, 15]);
map.sockets('waypoint', 'campRest', [21, 22], [26, 23], [31, 22], [24, 27]);
map.sockets('gate', 'gate', [12, 23]);
map.sockets('gate', 'gateApron', [5, 24]);
map.sockets('waypoint', 'gateWatch', [13, 20]);
map.sockets('quest', 'kitSafe', [16, 28], [18, 29]);
// From where the game begins to the leader. Each place lies in sight of the one before it, on
// an upright phone as well, and no other cat stands in the way.
map.sockets('ball', 'ball', [27, 20], [24, 18], [27, 17], [23, 17], [24, 15], [25, 11]);
// Out of reach of the pile and the dens, so that a cat never hides what a place offers.
map.sockets('waypoint', 'postLeader', [27, 10]);
map.sockets('waypoint', 'postHealer', [13, 17]);
map.sockets('waypoint', 'postAmber', [36, 18]);
map.sockets('waypoint', 'postThorn', [33, 9]);
map.sockets('waypoint', 'postFern', [37, 22]);
map.sockets('waypoint', 'postHazel', [39, 22]);
map.sockets('waypoint', 'postAsh', [24, 29]);
map.sockets('waypoint', 'postRain', [23, 31]);
map.sockets('waypoint', 'postQueen', [16, 29]);
map.sockets('waypoint', 'postPebble', [21, 29]);
map.sockets('waypoint', 'postFlake', [17, 30]);
map.sockets('waypoint', 'postRoot', [32, 26]);
map.sockets('waypoint', 'postLinden', [26, 27]);

export const camp = map.content;

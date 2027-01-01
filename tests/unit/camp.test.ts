import { describe, expect, it } from 'vitest';
import { campLife, gameRules, world } from '../../src/app/rules.ts';
import { isSettled } from '../../src/game/ai/camp.ts';
import { NO_WAY } from '../../src/game/ai/steering.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import { isOpenZone } from '../../src/game/core/tracking.ts';
import type { GameState, NpcState, Position, Vec2, ZoneId } from '../../src/game/core/state.ts';
import { huntingGrounds } from '../../src/game/systems/hunters.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { tileAt } from '../../src/game/world/grid.ts';
import { exitOf } from '../../src/game/world/portals.ts';
import { isLegal } from '../../src/game/world/recover.ts';
import { atDen } from '../fixtures/den.ts';
import { rulesForState, sliceGame } from '../fixtures/game.ts';
import { lessonStep } from '../fixtures/hunt.ts';
import { walkingGame } from '../fixtures/walk.ts';

const { radius, walk, stroll, shallowWater } = balance.movement;
const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const placeOf = (id: string): Position => {
  const socket = content.sockets.find((spot) => spot.id === id);
  if (!socket) throw new Error(`no socket ${id}`);
  const { zone, x, y } = socket;
  return { zone, x, y };
};
const catIn = (state: Readonly<GameState>, id: string) => {
  const cat = state.npcs[id];
  if (!cat) throw new Error(`no cat ${id}`);
  return cat;
};
const goalIn = (state: Readonly<GameState>, id: string) => campLife(state).goalOf(catIn(state, id));
/** The same day at another time, without anything that would have happened until then. */
const later = (state: GameState, day: number, minute: number): GameState => {
  const tick = tickAt(day, minute);
  return Object.assign(state, { tick, ...calendarAt(tick) });
};
const HUNTERS = (state: Readonly<GameState>, shift: 'morning' | 'afternoon') =>
  state.schedule.departures.filter((duty) => duty.shift === shift && duty.share > 0);

describe('where the cats of the clan are', () => {
  it('has a post for everybody and each does what it likes there', () => {
    const state = atDen(4, 780);
    for (const { id, post, habit } of content.npcs) {
      expect(goalIn(state, id), id).toMatchObject({ pos: placeOf(post), habit, isUrgent: false });
    }
  });

  it('sends one after another to bed and wakes them in the same order', () => {
    const state = atDen(4, 780);
    const asleep = (minute: number) =>
      content.npcs.filter(({ id, nest }) => {
        const goal = goalIn(later(state, 4, minute), id);
        const isHome = goal?.habit === 'sleep' && goal.pos.x === placeOf(nest).x;
        return isHome && goal.pos.y === placeOf(nest).y;
      }).length;
    // Linden dozes at her post all day, which is not her nest.
    expect([1259, 1260, 1263, 1264, 1319, 1320].map(asleep)).toEqual([0, 1, 1, 2, 15, 16]);
    expect([0, 180, 329, 330, 389, 390].map(asleep)).toEqual([16, 16, 16, 15, 1, 0]);
  });

  it('keeps the hurt at home and those who are needed at their post', () => {
    const state = atDen(4, 780);
    catIn(state, 'fern').activity = 'recovering';
    expect(goalIn(state, 'fern')).toMatchObject({ pos: placeOf('sleepWarrior5'), habit: 'sleep' });
    const night = later(state, 4, 1380);
    catIn(night, 'birch').binding = { kind: 'quest', id: 'T01' };
    expect(goalIn(night, 'birch')).toMatchObject({ pos: placeOf('campRest2'), habit: 'sit' });
  });

  it('knows nothing about cats of other clans', () => {
    const state = atDen(4, 780);
    const stranger = { ...catIn(state, 'fern'), id: 'stranger' };
    const day = campLife(state);
    expect(day.goalOf(stranger)).toBeUndefined();
    expect(day.seen(stranger, [])).toBe(stranger);
    expect(day.unseen(stranger)).toBe(stranger);
  });
});

describe('the gathering at the high rock', () => {
  const SEATS = {
    leader: 'campSpeaker',
    deputy: 'campMeeting1',
    birch: 'campMeeting2',
    healer: 'campMeeting3',
    apprentice1: 'campMeeting4',
    apprentice2: 'campMeeting5',
  };

  it('is there from the first moment until the name is given', () => {
    const state = sliceGame();
    for (const [id, seat] of Object.entries(SEATS)) {
      expect(catIn(state, id).pos, id).toEqual(placeOf(seat));
      expect(goalIn(state, id), id).toMatchObject({ pos: placeOf(seat) });
    }
    // Everybody looks at the leader, and she at whoever comes.
    expect(goalIn(state, 'healer')).toMatchObject({
      habit: 'sit',
      watches: placeOf('campSpeaker'),
    });
    expect(goalIn(state, 'leader')?.watches).toBeUndefined();
    const others = content.npcs.filter(({ id }) => !(id in SEATS));
    expect(others).toHaveLength(10);
    for (const { id, nest } of others) expect(catIn(state, id).pos, id).toEqual(placeOf(nest));
    later(state, 1, 390);
    for (const { id, post } of others) {
      expect(goalIn(state, id), id).toMatchObject({ pos: placeOf(post) });
    }

    const lesson = state.quests['T01'];
    if (!lesson) throw new Error('no lesson');
    lesson.choices['T01.naming'] = 'accept';
    for (const id of Object.keys(SEATS)) {
      const post = content.npcs.find((npc) => npc.id === id)?.post ?? '';
      expect(goalIn(state, id), id).toMatchObject({ pos: placeOf(post), watches: undefined });
    }
  });

  it('settles within a minute, and nobody stands in anybody', () => {
    const game = walkingGame(sliceGame());
    let plans = 0;
    let before = game.now();
    for (let step = 0; step < 40; step += 1) {
      game.wait(1);
      const now = game.now();
      const planned = Object.values(now.npcs).filter(
        ({ id, follow }) =>
          follow && follow.path.length > 0 && !before.npcs[id]?.follow?.path.length,
      );
      // Looking for a way is slow, so they do it one after the other.
      expect(planned.length).toBeLessThanOrEqual(1);
      plans += planned.length;
      before = now;
    }
    expect(plans).toBeGreaterThan(2);
    game.wait(1160);
    const now = game.now();
    const day = campLife(now);
    const cats = Object.values(now.npcs);
    for (const cat of cats) {
      const goal = day.goalOf(cat);
      expect(goal && isSettled(cat, goal), cat.id).toBe(true);
      expect(isLegal(world, cat.pos, radius), cat.id).toBe(true);
      for (const other of cats) {
        if (other !== cat) expect(apart(cat.pos, other.pos)).toBeGreaterThan(2 * radius - 0.01);
      }
    }
    const { facing } = catIn(now, 'healer');
    // From the right side she looks up to the left.
    expect(facing.x).toBeLessThan(0);
    expect(facing.y).toBeLessThan(0);
    expect(checkState(now, rulesForState).ok).toBe(true);
  });
});

describe('the hunters', () => {
  it('are where they hunt, come home with time to spare and then rest', () => {
    const state = atDen(4, 510);
    const out = HUNTERS(state, 'morning');
    expect(out.length).toBeGreaterThan(1);
    const grounds = huntingGrounds(4, content);
    const goals = out.map(({ npc }) => goalIn(state, npc));
    goals.forEach((goal, index) => {
      expect(goal).toMatchObject({ habit: 'stalk', isUrgent: true });
      expect(goal?.pos.zone).toBe(grounds[index % grounds.length]);
    });
    expect(new Set(goals.map((goal) => JSON.stringify(goal?.pos))).size).toBe(out.length);

    const spots = [placeOf('campRest1'), placeOf('campRest4')];
    out.forEach(({ npc }, index) => {
      expect(goalIn(later(state, 4, 527), npc)?.pos.zone).not.toBe('camp');
      expect(goalIn(later(state, 4, 528), npc)?.pos).toEqual(spots[index % 2]);
      expect(goalIn(later(state, 4, 539), npc)?.pos).toEqual(spots[index % 2]);
      expect(goalIn(later(state, 4, 540), npc)?.habit).not.toBe('stalk');
      expect(goalIn(later(state, 4, 540), npc)?.isUrgent).toBe(false);
      expect(goalIn(later(state, 4, 479), npc)?.habit).not.toBe('stalk');
    });
  });

  it('share the grounds without standing in each other', () => {
    const state = atDen(4, 510);
    state.schedule.departures = state.schedule.departures.map((duty) => {
      return { ...duty, shift: 'morning', departed: true };
    });
    const out = HUNTERS(state, 'morning');
    expect(out.length).toBeGreaterThan(huntingGrounds(4, content).length);
    const goals = out.map(({ npc }) => JSON.stringify(goalIn(state, npc)?.pos));
    expect(new Set(goals).size).toBe(out.length);
  });

  it('stay at home if they bring nothing or have not left yet', () => {
    const state = atDen(4, 510);
    const [first, second] = HUNTERS(state, 'morning');
    if (!first || !second) throw new Error('nobody hunts');
    state.schedule.departures = state.schedule.departures.map((duty) => {
      if (duty === first) return { ...duty, share: 0 };
      return duty === second ? { ...duty, departed: false } : duty;
    });
    expect(goalIn(state, first.npc)?.habit).not.toBe('stalk');
    expect(goalIn(state, second.npc)?.habit).not.toBe('stalk');
    // The afternoon belongs to others.
    const [last] = state.schedule.departures.filter(({ shift }) => shift === 'afternoon');
    expect(goalIn(state, last?.npc ?? '')?.habit).not.toBe('stalk');
  });

  it('walk out through a passage and come back the same way, never by magic', () => {
    const game = walkingGame(atDen(4, 475));
    const trips = new Map<string, string[]>();
    let before = game.now();
    /** Twelve minutes of the game take 150 steps. */
    const watch = (steps: number) => {
      for (let step = 0; step < steps; step += 1) {
        game.wait(1);
        const now = game.now();
        for (const { id, pos } of Object.values(now.npcs)) {
          const from = catIn(before, id).pos;
          if (from.zone !== pos.zone) {
            trips.set(id, [...(trips.get(id) ?? []), pos.zone]);
            const [inside] = [from, pos].filter(({ zone }) => zone === 'camp');
            const nearest = world.portals
              .filter(({ zone }) => zone === 'camp')
              .map((gate) => apart(inside ?? pos, exitOf(gate, world.grids.camp)));
            expect(Math.min(...nearest), id).toBeLessThan(3.5);
          } else if (pos.zone === 'camp') {
            // One step of a walk, and at most one more to make room for somebody.
            expect(apart(from, pos), id).toBeLessThanOrEqual((3 * walk) / 20 + 0.01);
          }
        }
        before = now;
      }
    };
    watch(63 + 500);
    const out = HUNTERS(game.now(), 'morning').map(({ npc }) => npc);
    expect(out.length).toBeGreaterThan(1);
    for (const id of out) expect(catIn(game.now(), id).pos.zone, id).not.toBe('camp');
    expect([...trips.keys()].sort()).toEqual([...out].sort());

    const { freshKill } = game.now();
    watch(250);
    // Home in time: everybody stands at the pile when it grows.
    expect(game.now().freshKill.length).toBeGreaterThan(freshKill.length);
    for (const id of out) {
      expect(trips.get(id), id).toHaveLength(2);
      expect(apart(catIn(game.now(), id).pos, { x: 23.5, y: 24.5 }), id).toBeLessThan(4.5);
    }
  });

  it('arrive side by side when several come at the same moment', () => {
    const state = atDen(4, 780);
    const [first, second, third] = ['ash', 'fern', 'reed'].map((id) => catIn(state, id));
    if (!first || !second || !third) throw new Error('no cats');
    for (const cat of [first, second, third]) cat.pos = placeOf('sandWay1');
    const day = campLife(state);
    const arrived = [first, second, third].map((cat) => day.unseen(cat));
    const { width, height } = world.grids.camp;
    const fromEdge = ({ x, y }: Vec2) => Math.min(x, y, width - x, height - y);
    for (const { pos, facing } of arrived) {
      expect(pos.zone).toBe('camp');
      // They look into the camp, not back at the passage.
      const ahead = { x: pos.x + facing.x, y: pos.y + facing.y };
      expect(fromEdge(ahead)).toBeCloseTo(fromEdge(pos) + 1);
    }
    const places = arrived.map(({ pos }) => pos);
    for (const [index, pos] of places.entries()) {
      for (const other of places.slice(index + 1)) {
        expect(apart(pos, other)).toBeGreaterThan(2 * radius);
      }
    }
  });

  it('are met outside, and leave before the eyes of the player', () => {
    const state = atDen(4, 510);
    const [ground] = huntingGrounds(4, content);
    if (!ground) throw new Error('no ground');
    const way = content.sockets.find(({ zone, tag }) => zone === ground && tag === 'waypoint');
    if (!way) throw new Error('no way');
    state.player.pos = { zone: ground, x: way.x + 1.5, y: way.y };
    state.world.zones[ground].visited = true;
    const game = walkingGame(state);
    game.wait(180);
    const [first] = HUNTERS(state, 'morning');
    const id = first?.npc ?? '';
    expect(catIn(game.now(), id).pos).toMatchObject({ zone: ground, x: way.x, y: way.y });
    // From 08:48 on it walks, and it is gone long before 09:00 or still on its way.
    let last = catIn(game.now(), id).pos;
    let walked = 0;
    while (catIn(game.now(), id).pos.zone === ground && game.now().minuteOfDay < 540) {
      game.wait(1);
      const { pos } = catIn(game.now(), id);
      if (pos.zone === ground) {
        expect(apart(last, pos)).toBeLessThanOrEqual((3 * walk) / 20 + 0.01);
        walked += apart(last, pos);
      }
      last = pos;
    }
    expect(walked).toBeGreaterThan(2);
    expect(last.zone).toBe('camp');
  });
});

describe('the way of a cat', () => {
  const POST = placeOf('campRest3');
  /** This cat somewhere else, and nobody around. */
  const catAt = (state: GameState, id: string, pos: Position, changes?: Partial<NpcState>) => {
    expect(isLegal(world, pos, radius)).toBe(true);
    return { ...catIn(state, id), pos, ...changes };
  };
  const inCamp = (x: number, y: number): Position => ({ zone: 'camp', x, y });
  /** Follows one cat until it is there or in another zone. */
  const track = (state: GameState, start: NpcState, isThere: (cat: NpcState) => boolean) => {
    const trail = [start];
    for (let cat = start; !isThere(cat); trail.push(cat)) {
      if (trail.length > 900) throw new Error(`${cat.id} never arrives`);
      state.world.activeStep += 1;
      cat = campLife(state).seen(cat, []);
    }
    return trail;
  };

  it('is a stroll, except when time presses, and slower through water', () => {
    const state = atDen(4, 780);
    const leap = (cat: NpcState) => apart(cat.pos, campLife(state).seen(cat, []).pos);
    expect(leap(catAt(state, 'leader', inCamp(27.5, 14.5)))).toBeCloseTo(stroll / 20, 4);
    const wading = catAt(state, 'leader', inCamp(10.5, 29.5));
    expect(leap(wading)).toBeCloseTo((stroll * shallowWater) / 20, 4);
    const [hunter] = HUNTERS(later(state, 4, 530), 'morning');
    const coming = catAt(state, hunter?.npc ?? '', inCamp(21.5, 20.5));
    expect(campLife(state).goalOf(coming)).toMatchObject({ isUrgent: true });
    expect(leap(coming)).toBeCloseTo(walk / 20, 4);
  });

  it('ends exactly at its place, but a small push does not matter', () => {
    const state = atDen(4, 780);
    const pushed = catAt(state, 'reed', inCamp(POST.x + 0.3, POST.y));
    expect(campLife(state).seen(pushed, []).pos).toEqual(pushed.pos);
    const coming = { ...pushed, follow: { ...NO_WAY, moving: true } };
    const trail = track(state, coming, ({ follow }) => !follow);
    expect(apart(trail.at(-1)?.pos ?? pushed.pos, POST)).toBeLessThan(0.05);
  });

  it('ends beside its place while somebody else is there', () => {
    const state = atDen(4, 780);
    const cat = catAt(state, 'reed', inCamp(POST.x + 1.5, POST.y));
    expect(campLife(state).seen(cat, [cat.pos, POST]).pos).toEqual(cat.pos);
    expect(campLife(state).seen(cat, [cat.pos]).pos).not.toEqual(cat.pos);
  });

  it('is looked for again when the old one leads nowhere', () => {
    const state = atDen(4, 780);
    const grid = world.grids.camp;
    const wall = { x: 36.5, y: 24.5 };
    expect(grid.solid[tileAt(grid, wall)]).toBe(1);
    const goal = tileAt(grid, POST);
    const follow = { ...NO_WAY, moving: true, goal, path: [wall] };
    const start = catAt(state, 'reed', inCamp(36.5, 25.5), { follow });
    const trail = track(state, start, ({ pos }) => apart(pos, POST) < 0.05);
    // It pushes for half a second and not for ever.
    const pushing = trail.filter(({ follow }) => follow?.path[0] === wall);
    expect(pushing.length).toBeGreaterThan(10);
    expect(pushing.length).toBeLessThan(20);
  });

  it('leads around thorns', () => {
    const state = atDen(4, 780);
    state.player.pos = { zone: 'wind', x: 25.5, y: 33.5 };
    const grid = world.grids.wind;
    const trail = track(
      state,
      catAt(state, 'fern', { ...state.player.pos }),
      ({ pos }) => pos.zone === 'camp',
    );
    expect(trail.length).toBeGreaterThan(80);
    for (const { pos } of trail.slice(0, -1)) expect(grid.thorns[tileAt(grid, pos)]).toBe(0);
  });

  it('leads home even from the ground of another clan', () => {
    const state = atDen(4, 780);
    state.player.pos = { zone: 'river', x: 30.5, y: 25.5 };
    const grid = world.grids.river;
    const start = catAt(state, 'fern', { zone: 'river', x: 76.5, y: 2.5 });
    expect(grid.foreign[tileAt(grid, start.pos)]).toBe(1);
    const zones = new Set<ZoneId>(
      track(state, start, ({ pos }) => pos.zone !== 'river').map(({ pos }) => pos.zone),
    );
    expect([...zones]).toEqual(['river', 'camp']);
  });

  it('goes past whoever stands in it, on the side where there is room', () => {
    const state = atDen(4, 780);
    const grid = world.grids.camp;
    // To the right of the deputy a wall runs along the way.
    state.player.pos = inCamp(15.5, 20.5);
    expect(grid.solid[tileAt(grid, { x: 15.5, y: 19.5 })]).toBe(1);
    state.npcs['deputy'] = catAt(state, 'deputy', inCamp(19.5, 20.5));
    const game = walkingGame(state);
    const distances = [];
    for (let step = 0; step < 70; step += 1) {
      game.wait(1);
      distances.push(apart(catIn(game.now(), 'deputy').pos, state.player.pos));
    }
    const { pos } = goalIn(state, 'deputy') ?? state.player;
    expect(apart(catIn(game.now(), 'deputy').pos, pos)).toBeLessThan(0.1);
    expect(Math.min(...distances)).toBeGreaterThan(0.5);
  });

  it('never points farther than a save can keep', () => {
    const state = atDen(4, 780);
    const post = goalIn(state, 'birch')?.pos ?? POST;
    const day = campLife(state);
    for (let degree = 0; degree < 360; degree += 1) {
      const [x, y] = [Math.cos((degree * Math.PI) / 180), Math.sin((degree * Math.PI) / 180)];
      const cat = catAt(state, 'birch', inCamp(post.x + 3 * x, post.y + 3 * y));
      const { facing } = day.seen(cat, [{ x: post.x + 2 * x, y: post.y + 2 * y }]);
      expect(Math.max(Math.abs(facing.x), Math.abs(facing.y)), `${degree}°`).toBeLessThanOrEqual(1);
      // It steps aside, but goes on.
      expect(facing.x * -x + facing.y * -y).toBeCloseTo(Math.SQRT1_2, 3);
    }
  });

  it('can be saved at every step of a morning', () => {
    const game = walkingGame(atDen(4, 360));
    for (let step = 0; step < 600; step += 1) {
      game.wait(1);
      const result = checkState(game.now(), rulesForState);
      expect(result.ok ? [] : result.problems, `step ${step}`).toEqual([]);
    }
  });

  it('is never blocked for long, wherever the player stands', () => {
    const state = atDen(4, 1262);
    const grid = world.grids.camp;
    // Everybody goes to bed one after the other, and the player stands in the middle of it.
    for (const [x, y] of [
      [34.5, 15.5],
      [26.5, 10.5],
      [35.5, 13.5],
      [34.5, 26.5],
    ] as const) {
      const evening = structuredClone(state);
      evening.player.pos = inCamp(x, y);
      expect(isLegal(world, evening.player.pos, radius)).toBe(true);
      const game = walkingGame(evening);
      let before = game.now();
      for (let second = 0; second < 60; second += 1) {
        game.wait(20);
        const now = game.now();
        const day = campLife(now);
        for (const cat of Object.values(now.npcs)) {
          const goal = day.goalOf(cat);
          const isOnWay = cat.gait === 'walk' && goal?.pos.zone === 'camp';
          if (!isOnWay || catIn(before, cat.id).gait !== 'walk') continue;
          const moved = apart(cat.pos, catIn(before, cat.id).pos);
          expect(moved, `${cat.id} at ${x}, ${y}`).toBeGreaterThan(0.3);
        }
        before = now;
      }
      expect(tileAt(grid, before.player.pos)).toBe(tileAt(grid, { x, y }));
    }
  });

  it('is straight behind a cat that walks ahead at the same pace', () => {
    const state = atDen(4, 780);
    // One after the other, just as close as they come without stepping aside.
    catIn(state, 'amber').pos = inCamp(32.5, 18.5);
    const fern = catAt(state, 'fern', inCamp(31.68, 17.84));
    state.npcs['fern'] = fern;
    const game = walkingGame(state);
    game.wait(1);
    const goal = goalIn(state, 'fern')?.pos ?? fern.pos;
    const { facing } = catIn(game.now(), 'fern');
    const cross = facing.x * (goal.y - fern.pos.y) - facing.y * (goal.x - fern.pos.x);
    expect(cross).toBeCloseTo(0, 3);
  });
});

describe('how the cats behave towards the player', () => {
  it('look at whoever comes close, but do not wake up', () => {
    const state = atDen(4, 780);
    for (const { id, post } of content.npcs) catIn(state, id).pos = placeOf(post);
    const reed = catIn(state, 'reed');
    state.player.pos = { ...reed.pos, x: reed.pos.x - 1.5 };
    const day = campLife(state);
    expect(day.seen(reed, []).facing).toEqual({ x: -1, y: 0 });
    const linden = catIn(state, 'elder2');
    state.player.pos = { ...linden.pos, x: linden.pos.x - 1.5 };
    expect(campLife(state).seen(linden, [])).toBe(linden);
    // From farther away nobody turns, but everybody shows the face.
    state.player.pos = { ...reed.pos, x: reed.pos.x - 6 };
    reed.facing = { x: 0, y: -1 };
    expect(campLife(state).seen(reed, []).facing).toEqual({ x: 0, y: 1 });
  });

  it('never hold up or push the player', () => {
    const [free, crowded] = [undefined, gameRules.ai].map((ai) => {
      const rules = { ...gameRules };
      if (!ai) delete rules.ai;
      const session = createSession(sliceGame(), rules, 1);
      const track: Position[] = [];
      let seq = 0;
      // Straight through the gathering and into the leader, and then the player stays there.
      for (let step = 0; step < 150; step += 1) {
        const vector = step < 90 ? { x: step < 40 ? 0.1 : -0.1, y: -1 } : { x: 0, y: 0 };
        session.enqueue({
          generation: 1,
          step,
          seq: (seq += 1),
          command: { type: 'MoveInput', vector },
        });
        track.push({ ...session.step().state.player.pos });
      }
      return { track, cats: session.snapshot().npcs };
    });
    expect(crowded?.track).toEqual(free?.track);
    const { player } = { player: crowded?.track.at(-1) };
    // The leader has made room instead.
    expect(
      apart(crowded?.cats['leader']?.pos ?? { x: 0, y: 0 }, player ?? { x: 0, y: 0 }),
    ).toBeGreaterThan(2 * radius - 0.05);
  });

  it('make room for the player and for each other', () => {
    const state = atDen(4, 780);
    const [reed, ash, fern] = ['reed', 'ash', 'fern'].map((id) => catIn(state, id));
    if (!reed || !ash || !fern) throw new Error('no cats');
    const start = { ...reed.pos };
    state.player.pos = { ...start };
    fern.pos = { ...ash.pos };
    const game = walkingGame(state);
    game.wait(3);
    // They part softly, not at once.
    expect(apart(catIn(game.now(), 'reed').pos, start)).toBeLessThan((3 * walk) / 20 + 0.01);
    game.wait(37);
    const now = game.now();
    expect(now.player.pos).toEqual(start);
    expect(apart(catIn(now, 'reed').pos, start)).toBeGreaterThan(2 * radius - 0.01);
    const { pos } = catIn(now, 'ash');
    expect(apart(catIn(now, 'fern').pos, pos)).toBeGreaterThan(2 * radius - 0.01);
  });

  it('do the same in whatever order a save has listed them', () => {
    const state = sliceGame();
    const turned = structuredClone(state);
    turned.npcs = Object.fromEntries(Object.entries(turned.npcs).reverse());
    const [one, two] = [walkingGame(state), walkingGame(turned)];
    one.wait(600);
    two.wait(600);
    expect(two.now().npcs).toEqual(one.now().npcs);
  });

  it('continue after loading exactly as without it', () => {
    const [direct, loaded] = [walkingGame(sliceGame()), walkingGame(sliceGame())];
    direct.wait(120);
    loaded.wait(120);
    const copy = walkingGame(JSON.parse(JSON.stringify(loaded.now())) as GameState);
    direct.wait(200);
    copy.wait(200);
    expect(copy.now().npcs).toEqual(direct.now().npcs);
  });
});

describe('QUEST-02 a cat that leads the way', () => {
  /** The mentor on the way to the sand, both so many tiles from the passage of the camp. */
  const onTheWay = (cat: Vec2, player: Vec2) => {
    const state = lessonStep('T02', 'way', 'gate');
    state.player.pos = { zone: 'camp', ...player };
    Object.assign(catIn(state, 'birch'), { pos: { zone: 'camp', ...cat } });
    return walkingGame(state);
  };
  const passage =
    world.portals.find(({ id }) => id === 'camp-sand') ??
    world.portals.find(({ zone, to }) => zone === 'camp' && to.startsWith('sand'));
  if (!passage) throw new Error('no passage to the sand');
  const exit = exitOf(passage, world.grids.camp);
  const birch = (game: ReturnType<typeof walkingGame>) => catIn(game.now(), 'birch');

  it('walks to the passage and waits beside it, facing the player', () => {
    const game = onTheWay({ x: 16, y: 24 }, { x: 18, y: 24 });
    let steps = 0;
    while (steps < 400) {
      // The player keeps up with her.
      const { pos } = birch(game);
      const own = game.now().player.pos;
      const gap = apart(pos, own);
      game.steer(gap > 1.6 ? { x: pos.x - own.x, y: pos.y - own.y } : { x: 0, y: 0 });
      game.step();
      steps += 1;
      if (birch(game).gait === 'idle' && apart(birch(game).pos, exit) < 4) break;
    }
    expect(steps).toBeLessThan(300);
    // Beside the opening, so she is never in the way of whoever wants to pass.
    expect(apart(birch(game).pos, exit)).toBeGreaterThan(2 * radius);
    const { pos, facing } = birch(game);
    const own = game.now().player.pos;
    expect(facing.x * (own.x - pos.x) + facing.y * (own.y - pos.y)).toBeGreaterThan(0);
    game.leaveFor('sand');
    expect(birch(game).pos.zone).toBe('sand');
  });

  it('stops for a player who falls behind, and goes on when they come', () => {
    const game = onTheWay({ x: 16, y: 24 }, { x: 24, y: 24 });
    game.wait(40);
    const waiting = birch(game);
    expect(waiting).toMatchObject({ gait: 'idle' });
    game.wait(40);
    expect(birch(game).pos).toEqual(waiting.pos);
    game.walkTo({ x: waiting.pos.x + 1.5, y: waiting.pos.y }, 0.4);
    game.wait(30);
    expect(birch(game).pos).not.toEqual(waiting.pos);
  });

  it('hurries after a player who runs ahead', () => {
    const game = onTheWay({ x: 26, y: 24 }, { x: 13, y: 24 });
    game.step();
    expect(birch(game).gait).toBe('sprint');
  });

  it('comes along from anywhere in the camp once the player leaves', () => {
    const game = onTheWay({ x: 30, y: 26 }, { x: exit.x + 1, y: exit.y });
    game.leaveFor('sand');
    expect(birch(game).pos.zone).toBe('sand');
  });

  it('comes home from behind a closed passage, where nobody could fetch it', () => {
    // In an older save she can be out hunting when her lesson begins.
    const state = lessonStep('T02', 'way', 'gate');
    Object.assign(catIn(state, 'birch'), { pos: { zone: 'creek', x: 28.5, y: 48.5 } });
    expect(isOpenZone(state, 'creek')).toBe(false);
    const game = walkingGame(state);
    game.step();
    expect(birch(game).pos.zone).toBe('camp');
    expect(birch(game).binding?.kind).toBe('companion');
    game.leaveFor('sand');
    for (let left = 1200; left > 0 && game.now().quests['T02']?.stepIndex === 0; left -= 1) {
      game.wait(1);
    }
    expect(game.now().quests['T02']).toMatchObject({ stepIndex: 1, objectives: { follow: 1 } });
  });

  it('waits where the player has left it', () => {
    const state = lessonStep('T02', 'way', 'gate');
    state.world.zones.sand.visited = true;
    const pos = { zone: 'sand' as const, x: 45.5, y: 24.5 };
    Object.assign(catIn(state, 'birch'), { pos });
    const game = walkingGame(state);
    game.wait(100);
    expect(birch(game).pos).toEqual(pos);
  });

  it('waits at the place of the lesson for as long as it takes', () => {
    const game = walkingGame(lessonStep('T02', 'hunt'));
    game.wait(200);
    const { x, y } = placeOf('lessonMentor');
    expect(apart(birch(game).pos, { x, y })).toBeLessThan(1);
    // At the end of the lesson she still waits there for the report.
    const state = lessonStep('T02', 'hunt');
    Object.assign(state.quests['T02'] ?? {}, { status: 'ready' });
    Object.assign(state.quests['T02']?.objectives ?? {}, { catch: 1, second: 1 });
    const ready = walkingGame(state);
    ready.wait(200);
    expect(apart(birch(ready).pos, { x, y })).toBeLessThan(1);
  });
});

import { describe, expect, it } from 'vitest';
import { createFollowing } from '../../src/game/ai/follow.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import type { Command, DomainFact } from '../../src/game/core/commands.ts';
import type { PortalDef } from '../../src/game/core/content.ts';
import type { GameState, Position, Vec2, ZoneId } from '../../src/game/core/state.ts';
import type { Target } from '../../src/game/systems/interaction.ts';
import { nearestTo, targetsInRange } from '../../src/game/systems/interaction.ts';
import type { IsOpen } from '../../src/game/systems/motion.ts';
import {
  closedZone,
  companionsOf,
  createMotion,
  isOpenZone,
} from '../../src/game/systems/motion.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { fits, isSolid } from '../../src/game/world/grid.ts';
import { edgePoint, NORMALS, seatsOf } from '../../src/game/world/portals.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { rulesForState, sliceGame } from '../fixtures/game.ts';

const world = createWorld(content);
const { radius } = balance.movement;
const everywhere: IsOpen = () => true;
const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

const FRIENDS = ['amber', 'thorn'];
function gameAt(pos: Position, companions: readonly Vec2[] = []): GameState {
  const state = sliceGame();
  state.player.pos = { ...pos };
  companions.forEach(({ x, y }, index) => {
    const friend = state.npcs[FRIENDS[index] ?? ''];
    if (!friend) throw new Error('no such friend');
    friend.pos = { zone: pos.zone, x, y };
    friend.activity = 'follow';
    friend.binding = { kind: 'companion', id: 'player' };
  });
  return state;
}

function start(state: GameState, isOpen: IsOpen = everywhere) {
  const session = createSession(
    state,
    { movement: createMotion(world, balance, isOpen), ai: createFollowing(world, balance) },
    1,
  );
  let seq = 0;
  const send = (command: Command) =>
    session.enqueue({
      generation: 1,
      step: session.snapshot().world.activeStep,
      seq: (seq += 1),
      command,
    }).status;
  const go = (x: number, y: number) => send({ type: 'MoveInput', vector: { x, y } });
  const run = (steps: number, each?: (state: Readonly<GameState>) => void) => {
    const facts: DomainFact[] = [];
    for (let step = 0; step < steps; step += 1) {
      const frame = session.step();
      facts.push(...frame.facts);
      each?.(frame.state);
    }
    return facts;
  };
  return { session, send, go, run, now: () => session.snapshot() };
}

/** Open sand in the camp. The speed cases need several free tiles to the right. */
const OPEN: Position = { zone: 'camp', x: 20, y: 20 };

describe('player movement', () => {
  const walked = (change: (state: GameState) => void, commands: Command[], vector: Vec2) => {
    const state = gameAt(OPEN);
    change(state);
    const { go, send, run, now } = start(state);
    commands.forEach(send);
    go(vector.x, vector.y);
    run(20);
    return distance(now().player.pos, OPEN);
  };
  const right = { x: 1, y: 0 };
  const none = () => undefined;

  it.each([
    ['walks', none, [], right, 4.2],
    ['walks diagonally', none, [], { x: 1, y: 1 }, 4.2],
    ['walks with a half pushed stick', none, [], { x: 0.5, y: 0 }, 4.2],
    ['ignores a stick at rest', none, [], { x: 0.1, y: 0 }, 0],
    ['sprints', none, [{ type: 'SetSprint', on: true }], right, 6.5],
    ['crouches', none, [{ type: 'SetCrouch', on: true }], right, 2],
    [
      'prefers crouching to sprinting',
      none,
      [
        { type: 'SetSprint', on: true },
        { type: 'SetCrouch', on: true },
      ],
      right,
      2,
    ],
    [
      'drags itself home without energy',
      (state: GameState) => (state.player.energy = 0),
      [{ type: 'SetSprint', on: true }],
      right,
      2.6,
    ],
    ['limps', (state: GameState) => (state.player.injury = 'wounded'), [], right, 4.2 * 0.85],
    [
      'carries four pieces',
      (state: GameState) => (state.player.prey = state.freshKill.slice(0, 4)),
      [],
      right,
      4.2 * 0.84,
    ],
  ] as [string, (state: GameState) => void, Command[], Vec2, number][])(
    '%s',
    (_, change, commands, vector, tiles) => {
      expect(walked(change, commands, vector)).toBeCloseTo(tiles, 3);
    },
  );

  it('spends stamina, stops at zero, waits and needs a new press', () => {
    const state = gameAt(OPEN);
    state.player.stamina = 2;
    const { send, go, run, now } = start(state);
    send({ type: 'SetSprint', on: true });
    go(1, 0);
    run(3);
    expect(now().player).toMatchObject({ stamina: 0, gait: 'sprint', winded: true });
    run(13);
    expect(now().player).toMatchObject({ stamina: 0, gait: 'walk' });
    run(2);
    expect(now().player.stamina).toBeGreaterThan(0);
    expect(now().player.gait).toBe('walk');
    send({ type: 'SetSprint', on: false });
    run(1);
    send({ type: 'SetSprint', on: true });
    run(1);
    expect(now().player.gait).toBe('sprint');
  });

  it('never enters an obstacle in any zone', () => {
    const directions = [
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
      [0, -1],
      [1, -1],
      [0.3, 1],
      [-1, 0.2],
    ] as const;
    for (const portal of content.portals) {
      const grid = world.grids[portal.zone];
      const { go, send, run } = start(gameAt({ zone: portal.zone, ...seatsOf(portal, grid)[0] }));
      send({ type: 'SetSprint', on: true });
      directions.forEach(([x, y]) => {
        go(x, y);
        run(25, ({ player }) => {
          if (!fits(world.grids[player.pos.zone], player.pos, radius)) {
            throw new Error(`stuck at ${JSON.stringify(player.pos)}`);
          }
        });
      });
    }
  });

  it('slides along a wall', () => {
    const grid = world.grids.camp;
    // First free tile with a wall on its left that goes on below.
    const tile = grid.solid.findIndex((solid, index) => {
      const [x, y] = [index % grid.width, Math.floor(index / grid.width)];
      return (
        solid === 0 &&
        [0, 1, 2].every((down) => isSolid(grid, x - 1, y + down) && !isSolid(grid, x, y + down))
      );
    });
    const pos = { x: (tile % grid.width) + 0.5, y: Math.floor(tile / grid.width) + 0.5 };
    const { go, run, now } = start(gameAt({ zone: 'camp', ...pos }));
    go(-1, 1);
    run(8);
    expect(now().player.pos.x).toBeCloseTo(pos.x - 0.5 + radius, 3);
    expect(now().player.pos.y).toBeCloseTo(pos.y + 8 * 0.21 * Math.SQRT1_2, 2);
  });
});

describe('HUNT-02 paws in a jump and a nose at work', () => {
  it('stands still until the jump is over, then walks on with the same key', () => {
    const state = gameAt(OPEN);
    state.player.action = {
      kind: 'pounce',
      id: 'attack/1',
      startStep: 0,
      from: OPEN,
      direction: { x: 1, y: 0 },
      length: 1.5,
    };
    const { go, run, now } = start(state);
    go(1, 0);
    run(10);
    // Without the rule that lands, nothing moves the cat.
    expect(now().player.pos).toEqual(OPEN);
    expect(now().player.gait).toBe('idle');
    // A cat that drinks may walk away, which ends its drink.
    const drinking = gameAt(OPEN);
    drinking.player.action = { kind: 'drink', startStep: 0 };
    const thirsty = start(drinking);
    thirsty.go(1, 0);
    thirsty.run(1);
    expect(distance(thirsty.now().player.pos, OPEN)).toBeGreaterThan(0.1);
  });

  it('walks at 85 percent while the cat follows a scent', () => {
    const state = gameAt(OPEN);
    state.player.scent = { isOn: true, step: 9999 };
    const { go, run, now } = start(state);
    go(1, 0);
    run(20);
    expect(distance(now().player.pos, OPEN)).toBeCloseTo(4.2 * 0.85, 3);
  });

  it('takes along only those who are in the same zone', () => {
    const state = gameAt({ zone: 'camp', x: 12.5, y: 24 }, [
      { x: 14, y: 24 },
      { x: 16, y: 24 },
    ]);
    const thorn = state.npcs['thorn'];
    if (!thorn) throw new Error('no such friend');
    thorn.pos = { zone: 'oak', x: 20, y: 20 };
    const { go, run, now } = start(state);
    go(-1, 0);
    run(60);
    expect(now().player.pos.zone).toBe('sand');
    expect(now().npcs['amber']?.pos.zone).toBe('sand');
    // The other one waits where it was left.
    expect(now().npcs['thorn']?.pos).toEqual({ zone: 'oak', x: 20, y: 20 });
  });

  it('holds every companion back while the player jumps', () => {
    const state = gameAt(OPEN, [{ x: 26, y: 20 }]);
    const { run, now } = start(state);
    run(5);
    const before = now().npcs['amber'];
    expect(before?.gait).not.toBe('idle');
    const jumping = structuredClone<GameState>(now());
    jumping.player.action = {
      kind: 'pounce',
      id: 'attack/1',
      startStep: 0,
      from: OPEN,
      direction: { x: 1, y: 0 },
      length: 1.5,
    };
    const later = start(jumping);
    later.run(10);
    expect(later.now().npcs['amber']?.pos).toEqual(before?.pos);
    expect(later.now().npcs['amber']?.gait).toBe('idle');
  });
});

describe('MAP-01 passages', () => {
  const outside = ({ side }: PortalDef) => NORMALS[side];
  /** Player in front of the passage, companions behind. */
  const before = (portal: PortalDef, friends: number) => {
    const [seat, ...others] = seatsOf(portal, world.grids[portal.zone]);
    return gameAt({ zone: portal.zone, ...seat }, others.slice(0, friends));
  };
  const cases = content.portals.flatMap((portal) =>
    [0, 2].map((friends) => [portal.id, friends, portal] as const),
  );

  it('covers all 28 ends', () => {
    expect(cases).toHaveLength(56);
  });

  it.each(cases)('%s with %i companions', (_, friends, portal) => {
    const { go, send, run, now } = start(before(portal, friends));
    const { x, y } = outside(portal);
    go(x, y);
    const zones: ZoneId[] = [];
    let split = false;
    const facts = run(30, (state) => {
      const { zone } = state.player.pos;
      if (zones.at(-1) !== zone) zones.push(zone);
      split ||= companionsOf(state).some((npc) => npc.pos.zone !== zone);
    });
    const landing = content.portals.find(({ id }) => id === portal.to);
    if (!landing) throw new Error('no landing');
    expect(split).toBe(false);
    expect(zones).toEqual([portal.zone, landing.zone]);
    expect(facts.filter(({ type }) => type === 'zoneEntered')).toMatchObject([
      { payload: { zone: landing.zone, portalId: portal.id } },
    ]);
    const after = now();
    expect(after.world.zones[landing.zone].visited).toBe(true);
    if (portal.zone === 'camp') {
      expect(after.world.outsideSinceStep).toBeGreaterThan(0);
      expect(after.world.outsideSinceStep).toBeLessThanOrEqual(after.world.activeStep);
    }
    if (landing.zone === 'camp') expect(after.world.outsideSinceStep).toBeUndefined();
    for (const { pos } of companionsOf(after)) {
      expect(fits(world.grids[pos.zone], pos, radius)).toBe(true);
    }
    // The way back is open at once.
    const back = outside(landing);
    go(back.x, back.y);
    send({ type: 'SetSprint', on: true });
    run(60, (state) => {
      if (state.player.pos.zone === portal.zone) go(0, 0);
    });
    expect(now().player.pos.zone).toBe(portal.zone);
    if (portal.zone === 'camp') expect(now().world.outsideSinceStep).toBeUndefined();
    expect(companionsOf(now()).every(({ pos }) => pos.zone === portal.zone)).toBe(true);
  });

  it.each([0, 2])('a closed zone keeps the party of %i together', (friends) => {
    const portal = content.portals.find(({ zone }) => zone === 'camp');
    if (!portal) throw new Error('no passage');
    const { go, run, now } = start(before(portal, friends), () => false);
    const { x, y } = outside(portal);
    go(x, y);
    const facts = run(60);
    expect(facts.some(({ type }) => type === 'zoneEntered')).toBe(false);
    expect(now().player.pos.zone).toBe('camp');
    expect(companionsOf(now()).every(({ pos }) => pos.zone === 'camp')).toBe(true);
    const behind = content.portals.find(({ id }) => id === portal.to)?.zone;
    expect(closedZone(now(), world, () => false)).toBe(behind);
    // As soon as it opens, whoever still stands there and pushes gets through.
    expect(closedZone(now(), world, everywhere)).toBeUndefined();
    const later = start(structuredClone<GameState>(now()));
    later.go(x, y);
    later.run(2);
    expect(later.now().player.pos.zone).toBe(behind);
  });

  it('lets through whoever pushes outward anywhere in the opening', () => {
    for (const portal of content.portals) {
      const grid = world.grids[portal.zone];
      const { x, y } = outside(portal);
      let lanes = 0;
      for (let along = -2.5; along <= portal.width + 2.5; along += 0.25) {
        const pos = edgePoint(portal.side, grid, 2.2, portal.offset + along);
        if (!fits(grid, pos, radius)) continue;
        const { go, run, now } = start(gameAt({ zone: portal.zone, ...pos }));
        go(x, y);
        run(20);
        const end = now().player.pos;
        if (end.zone !== portal.zone) {
          lanes += 1;
          continue;
        }
        // Nobody reaches the edge of the map itself. A wall comes before.
        const edge = edgePoint(portal.side, grid, 0, 0);
        const depth = (edge.x - end.x) * x + (edge.y - end.y) * y;
        expect(depth, `${portal.id} ${along}`).toBeGreaterThan(1);
      }
      expect(lanes, portal.id).toBeGreaterThan(12);
    }
  });

  it('opens only camp and training hollow on the first day', () => {
    const state = sliceGame();
    expect(content.zones.filter(({ id }) => isOpenZone(state, id)).map(({ id }) => id)).toEqual([
      'camp',
      'sand',
    ]);
  });
});

describe('companions', () => {
  it('keep their distance beside a standing player and stay calm', () => {
    const { run, now } = start(
      gameAt(OPEN, [
        { x: OPEN.x + 0.2, y: OPEN.y },
        { x: OPEN.x + 4, y: OPEN.y },
      ]),
    );
    run(60);
    const settled = now();
    for (const { pos } of companionsOf(settled)) {
      expect(distance(pos, OPEN)).toBeGreaterThanOrEqual(1.399);
      expect(distance(pos, OPEN)).toBeLessThanOrEqual(2.601);
    }
    run(40);
    expect(companionsOf(now()).map(({ pos }) => pos)).toEqual(
      companionsOf(settled).map(({ pos }) => pos),
    );
  });

  it('find the way around walls', () => {
    const { run, now } = start(
      gameAt({ zone: 'camp', x: 24, y: 20 }, [
        { x: 18.5, y: 9.5 },
        { x: 37.5, y: 27.5 },
      ]),
    );
    run(200, ({ npcs }) => {
      for (const { pos } of Object.values(npcs)) {
        expect(fits(world.grids.camp, pos, radius)).toBe(true);
      }
    });
    for (const { pos } of companionsOf(now())) {
      expect(distance(pos, { x: 24, y: 20 })).toBeLessThanOrEqual(2.601);
    }
  });

  it('crouch with the player', () => {
    const { send, go, run, now } = start(gameAt(OPEN, [{ x: OPEN.x - 3, y: OPEN.y }]));
    send({ type: 'SetCrouch', on: true });
    go(1, 0);
    run(10);
    expect(now().npcs['amber']?.gait).toBe('crouch');
  });

  it('jump closer only after two seconds out of sight', () => {
    // The far end of a large map is out of view and more than two seconds away.
    const portal = content.portals
      .filter(({ zone }) => zone !== 'camp')
      .sort((a, b) => world.grids[b.zone].width - world.grids[a.zone].width)[0];
    if (!portal) throw new Error('no passage');
    const grid = world.grids[portal.zone];
    const [from] = seatsOf(portal, grid);
    const far = content.portals
      .filter(({ zone }) => zone === portal.zone)
      .map((other) => seatsOf(other, grid)[0])
      .sort((a, b) => distance(b, from) - distance(a, from))[0];
    if (!far) throw new Error('no far point');
    expect(distance(from, far)).toBeGreaterThan(35);
    const { run, now } = start(gameAt({ zone: portal.zone, ...from }, [far]));
    const gap = () => distance(now().npcs['amber']?.pos ?? far, from);
    run(39);
    expect(gap()).toBeGreaterThan(15);
    run(1);
    expect(gap()).toBeLessThanOrEqual(3.001);
  });

  it('part on their way if one walks inside the other', () => {
    const { go, run, now } = start(
      gameAt(OPEN, [
        { x: OPEN.x - 2, y: OPEN.y },
        { x: OPEN.x - 2.1, y: OPEN.y },
      ]),
    );
    go(1, 0);
    run(20);
    const [one, other] = companionsOf(now());
    if (!one || !other) throw new Error('no companions');
    expect([one.gait, other.gait]).toEqual(['walk', 'walk']);
    expect(distance(one.pos, other.pos)).toBeGreaterThan(2 * radius - 0.05);
  });

  it('never hold up the player', () => {
    const { go, run, now } = start(gameAt(OPEN, [{ x: OPEN.x + 1, y: OPEN.y }]));
    go(1, 0);
    run(20);
    expect(now().player.pos.x).toBeCloseTo(OPEN.x + 4.2, 3);
  });

  it('continue from a snapshot exactly like the original', () => {
    const first = start(
      gameAt({ zone: 'camp', x: 24, y: 20 }, [
        { x: 18.5, y: 9.5 },
        { x: 37.5, y: 27.5 },
      ]),
    );
    // Early enough that one companion is still on a path around the wall.
    first.run(3);
    const copy = first.now();
    expect(Object.values(copy.npcs).some(({ follow }) => (follow?.path.length ?? 0) > 0)).toBe(
      true,
    );
    expect(checkState(JSON.parse(JSON.stringify(copy)), rulesForState)).toMatchObject({ ok: true });
    const second = start(copy);
    first.run(50);
    second.run(50);
    expect(second.now()).toEqual(first.now());
  });
});

describe('SIM-04 pauses', () => {
  it('forget held keys and stand still until the last pause ends', () => {
    const { session, send, go, run, now } = start(gameAt(OPEN));
    send({ type: 'SetSprint', on: true });
    go(1, 0);
    run(5);
    const before = now();
    session.setLease({ type: 'acquire', owner: 'menu', reason: 'user' });
    session.setLease({ type: 'acquire', owner: 'tab', reason: 'background' });
    run(2400);
    session.setLease({ type: 'release', owner: 'tab' });
    run(20);
    expect(now()).toEqual(before);
    expect(go(1, 0)).toBe('paused');
    session.setLease({ type: 'release', owner: 'menu' });
    run(20);
    expect(now().player.pos).toEqual(before.player.pos);
    expect(now().player.gait).toBe('idle');
  });
});

describe('things in reach', () => {
  const target = (id: string, kind: Target['kind'], x: number, zone: ZoneId = 'camp') => ({
    id,
    kind,
    pos: { zone, x, y: 0 },
  });
  it('sorts by kind, then distance, then ID', () => {
    const found = targetsInRange(
      { zone: 'camp', x: 0, y: 0 },
      [
        target('stone', 'place', 0),
        target('b', 'npc', 1),
        target('a', 'npc', 1),
        target('near', 'npc', 0.5),
        target('task', 'quest', 1.25),
        target('far', 'quest', 1.26),
        target('elsewhere', 'quest', 0, 'sand'),
      ],
      1.25,
    );
    expect(found.map(({ id }) => id)).toEqual(['task', 'near', 'a', 'b', 'stone']);
  });
  it('gives the closest one to a press, whatever its kind, and the ID settles a tie', () => {
    const nearest = (x: number, range: number, ...targets: Target[]) =>
      nearestTo({ zone: 'camp', x, y: 0 }, targets, range)?.id;
    const quest = target('task', 'quest', 1);
    const mouse = target('mouse', 'collectible', 0.4);
    expect(nearest(0, 1, quest, mouse)).toBe('mouse');
    expect(nearest(0.8, 1, quest, mouse)).toBe('task');
    expect(nearest(0, 1, target('b', 'npc', 1), target('a', 'place', -1))).toBe('a');
    expect(nearest(0, 1, target('far', 'npc', 1.01), target('other', 'npc', 0, 'sand'))).toBe(
      undefined,
    );
  });
});

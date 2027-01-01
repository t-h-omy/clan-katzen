import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { checkState } from '../../src/game/core/check-state.ts';
import type { FactDraft, ModalCommand } from '../../src/game/core/commands.ts';
import { portionsOf } from '../../src/game/core/ledger.ts';
import type { GameState, Position, PreyItem, Vec2 } from '../../src/game/core/state.ts';
import { ZONE_IDS } from '../../src/game/core/state.ts';
import { createFood } from '../../src/game/systems/food.ts';
import { MAX_ON_GROUND } from '../../src/game/systems/ground.ts';
import { isLegal } from '../../src/game/world/recover.ts';
import { standsAt } from '../../src/game/world/validate-maps.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { caught, finishTraining, freeGame, rulesForState, stock } from '../fixtures/game.ts';

const world = createWorld(content);
const food = createFood(balance, content, world);
const reach = balance.movement.interactionRange;
const isOpen = (pos: Position) => isLegal(world, pos, balance.movement.radius);
const apart = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

function goTo(state: GameState, id: string): void {
  const place = content.pois.find((poi) => poi.id === id);
  const [spot] = place ? standsAt(world, place, reach) : [];
  if (!spot) throw new Error(`nobody can stand at ${id}`);
  state.player.pos = { zone: 'camp', ...spot };
}
/** Free play at the pile on day six. Everybody has eaten unless `hungry` is set. */
function atPile(portions: number, { hungry = false, minute = 13 * 60 } = {}): GameState {
  const state = freeGame(6, minute);
  goTo(state, 'pile');
  stock(state, portions);
  if (!hungry) {
    for (const cat of Object.values(state.npcs)) serve(state, cat.id);
  }
  return state;
}
function serve(state: GameState, id: string): void {
  const cat = state.npcs[id];
  if (!cat) throw new Error(`no cat ${id}`);
  cat.fedToday = true;
  state.schedule.needs[id] = { meal: { tick: state.tick, itemId: 'prey/1' } };
  // As if it had been brought by hand, so the pile keeps its portions.
  state.schedule.daily.direct.clan += 1;
}
const carry = (state: GameState, ...items: PreyItem[]) => {
  state.player.prey = items;
  return items;
};
/** Applies a command that must be legal and checks the whole game afterwards. */
function act(state: GameState, command: ModalCommand): { state: GameState; facts: FactDraft[] } {
  const before = structuredClone(state);
  const change = food.modal(state, command);
  expect(state).toEqual(before);
  if (!change) throw new Error(`${command.type} refused`);
  const next = { ...state, ...change.patch };
  const checked = checkState(structuredClone(next), rulesForState);
  expect(checked.ok ? [] : checked.problems).toEqual([]);
  return { state: next, facts: change.facts ?? [] };
}
const refuses = (state: GameState, command: ModalCommand) => {
  expect(food.modal(state, command)).toBeUndefined();
};
const idsOf = (items: readonly PreyItem[]) => items.map(({ id }) => id);

describe('FOOD-01 one piece through all hands', () => {
  it('keeps ID, origin and age of a rabbit from meal to pile', () => {
    let state = atPile(5);
    const [rabbit] = carry(state, caught(state, 'rabbit'));
    if (!rabbit) throw new Error('no rabbit');
    state.player.hunger = 30;
    state = act(state, { type: 'EatPortion', item: rabbit.id, confirmed: false }).state;
    expect(state.player.prey).toEqual([{ ...rabbit, remainingPortions: 2 }]);
    expect(state.player.hunger).toBe(70);

    const dropped = act(state, { type: 'Drop', item: rabbit.id });
    state = dropped.state;
    expect(state.player.prey).toEqual([]);
    expect(state.world.zones.camp.ground).toEqual([
      { item: { ...rabbit, remainingPortions: 2 }, pos: state.player.pos },
    ]);
    expect(dropped.facts).toEqual([
      {
        type: 'preyDropped',
        actor: 'player',
        payload: { itemId: rabbit.id, portions: 2, source: 'player', destination: 'ground' },
      },
    ]);

    // Picking up is a live command, covered with the collecting rules.
    const [lying] = state.world.zones.camp.ground;
    if (!lying) throw new Error('nothing on the ground');
    state = structuredClone(state);
    state.world.zones.camp.ground = [];
    state.player.prey = [lying.item];
    const { state: done, facts } = act(state, { type: 'DepositPrey', items: [rabbit.id] });
    expect(done.player.prey).toEqual([]);
    expect(done.freshKill.at(-1)).toEqual({ ...rabbit, remainingPortions: 2 });
    expect(portionsOf(done.freshKill)).toBe(7);
    expect(done.schedule.daily).toMatchObject({
      incoming: { player: 2 },
      direct: { player: 1 },
      eaten: { player: 0 },
    });
    expect(facts).toEqual([
      {
        type: 'preyDeposited',
        actor: 'player',
        payload: {
          itemId: rabbit.id,
          portions: 2,
          source: 'player',
          destination: 'pile',
          caughtAtTick: rabbit.caughtAtTick,
          origin: rabbit.rootCatchId,
        },
      },
      {
        type: 'stockChanged',
        actor: 'player',
        payload: { before: 5, after: 7, cause: 'delivery' },
      },
    ]);
  });
});

describe('FOOD-02 putting prey on the pile', () => {
  it('takes whole pieces first, skips what does not fit and says what was taken', () => {
    const state = atPile(36);
    const [bitten, rabbit, squirrel, mouse] = carry(
      state,
      caught(state, 'squirrel', { remainingPortions: 1 }),
      caught(state, 'rabbit'),
      caught(state, 'squirrel'),
      caught(state),
    );
    const { state: next, facts } = act(state, {
      type: 'DepositPrey',
      items: idsOf(state.player.prey),
    });
    // Room for four: the rabbit, not the squirrel, then the mouse. Nothing is left for the bite.
    expect(next.player.prey).toEqual([bitten, squirrel]);
    expect(next.freshKill.slice(-2)).toEqual([rabbit, mouse]);
    expect(portionsOf(next.freshKill)).toBe(40);
    expect(facts.filter(({ type }) => type === 'preyDeposited')).toHaveLength(2);
    expect(next.schedule.daily.incoming.player).toBe(4);
  });

  it('works for an empty pile, refuses a full one and takes one more at 39', () => {
    const empty = atPile(0);
    const [mouse] = carry(empty, caught(empty));
    const all: ModalCommand = { type: 'DepositPrey', items: [mouse?.id ?? ''] };
    expect(portionsOf(act(empty, all).state.freshKill)).toBe(1);

    const last = atPile(39);
    carry(last, caught(last, 'squirrel'), caught(last));
    const items = idsOf(last.player.prey);
    const { state: next } = act(last, { type: 'DepositPrey', items });
    expect(portionsOf(next.freshKill)).toBe(40);
    expect(next.player.prey.map(({ kind }) => kind)).toEqual(['squirrel']);

    const full = atPile(40);
    carry(full, caught(full));
    refuses(full, { type: 'DepositPrey', items: idsOf(full.player.prey) });
  });

  it('takes only what was chosen and only from the own bag, near the pile', () => {
    const state = atPile(10);
    const [first, second] = carry(state, caught(state), caught(state));
    if (!first || !second) throw new Error('empty bag');
    expect(act(state, { type: 'DepositPrey', items: [second.id] }).state.player.prey).toEqual([
      first,
    ]);
    refuses(state, { type: 'DepositPrey', items: [] });
    refuses(state, { type: 'DepositPrey', items: [first.id, first.id] });
    refuses(state, { type: 'DepositPrey', items: [first.id, 'prey/9999'] });
    refuses(state, { type: 'DepositPrey', items: [state.freshKill[0]?.id ?? ''] });
    state.player.pos = { zone: 'camp', x: state.player.pos.x + reach + 1, y: state.player.pos.y };
    refuses(state, { type: 'DepositPrey', items: [first.id] });
    state.player.pos.zone = 'sand';
    refuses(state, { type: 'DepositPrey', items: [first.id] });
  });

  it('credits prey to whoever caught it', () => {
    const state = atPile(4);
    carry(state, caught(state), caught(state, 'mouse', { source: 'companion', actorId: 'birch' }));
    const { state: next } = act(state, { type: 'DepositPrey', items: idsOf(state.player.prey) });
    expect(next.schedule.daily.incoming).toMatchObject({ player: 1, companion: 1 });
  });
});

describe('FOOD-02 eating', () => {
  it('stills 40 hunger per portion, up to 100, and ends an hour of starving', () => {
    const state = atPile(10);
    const [mouse] = carry(state, caught(state));
    if (!mouse) throw new Error('empty bag');
    Object.assign(state.player, { hunger: 0, starvingTicks: 700, safeTicks: 0 });
    const { state: next, facts } = act(state, {
      type: 'EatPortion',
      item: mouse.id,
      confirmed: false,
    });
    expect(next.player).toMatchObject({ hunger: 40, starvingTicks: 0, prey: [] });
    expect(facts).toEqual([
      {
        type: 'consumed',
        actor: 'player',
        payload: { itemId: mouse.id, portions: 1, source: 'player', destination: 'player' },
      },
    ]);
    state.player.hunger = 75;
    state.player.starvingTicks = 0;
    const again = act(state, { type: 'EatPortion', item: mouse.id, confirmed: false });
    expect(again.state.player.hunger).toBe(100);
  });

  it('takes the oldest piece of the pile, one portion at a time', () => {
    const state = atPile(0);
    const old = caught(state, 'rabbit', {
      caughtAtTick: state.tick - 18_000,
      spoilAtTick: 6 * 18_000,
    });
    state.freshKill = [caught(state), old];
    state.schedule.daily.opening = 4;
    state.player.hunger = 20;
    refuses(state, { type: 'EatPortion', item: state.freshKill[0]?.id ?? '', confirmed: true });
    const { state: next, facts } = act(state, {
      type: 'EatPortion',
      item: old.id,
      confirmed: false,
    });
    expect(next.freshKill[1]).toEqual({ ...old, remainingPortions: 2 });
    expect(next.schedule.daily.eaten.player).toBe(1);
    expect(facts.at(-1)).toMatchObject({
      type: 'stockChanged',
      payload: { before: 4, after: 3, cause: 'ownMeal' },
    });
    refuses(atPile(0), { type: 'EatPortion', item: 'prey/1', confirmed: true });
    goTo(state, 'healerDen');
    refuses(state, { type: 'EatPortion', item: old.id, confirmed: true });
  });

  it('asks before a cat eats that is already full', () => {
    const state = atPile(10);
    const [mouse] = carry(state, caught(state));
    const item = mouse?.id ?? '';
    state.player.hunger = 99.6;
    expect(food.doubts(state, 'bag')).toEqual({ short: false, penalty: 0, full: true });
    refuses(state, { type: 'EatPortion', item, confirmed: false });
    const { state: next } = act(state, { type: 'EatPortion', item, confirmed: true });
    expect(next.player).toMatchObject({ hunger: 100, reputation: 20 });
    state.player.hunger = 99.4;
    act(state, { type: 'EatPortion', item, confirmed: false });
  });

  it('warns while the pile cannot feed those in need, for the own bag as well', () => {
    // Five are hungry in the morning. Their need of the whole day counts before noon.
    for (const [from, portions, short] of [
      ['bag', 5, false],
      ['bag', 4, true],
      ['pile', 6, false],
      ['pile', 5, true],
    ] as const) {
      const state = atPile(portions, { hungry: true, minute: 8 * 60 });
      state.player.hunger = 50;
      const [mouse] = carry(state, caught(state));
      const item = (from === 'bag' ? mouse?.id : state.freshKill[0]?.id) ?? '';
      expect(food.doubts(state, from)).toEqual({ short, penalty: short ? 3 : 0, full: false });
      if (short) refuses(state, { type: 'EatPortion', item, confirmed: false });
      const { state: next, facts } = act(state, { type: 'EatPortion', item, confirmed: short });
      expect(next.player.reputation).toBe(short ? 17 : 20);
      expect(facts.some(({ type }) => type === 'reputationChanged')).toBe(short);
    }
    // An injured warrior is in need too.
    const state = atPile(0);
    const birch = state.npcs['birch'];
    if (!birch) throw new Error('no birch');
    birch.injury = 'bruised';
    birch.fedToday = false;
    state.schedule.needs['birch'] = {};
    expect(food.doubts(state, 'bag')).toMatchObject({ short: true });
    serve(state, 'birch');
    expect(food.doubts(state, 'bag')).toMatchObject({ short: false });
  });

  it('costs reputation once a day, never below zero and never during the first hand-in', () => {
    const hungry = () => {
      const state = atPile(0, { hungry: true });
      state.player.hunger = 10;
      carry(state, caught(state), caught(state));
      return state;
    };
    const [first, second] = hungry().player.prey;
    const eat = (item: PreyItem | undefined): ModalCommand => ({
      type: 'EatPortion',
      item: item?.id ?? '',
      confirmed: true,
    });
    const { state: once, facts } = act(hungry(), eat(first));
    expect(once.player.reputation).toBe(17);
    expect(once.schedule.daily.breach).toBe(true);
    expect(facts.at(-1)).toEqual({
      type: 'reputationChanged',
      actor: 'player',
      payload: { before: 20, after: 17, cause: 'ateFirst' },
    });
    // The second meal of the day still asks, but costs nothing more.
    expect(food.doubts(once, 'bag')).toMatchObject({ short: true, penalty: 0 });
    expect(act(once, eat(second)).state.player.reputation).toBe(17);
    // Not even if everybody had enough in between, while the cat ate without any harm.
    const between = structuredClone(once);
    carry(between, caught(between), caught(between));
    between.freshKill = Array.from({ length: 9 }, () => caught(between));
    between.schedule.daily.incoming.npc = 9;
    const [harmless, greedy] = between.player.prey;
    expect(food.doubts(between, 'bag')).toMatchObject({ short: false });
    const { state: fine } = act(between, { ...eat(harmless), confirmed: false } as ModalCommand);
    const short = { ...fine, freshKill: [], schedule: structuredClone(fine.schedule) };
    short.schedule.daily.spoiled.pile = 9;
    expect(food.doubts(short, 'bag')).toMatchObject({ short: true, penalty: 0 });
    expect(act(short, eat(greedy)).state.player.reputation).toBe(17);

    const poor = hungry();
    poor.player.reputation = 2;
    expect(act(poor, eat(first)).state.player.reputation).toBe(0);

    const training = hungry();
    training.quests = {};
    finishTraining(training, 'T03');
    expect(food.doubts(training, 'bag')).toEqual({ short: true, penalty: 0, full: false });
    refuses(training, { ...eat(first), confirmed: false } as ModalCommand);
    expect(act(training, eat(first)).state).toMatchObject({
      player: { reputation: 20 },
      schedule: { daily: { breach: false } },
    });
  });
});

describe('FOOD-01 a portion for one cat', () => {
  const besideKit = (portions: number, kind: PreyItem['kind']) => {
    const state = atPile(portions, { hungry: true });
    const kit = state.npcs['kit1'];
    if (!kit) throw new Error('no kit');
    state.player.pos = { ...kit.pos, x: kit.pos.x + 1 };
    const [item] = carry(state, caught(state, kind));
    if (!item) throw new Error('empty bag');
    const give: ModalCommand = { type: 'Give', target: 'kit1', item: item.id };
    return { state, item, give };
  };

  it('feeds a hungry one directly and counts as its only meal', () => {
    const { state, item, give } = besideKit(3, 'squirrel');
    const { state: next, facts } = act(state, give);
    expect(next.npcs['kit1']?.fedToday).toBe(true);
    expect(next.schedule.needs['kit1']).toEqual({ meal: { tick: state.tick, itemId: item.id } });
    expect(next.schedule.daily).toMatchObject({ direct: { clan: 1 }, eaten: { clan: 0 } });
    expect(portionsOf(next.freshKill)).toBe(3);
    expect(next.player.prey).toEqual([{ ...item, remainingPortions: 1 }]);
    expect(facts).toEqual([
      {
        type: 'handedOver',
        actor: 'player',
        payload: { itemId: item.id, portions: 1, source: 'player', destination: 'kit1' },
      },
      { type: 'fed', actor: 'kit1', payload: { npc: 'kit1', itemId: item.id } },
    ]);
  });

  it('goes to the pile for one that has eaten, as a new piece of the same catch', () => {
    const { state, item, give } = besideKit(3, 'rabbit');
    serve(state, 'kit1');
    const { state: next, facts } = act(state, give);
    const split = next.freshKill.at(-1);
    expect(split).toEqual({ ...item, id: split?.id, remainingPortions: 1 });
    expect(split?.id).not.toBe(item.id);
    expect(split?.rootCatchId).toBe(item.rootCatchId);
    expect(next.player.prey).toEqual([{ ...item, remainingPortions: 2 }]);
    expect(next.schedule.daily.incoming.player).toBe(1);
    expect(facts.map(({ type }) => type)).toEqual(['handedOver', 'stockChanged']);
    // The last portion is no new piece.
    const single = besideKit(3, 'mouse');
    serve(single.state, 'kit1');
    expect(act(single.state, single.give).state.freshKill.at(-1)).toEqual(single.item);
  });

  it('still finds room for the last portion, and credits whoever caught the prey', () => {
    const { state, item } = besideKit(39, 'rabbit');
    serve(state, 'kit1');
    const shared = { ...item, source: 'companion' as const, actorId: 'birch' };
    carry(state, shared);
    const { state: next } = act(state, { type: 'Give', target: 'kit1', item: item.id });
    expect(portionsOf(next.freshKill)).toBe(40);
    expect(next.schedule.daily.incoming).toMatchObject({ player: 0, companion: 1 });
  });

  it('is refused before anything is split when the pile is full or nobody is near', () => {
    const { state, give } = besideKit(40, 'rabbit');
    serve(state, 'kit1');
    refuses(state, give);
    const far = besideKit(3, 'rabbit');
    far.state.player.pos.x += reach;
    refuses(far.state, far.give);
    refuses(besideKit(3, 'rabbit').state, { type: 'Give', target: 'kit1', item: 'prey/9999' });
    const { state: other, item } = besideKit(3, 'rabbit');
    refuses(other, { type: 'Give', target: 'nobody', item: item.id });
  });
});

describe('a meal that the player offers from the pile', () => {
  const offered = (state: GameState, id: string) => {
    const change = food.offer(state, id);
    if (!change) return undefined;
    const next = { ...state, ...change.patch };
    const checked = checkState(structuredClone(next), rulesForState);
    expect(checked.ok ? [] : checked.problems).toEqual([]);
    return { next, facts: change.facts ?? [] };
  };

  it('is the meal of the day for a hungry cat, from the oldest piece', () => {
    const state = atPile(3, { hungry: true });
    const [oldest] = state.freshKill;
    expect(food.offerTo(state, 'elder1')).toBe('eats');
    const { next, facts } = offered(state, 'elder1') ?? {};
    expect(next?.npcs['elder1']?.fedToday).toBe(true);
    expect(next?.schedule.needs['elder1']?.meal).toEqual({ tick: state.tick, itemId: oldest?.id });
    expect(portionsOf(next?.freshKill ?? [])).toBe(2);
    // The common meal books it like any other, so the day still adds up.
    expect(next?.schedule.daily).toMatchObject({ eaten: { clan: 1 }, direct: { clan: 0 } });
    expect(facts).toEqual([
      { type: 'mealOffered', actor: 'player', payload: { npc: 'elder1', itemId: oldest?.id } },
      { type: 'fed', actor: 'elder1', payload: { npc: 'elder1', itemId: oldest?.id } },
      {
        type: 'stockChanged',
        actor: 'player',
        payload: { before: 3, after: 2, cause: 'clanMeal' },
      },
    ]);
  });

  it('costs nothing for one that has eaten, even beside an empty pile', () => {
    for (const portions of [3, 0]) {
      const state = atPile(portions);
      expect(food.offerTo(state, 'elder1')).toBe('thanks');
      const { next, facts } = offered(state, 'elder1') ?? {};
      expect(next).toEqual(state);
      expect(facts).toEqual([{ type: 'mealOffered', actor: 'player', payload: { npc: 'elder1' } }]);
    }
  });

  it('cannot come from an empty pile and is for the own clan only', () => {
    const state = atPile(0, { hungry: true });
    expect(food.offerTo(state, 'elder1')).toBe('empty');
    expect(offered(state, 'elder1')).toBeUndefined();
    expect(offered(atPile(3), 'windWarrior2')).toBeUndefined();
  });
});

describe('dropping', () => {
  it('refuses foreign pieces and a zone that is already full of prey', () => {
    const state = atPile(3);
    const [mouse] = carry(state, caught(state));
    const drop: ModalCommand = { type: 'Drop', item: mouse?.id ?? '' };
    refuses(state, { type: 'Drop', item: state.freshKill[0]?.id ?? '' });
    const fill = (count: number) =>
      (state.world.zones.camp.ground = Array.from({ length: count }, () => ({
        item: caught(state),
        pos: { zone: 'camp' as const, x: 20.5, y: 20.5 },
      })));
    fill(MAX_ON_GROUND - 1);
    expect(act(state, drop).state.world.zones.camp.ground).toHaveLength(MAX_ON_GROUND);
    fill(MAX_ON_GROUND);
    refuses(state, drop);
  });

  /** What lies there after so many pieces were dropped one after the other. */
  const dropAt = (pos: Position, count: number, drift = 0) => {
    let state = atPile(3);
    for (let done = 0; done < count; done += 1) {
      state = structuredClone(state);
      state.player.pos = { ...pos, x: pos.x + done * drift };
      const [piece] = carry(state, caught(state));
      state = act(state, { type: 'Drop', item: piece?.id ?? '' }).state;
    }
    return state.world.zones[pos.zone].ground.map((lying) => lying.pos);
  };

  it('lays every piece beside the others and within reach', () => {
    const middle = { zone: 'camp', x: 24, y: 20 } as const;
    const places = dropAt(middle, 9);
    expect(places[0]).toEqual(middle);
    for (const place of places) expect(apart(place, middle)).toBeLessThan(reach);
    const closest = (spots: readonly Position[]) =>
      Math.min(...spots.flatMap((a, at) => spots.slice(at + 1).map((b) => apart(a, b))));
    expect(closest(places)).toBeGreaterThan(0.5);
    // A cat that has gone on a little does not cover the last ones either.
    expect(closest(dropAt(middle, 6, 0.3))).toBeGreaterThan(0.5);
    // From then on pieces share the spot at the cat's own paws.
    expect(dropAt(middle, 11).slice(9)).toEqual([middle, middle]);
  });

  it.each([
    ['a den', { zone: 'camp', x: 35.5, y: 24.5 }, 3],
    ['the edge of the zone', { zone: 'camp', x: 32.5, y: 0.5 }, 2],
  ] as const)('never lays anything into %s', (_, pos, count) => {
    const places = dropAt(pos, count);
    expect(places.map((place) => isOpen(place))).toEqual(places.map(() => true));
    expect(apart(places[0] ?? pos, places[1] ?? pos)).toBeGreaterThan(0.5);
  });

  it('finds open ground wherever a cat can stand', () => {
    const state = atPile(0);
    const pieces = Array.from({ length: 4 }, () => caught(state));
    let stands = 0;
    for (const zone of ZONE_IDS) {
      const { width, height } = world.grids[zone];
      for (let tile = zone.length; tile < width * height; tile += 3) {
        // Not only in the middle of a tile.
        const shift = { x: ((tile * 7) % 10) / 10, y: ((tile * 3) % 10) / 10 };
        const pos = { zone, x: (tile % width) + shift.x, y: Math.floor(tile / width) + shift.y };
        if (!isOpen(pos)) continue;
        stands += 1;
        let now: GameState = { ...state, player: { ...state.player, pos, prey: pieces } };
        for (const { id } of pieces) {
          now = { ...now, ...food.modal(now, { type: 'Drop', item: id })?.patch };
        }
        const places = now.world.zones[zone].ground.map((lying) => lying.pos);
        const where = `${zone} ${pos.x},${pos.y}`;
        expect(places, where).toHaveLength(4);
        expect(places.every(isOpen), where).toBe(true);
        expect(
          places.every((place) => apart(place, pos) < reach),
          where,
        ).toBe(true);
      }
    }
    expect(stands).toBeGreaterThan(3000);
  });
});

describe('the ration of the healer', () => {
  const starving = (change: (state: GameState) => void = () => {}) => {
    const state = atPile(0);
    goTo(state, 'healerDen');
    Object.assign(state.player, { hunger: 9.9, starvingTicks: 0, safeTicks: 0 });
    change(state);
    return state;
  };

  it('helps once in three days when there is nothing else to eat', () => {
    const state = starving();
    expect(food.ration(state)).toEqual({ ok: true });
    const { state: next, facts } = act(state, { type: 'TakeRation' });
    expect(next.player.hunger).toBeCloseTo(49.9);
    expect(next.schedule.lastRationDay).toBe(6);
    // It never was in the pile, so no account mentions it.
    expect(next.schedule.daily).toEqual(state.schedule.daily);
    expect(facts).toEqual([{ type: 'rationTaken', actor: 'player', payload: { day: 6 } }]);
    for (const [day, answer] of [
      [8, { ok: false, reason: 'waiting' }],
      [9, { ok: true }],
    ] as const) {
      expect(food.ration({ ...starving(), day, schedule: next.schedule })).toEqual(answer);
    }
  });

  it.each<[string, (state: GameState) => void, string]>([
    [
      'far away',
      (state) => {
        goTo(state, 'pile');
      },
      'tooFar',
    ],
    ['not in distress', (state) => void (state.player.hunger = 10), 'notNeeded'],
    ['with a full bag', (state) => void carry(state, caught(state)), 'hasFood'],
    ['with prey in the pile', (state) => void (state.freshKill = [caught(state)]), 'hasFood'],
  ])('is refused %s', (_, change, reason) => {
    const state = starving(change);
    expect(food.ration(state)).toEqual({ ok: false, reason });
    refuses(state, { type: 'TakeRation' });
  });

  it('also helps a badly hurt cat that is not yet starving', () => {
    const hurt = starving((state) => Object.assign(state.player, { hp: 24, hunger: 45 }));
    expect(food.ration(hurt)).toEqual({ ok: true });
    hurt.player.hp = 25;
    expect(food.ration(hurt)).toEqual({ ok: false, reason: 'notNeeded' });
  });
});

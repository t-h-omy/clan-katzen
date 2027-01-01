import { describe, expect, it } from 'vitest';
import { heapOf } from '../../src/app/heap.ts';
import { food } from '../../src/app/rules.ts';
import { openGuestStore } from '../../src/app/slots/storage.ts';
import { content } from '../../src/game/content/index.ts';
import { TICKS_PER_DAY } from '../../src/game/core/clock.ts';
import type { SceneFrame } from '../../src/game/core/stage.ts';
import type { GameState, PreyItem } from '../../src/game/core/state.ts';
import { isInNeed } from '../../src/game/systems/clan.ts';
import { atDen } from '../fixtures/den.ts';
import { caught, lay, stock } from '../fixtures/game.ts';
import { loaded } from '../fixtures/loaded.ts';
import { pressAt, setup } from '../fixtures/play.ts';
import { toObject } from '../fixtures/saves.ts';

/** A running game with its own clock. Steps are 50 ms long. */
async function running(state: GameState) {
  const { play, files } = await setup(state);
  let ms = 0;
  let frame: SceneFrame = play.frame(ms);
  const step = (count = 1) => {
    for (let done = 0; done < count; done += 1) frame = play.frame((ms += 50));
    return frame;
  };
  const act = () => {
    play.press('KeyE', 'interact');
    play.release('KeyE');
  };
  /** The whole game as it would be saved now. */
  const saved = async (): Promise<GameState> => {
    play.open('pause');
    await play.save();
    await play.exportNow();
    play.close('pause');
    const file = files.pop();
    if (!file) throw new Error('export missing');
    return toObject(file).payload;
  };
  return { play, step, act, saved };
}
/** Free play in the middle of the camp, away from every place. */
const outside = () => {
  const state = atDen(6, 13 * 60);
  state.player.pos = { zone: 'camp', x: 24, y: 20 };
  return state;
};
const old = (state: GameState): Partial<PreyItem> => ({
  caughtAtTick: state.tick - TICKS_PER_DAY,
  spoilAtTick: state.day * TICKS_PER_DAY,
});
const tooFar = { kind: 'refused', reason: 'tooFar' };
const looksOf = ({ things }: SceneFrame) =>
  things.filter(({ id }) => !id.startsWith('heap/')).map(({ id, kind }) => [id, kind]);

describe('the open bag', () => {
  it('holds the world until its own key closes it', async () => {
    const { play, step } = await running(outside());
    step();
    const { minuteOfDay } = play.vitals();
    play.press('KeyI', 'bag');
    play.release('KeyI');
    expect(play.view().panel).toBe('bag');
    step(100);
    // Another key of the game does nothing here.
    play.press('KeyM', 'map');
    play.release('KeyM');
    expect(play.view().panel).toBe('bag');
    expect(play.vitals().minuteOfDay).toBe(minuteOfDay);
    play.press('KeyI', 'bag');
    expect(play.view().panel).toBeUndefined();
    step(100);
    expect(play.vitals().minuteOfDay).toBeGreaterThan(minuteOfDay);
    play.dispose();
  });

  it('eats one portion, drops and shows both at once', async () => {
    const state = outside();
    const [rabbit, mouse] = [caught(state, 'rabbit'), caught(state)];
    state.player.prey = [rabbit, mouse];
    state.player.hunger = 30;
    const { play, step, saved } = await running(state);
    play.open('bag');
    expect(play.supply()).toMatchObject({ atPile: false, doubts: { bag: { full: false } } });
    expect(play.handle({ type: 'EatPortion', item: rabbit.id, confirmed: false })).toBe(true);
    expect(play.vitals().hunger).toBe(70);
    expect(play.view().prey.map(({ remainingPortions }) => remainingPortions)).toEqual([2, 1]);
    expect(play.handle({ type: 'Drop', item: rabbit.id })).toBe(true);
    expect(play.view().prey).toEqual([mouse]);
    // Out of reach of the pile, and nothing that is not carried.
    expect(play.handle({ type: 'DepositPrey', items: [mouse.id] })).toBe(false);
    expect(play.handle({ type: 'Drop', item: rabbit.id })).toBe(false);
    expect(play.view().prey).toEqual([mouse]);
    play.close('bag');
    step();
    expect(play.view()).toMatchObject({ target: rabbit.id, thing: 'rabbit' });
    const { world } = await saved();
    expect(world.zones.camp.ground).toMatchObject([{ item: { ...rabbit, remainingPortions: 2 } }]);
    play.dispose();
  });

  it('takes no order while it is closed, covered or left', async () => {
    const state = outside();
    const mouse = caught(state);
    state.player.prey = [mouse];
    const { play } = await running(state);
    const drop = { type: 'Drop', item: mouse.id } as const;
    expect(play.handle(drop)).toBe(false);
    play.open('map');
    expect(play.handle(drop)).toBe(false);
    play.close('map');
    play.open('bag');
    play.leave();
    expect(play.handle(drop)).toBe(false);
    play.comeBack();
    expect(play.handle(drop)).toBe(true);
    play.dispose();
  });
});

describe('the pile and the healer', () => {
  it('take what the cat brings and tell how the clan is fed', async () => {
    const state = atDen(6, 13 * 60, 'pile');
    stock(state, 12);
    // Five cats have eaten at noon.
    state.schedule.daily.direct.clan = 5;
    const catches = [caught(state, 'rabbit'), caught(state, 'thrush')];
    state.player.prey = catches;
    const { play, act } = await running(state);
    act();
    expect(play.view()).toMatchObject({ panel: 'place', target: 'pile', pileState: 'scarce' });
    expect(play.supply()).toMatchObject({
      atPile: true,
      cats: 16,
      fed: 5,
      forecast: { day: 6, meal: 'evening', hungry: 11 },
    });
    expect(play.handle({ type: 'DepositPrey', items: catches.map(({ id }) => id) })).toBe(true);
    expect(play.view()).toMatchObject({ prey: [], pile: 17, pileState: 'enough' });
    play.dispose();
  });

  it('count the portion that a meal takes from the pile, but none from the bag', async () => {
    // Nobody has eaten yet.
    const state = atDen(6, 11 * 60, 'pile');
    state.player.prey = [caught(state)];
    state.player.hunger = 50;
    const inNeed = Object.values(state.npcs).filter((cat) => isInNeed(cat)).length;
    expect(inNeed).toBeGreaterThan(0);
    stock(state, inNeed);
    const { play, act } = await running(state);
    act();
    expect(play.supply().doubts).toMatchObject({ bag: { short: false }, pile: { short: true } });
    play.dispose();
  });

  it('keep herbs and give a ration in distress only', async () => {
    const state = atDen(6, 13 * 60, 'healerDen');
    stock(state, 0);
    state.schedule.daily.direct.clan = 5;
    state.player.hunger = 5;
    state.player.herbs = [
      { id: caught(state).id, kind: 'marigold', spotId: 'marigold1', gatheredTick: state.tick },
    ];
    const { play, act } = await running(state);
    act();
    const before = play.supply().herbs;
    expect(play.supply().ration).toEqual({ ok: true });
    const items = play.view().herbs.map(({ id }) => id);
    expect(play.handle({ type: 'DeliverHerb', items })).toBe(true);
    expect(play.view().herbs).toEqual([]);
    expect(play.supply().herbs).toBe(before + 1);
    expect(play.handle({ type: 'TakeRation' })).toBe(true);
    expect(play.vitals().hunger).toBe(45);
    expect(play.supply().ration).toEqual({ ok: false, reason: 'notNeeded' });
    expect(play.handle({ type: 'TakeRation' })).toBe(false);
    play.dispose();
  });
});

describe('things in the world', () => {
  it('are taken with the next step and named once', async () => {
    const state = outside();
    const { item } = lay(state, 'rabbit', { x: 0.8, y: 0 }, { remainingPortions: 2 });
    const { play, step, act } = await running(state);
    expect(play.view()).toMatchObject({ target: item.id, targets: 1, thing: 'rabbit' });
    expect(looksOf(step())).toEqual([[item.id, 'rabbit']]);
    act();
    expect(play.view()).toMatchObject({ panel: undefined, note: undefined, prey: [] });
    expect(looksOf(step())).toEqual([]);
    const { note } = play.view();
    expect(note).toEqual({ kind: 'prey', prey: 'rabbit', portions: 2 });
    expect(play.view()).toMatchObject({ prey: [item], target: undefined, thing: undefined });
    step(20);
    expect(play.view().note).toBe(note);
    play.dispose();
  });

  it('stay where they are if the bag is full, and each press gets its answer', async () => {
    const state = outside();
    state.player.prey = Array.from({ length: 4 }, () => caught(state));
    const { item } = lay(state, 'frog', { x: 0, y: 0.8 });
    const { play, step, act } = await running(state);
    act();
    const first = play.view().note;
    expect(first).toEqual({ kind: 'refused', reason: 'bagFull' });
    expect(looksOf(step(5))).toEqual([[item.id, 'frog']]);
    act();
    expect(play.view().note).toEqual(first);
    expect(play.view().note).not.toBe(first);
    play.dispose();
  });

  it('are herbs as well, up to three bundles', async () => {
    const state = outside();
    const spot = content.herbSpots.find(({ id }) => id === 'marigold1');
    if (!spot) throw new Error('no herb');
    state.player.pos = { zone: spot.zone, x: spot.x + 0.8, y: spot.y + 0.6 };
    state.world.zones[spot.zone].visited = true;
    const { play, step, act } = await running(state);
    expect(play.view()).toMatchObject({ target: 'marigold1', thing: 'marigold' });
    expect(looksOf(step())).toContainEqual(['marigold1', 'marigold']);
    act();
    expect(looksOf(step())).not.toContainEqual(['marigold1', 'marigold']);
    expect(play.view()).toMatchObject({
      note: { kind: 'herb', herb: 'marigold' },
      herbs: [{ kind: 'marigold', spotId: 'marigold1' }],
      thing: undefined,
    });
    play.dispose();

    state.player.herbs = Array.from({ length: 3 }, () => ({
      id: caught(state).id,
      kind: 'yarrow',
      spotId: 'yarrow1',
      gatheredTick: state.tick,
    }));
    const full = await running(state);
    full.act();
    expect(full.play.view().note).toEqual({ kind: 'refused', reason: 'herbsFull' });
    full.play.dispose();
  });

  it('answer the press that is closest to them, even beside the pile', async () => {
    const state = atDen(6, 13 * 60, 'pile');
    const pile = content.pois.find(({ id }) => id === 'pile');
    if (!pile) throw new Error('no pile');
    const { x, y } = state.player.pos;
    const by = { x: (x - pile.x) * 0.6, y: (y - pile.y) * 0.6 };
    const { item, pos } = lay(state, 'mouse', by);
    const { play, step, act } = await running(state);
    // The pile matters more to the button, and Tab leads on.
    expect(play.view()).toMatchObject({ target: 'pile', targets: 2 });
    play.press('Tab', 'cycle');
    play.release('Tab');
    expect(play.view()).toMatchObject({ target: item.id, thing: 'mouse' });
    play.press('Tab', 'cycle');
    play.release('Tab');
    expect(play.view()).toMatchObject({ target: 'pile', thing: undefined });
    pressAt(play, pos);
    step();
    expect(play.view()).toMatchObject({ panel: undefined, prey: [item] });
    act();
    expect(play.view().panel).toBe('place');
    play.dispose();
  });

  it('out of reach answer that they are too far away and mark nothing', async () => {
    const state = outside();
    const { pos } = lay(state, 'mouse', { x: 3, y: 0 });
    const { play, step } = await running(state);
    pressAt(play, { x: pos.x + 0.9, y: pos.y });
    expect(play.view()).toMatchObject({ note: tooFar, goal: undefined });
    const { note } = play.view();
    // Beside it there is only open ground.
    pressAt(play, { x: pos.x + 1.2, y: pos.y });
    step();
    expect(play.view().note).toBe(note);
    expect(play.view().prey).toEqual([]);
    play.dispose();
  });

  it('out of reach still are what a press right on them means, not the pile beside them', async () => {
    const state = atDen(6, 13 * 60, 'pile');
    const pile = content.pois.find(({ id }) => id === 'pile');
    if (!pile) throw new Error('no pile');
    const { x, y } = state.player.pos;
    // Behind the pile, as seen from the cat.
    const { pos } = lay(state, 'mouse', { x: (pile.x - x) * 1.7, y: (pile.y - y) * 1.7 });
    const { play } = await running(state);
    pressAt(play, pos);
    expect(play.view()).toMatchObject({ panel: undefined, note: tooFar });
    // Closer to the pile the same press opens it.
    pressAt(play, { x: pile.x + (pos.x - pile.x) * 0.3, y: pile.y + (pos.y - pile.y) * 0.3 });
    expect(play.view()).toMatchObject({ panel: 'place', target: 'pile' });
    play.dispose();
  });

  it('do not hide a farther place that is closer to the press', async () => {
    const state = atDen(6, 13 * 60);
    state.world.discoveries.push('elderDen');
    const den = content.pois.find(({ id }) => id === 'elderDen');
    if (!den) throw new Error('no den');
    const { x, y } = state.player.pos;
    lay(state, 'mouse', { x: den.x - x + 0.9, y: den.y - y });
    const { play, step } = await running(state);
    pressAt(play, den);
    step();
    expect(play.view()).toMatchObject({ goal: { place: 'elderDen' }, note: undefined });
    pressAt(play, { x: den.x + 0.5, y: den.y });
    expect(play.view().note).toEqual(tooFar);
    play.dispose();
  });

  it('in reach come before a farther place, even one that is closer to the press', async () => {
    const state = atDen(6, 13 * 60);
    state.world.discoveries.push('elderDen');
    const den = content.pois.find(({ id }) => id === 'elderDen');
    if (!den) throw new Error('no den');
    state.player.pos = { zone: 'camp', x: den.x, y: den.y - 2.2 };
    const { item } = lay(state, 'mouse', { x: 0, y: 1 });
    const { play, step } = await running(state);
    expect(play.view()).toMatchObject({ target: item.id, targets: 1 });
    // Half a tile from the den and seven tenths from the mouse.
    pressAt(play, { x: den.x, y: den.y - 0.5 });
    step();
    expect(play.view()).toMatchObject({ prey: [item], goal: undefined });
    play.dispose();
  });

  it('are what a press was meant for when it began, whatever is offered at its end', async () => {
    const state = outside();
    const { item: mouse, pos } = lay(state, 'mouse', { x: -0.6, y: 0 });
    const { item: frog } = lay(state, 'frog', { x: 1.3, y: 0 });
    const { play, step } = await running(state);
    const [offered, pointed] = [play.view().target, play.aimAt(pos)];
    expect([offered, pointed]).toEqual([mouse.id, mouse.id]);
    if (!offered || !pointed) throw new Error('nothing in reach');
    play.press('KeyD', 'right');
    for (let steps = 0; play.view().target === mouse.id; steps += 1) {
      expect(steps).toBeLessThan(20);
      step();
    }
    expect(play.view()).toMatchObject({ target: frog.id, thing: 'frog' });
    play.dropInput();
    // The mouse is still in reach, so both ways take it and leave the frog.
    play.use(offered);
    step();
    expect(play.view()).toMatchObject({ prey: [mouse], note: { prey: 'mouse' } });
    const { note } = play.view();
    // A second press for the same mouse finds nothing and does nothing.
    play.use(offered);
    play.pointAt(pointed);
    step();
    expect(play.view()).toMatchObject({ prey: [mouse], panel: undefined });
    expect(play.view().note).toBe(note);
    play.dispose();
  });

  it('answer a press that has come too late', async () => {
    const state = outside();
    const { item } = lay(state, 'mouse', { x: -1.2, y: 0 });
    const { play, step, act } = await running(state);
    play.press('KeyD', 'right');
    // Still in reach now. The cat moves first in the next step.
    act();
    expect(play.view()).toMatchObject({ target: item.id, note: undefined });
    step();
    expect(play.view()).toMatchObject({ target: undefined, prey: [], note: tooFar });
    const { note } = play.view();
    play.use(item.id);
    const fromButton = play.view().note;
    play.pointAt(item.id);
    const fromWorld = play.view().note;
    expect([fromButton, fromWorld]).toEqual([tooFar, tooFar]);
    // New objects, so each shows for the whole time.
    expect(new Set([note, fromButton, fromWorld]).size).toBe(3);
    // A place is only marked from there, but its button does not lead anywhere.
    play.use('elderDen');
    step();
    expect(play.view()).toMatchObject({ panel: undefined, goal: undefined, note: tooFar });
    expect(play.view().note).not.toBe(fromWorld);
    play.dispose();
  });

  it('are forgotten if a panel comes first', async () => {
    const state = outside();
    lay(state, 'mouse', { x: -1.2, y: 0 });
    const { play, step, act } = await running(state);
    act();
    play.open('pause');
    play.close('pause');
    play.press('KeyD', 'right');
    step(3);
    expect(play.view()).toMatchObject({ target: undefined, prey: [], note: undefined });
    play.dispose();
  });

  it('show the newest answer only', async () => {
    const state = atDen(6, 13 * 60);
    state.world.discoveries.push('warriorDen');
    const { pos } = lay(state, 'mouse', { x: 2, y: 0 });
    const { play, step } = await running(state);
    const at = (id: string) => {
      const place = content.pois.find((poi) => poi.id === id);
      if (!place) throw new Error(`no place ${id}`);
      return place;
    };
    step();
    pressAt(play, pos);
    pressAt(play, at('elderDen'));
    expect(play.view().note).toEqual({ kind: 'refused', reason: 'unknownPlace' });
    pressAt(play, pos);
    expect(play.view().note).toEqual(tooFar);
    // The new mark answers for itself.
    pressAt(play, at('warriorDen'));
    expect(play.view().note).toBeUndefined();
    play.dispose();
  });

  it('look as the state says: a heap that grows, and pale prey on its last day', async () => {
    const heapOf = async (portions: number, camp = true) => {
      const state = outside();
      stock(state, portions);
      state.schedule.daily.direct.clan = 5;
      if (!camp) state.player.pos = { zone: 'sand', x: 30, y: 20 };
      state.world.zones.sand.visited = true;
      const { play, step } = await running(state);
      const { things } = step();
      play.dispose();
      return things.filter(({ id }) => id.startsWith('heap/')).length;
    };
    const sizes = await Promise.all([0, 1, 6, 7, 24, 40].map((portions) => heapOf(portions)));
    expect(sizes).toEqual([0, 1, 2, 3, 8, 14]);
    expect(await heapOf(24, false)).toBe(0);

    const state = outside();
    stock(state, 0);
    state.schedule.daily.direct.clan = 5;
    lay(state, 'mouse', { x: 1, y: 0 });
    lay(state, 'shrew', { x: -1, y: 0 }, old(state));
    const { play, step } = await running(state);
    expect(step().things.map(({ kind, isOld }) => [kind, isOld])).toEqual([
      ['mouse', false],
      ['shrew', true],
    ]);
    play.dispose();
  });

  it('show the whole pile in the heap, not only what came first', () => {
    const state = outside();
    const pile = (['mouse', 'frog', 'thrush'] as const).flatMap((kind) =>
      Array.from({ length: 6 }, () => caught(state, kind)),
    );
    const heap = heapOf(pile, { x: 5, y: 5 }, ({ kind }) => kind === 'thrush');
    // Twelve single portions and six pieces of two make 24.
    expect(heap.map(({ kind }) => kind)).toEqual([
      ...['mouse', 'mouse', 'mouse'],
      ...['frog', 'frog', 'frog'],
      ...['thrush', 'thrush'],
    ]);
    expect(heap.filter(({ isOld }) => isOld)).toEqual(heap.slice(6));
  });
});

describe('a game with prey on the ground', () => {
  /** As the game itself does it when the browser cannot save. */
  const rescued = async (state: GameState) => {
    const store = openGuestStore();
    const exported = await store.emergencyExport('1', state);
    if (!exported.ok) throw new Error(exported.details.join());
    const { bytes } = exported.file;
    const result = await store.importFile('2', 0, bytes, { overwrite: false, migrate: false });
    return result.ok ? result.envelope.payload : result;
  };

  it.each([
    ['beside a den', { x: 35.5, y: 24.5 }, ['mouse', 'vole', 'shrew']],
    ['at the edge of the camp', { x: 32.5, y: 0.5 }, ['mouse', 'rabbit']],
  ] as const)('comes back from an emergency export: %s', async (_, spot, kinds) => {
    let state = outside();
    state.player.pos = { zone: 'camp', ...spot };
    state.player.prey = kinds.map((kind) => caught(state, kind));
    for (const { id } of state.player.prey) {
      state = { ...state, ...food.modal(state, { type: 'Drop', item: id })?.patch };
    }
    expect(state.world.zones.camp.ground).toHaveLength(kinds.length);
    expect(await rescued(state)).toEqual(state);
  });

  it('comes back even if something has got into an obstacle', async () => {
    const state = outside();
    const { item } = lay(state, 'mouse', { x: 0, y: 0 });
    const [lying] = state.world.zones.camp.ground;
    if (!lying) throw new Error('nothing lies there');
    // The rock of the leader.
    const rock = content.pois.find(({ id }) => id === 'highRock');
    if (!rock) throw new Error('no rock');
    lying.pos = { zone: 'camp', x: rock.x, y: rock.y };
    const back = await rescued(state);
    if (!('world' in back)) throw new Error(back.problem);
    const [found] = back.world.zones.camp.ground;
    expect(found?.item).toEqual(item);
    expect(found?.pos).not.toEqual(lying.pos);
  });
});

describe('death with prey', () => {
  it('gives back exactly what the checkpoint held, in the bag, on the ground and in the pile', async () => {
    const state = loaded('pile', 6, 13 * 60);
    state.player.hunger = 0.001;
    state.player.hp = 2;
    const { play, store } = await setup(state);
    const [rabbit, mouse, thrush, squirrel] = state.player.prey.map(({ id }) => id);
    if (!rabbit || !mouse || !thrush || !squirrel) throw new Error('fixture has a full bag');
    play.open('bag');
    const before = play.view().pile;
    expect(play.handle({ type: 'DepositPrey', items: [rabbit, mouse] })).toBe(true);
    expect(play.handle({ type: 'Drop', item: thrush })).toBe(true);
    play.close('bag');
    let ms = 0;
    play.frame(ms);
    while (!play.vitals().dead) {
      if (ms > 100_000) throw new Error('the cat did not starve');
      play.frame((ms += 50));
    }
    expect(play.view()).toMatchObject({ pile: before + 4, prey: [{ id: squirrel }] });
    // Not even an open bag feeds a dead cat.
    play.open('bag');
    expect(play.handle({ type: 'EatPortion', item: squirrel, confirmed: true })).toBe(false);
    expect(play.handle({ type: 'Drop', item: squirrel })).toBe(false);

    const saved = await store.inspect('1');
    if (saved.status !== 'ready') throw new Error('checkpoint unavailable');
    expect(saved).toMatchObject({ revision: 1, envelope: { payload: state } });
    const back = await setup(saved.envelope.payload);
    expect(back.play.view()).toMatchObject({ pile: before, prey: state.player.prey });
    const { things } = back.play.frame(0);
    expect(things.filter(({ id }) => !id.startsWith('heap/'))).toEqual([]);
    back.play.dispose();
    play.dispose();
  });
});

describe('news of the clan', () => {
  /** One minute before something happens. */
  const before = (minute: number, change: (state: GameState) => void = () => undefined) => {
    const state = atDen(6, minute - 1);
    change(state);
    return running(state);
  };

  it('tell in camp what the hunters bring', async () => {
    const { play, step } = await before(9 * 60);
    expect(play.view().news).toBeUndefined();
    step(20);
    expect(play.view().news).toEqual([{ kind: 'hunters', portions: 7 }]);
    play.dispose();

    const away = await before(9 * 60, (state) => {
      state.player.pos = { zone: 'sand', x: 30, y: 20 };
      state.world.zones.sand.visited = true;
      state.world.outsideSinceStep = 0;
    });
    const { pile } = away.play.view();
    away.step(20);
    expect(away.play.view()).toMatchObject({ pile: pile + 7, news: undefined });
    away.play.dispose();
  });

  it('start with the new day and what has spoiled in the own bag', async () => {
    const { play, step } = await before(6 * 60, (state) => {
      state.player.prey = [caught(state, 'rabbit', old(state)), caught(state)];
    });
    expect(play.view().report).toBeUndefined();
    step(20);
    expect(play.view().news).toEqual([
      { kind: 'day', day: 7 },
      { kind: 'spoiled', portions: 3 },
    ]);
    expect(play.view()).toMatchObject({ prey: [{ kind: 'mouse' }], report: { day: 6 } });
    play.dispose();
  });

  it('warn when the supply runs low', async () => {
    const { play, step } = await before(18 * 60, (state) => {
      stock(state, 12);
      state.schedule.daily.direct.clan = 5;
    });
    step(20);
    expect(play.view().news).toEqual([{ kind: 'low' }]);
    play.dispose();
  });

  it('wait until a nap is over', async () => {
    const state = atDen(6, 14 * 60 + 30);
    state.player.energy = 20;
    const { play, step } = await running(state);
    play.open('place');
    expect(play.rest('nap')).toBe(true);
    expect(play.view()).toMatchObject({
      panel: 'rest',
      wake: { newDay: false },
      news: [{ kind: 'hunters', portions: 6 }],
    });
    const { news } = play.view();
    play.close('rest');
    step(5);
    expect(play.view().news).toBe(news);
    play.dispose();
  });

  it('leave the night to its report, where all that has spoiled counts once', async () => {
    const state = atDen(6, 22 * 60);
    stock(state, 20);
    state.schedule.daily.direct.clan = 16;
    // Two of the twenty portions are from yesterday.
    state.freshKill.splice(0, 2, caught(state, 'thrush', old(state)));
    state.player.prey = [caught(state, 'mouse', old(state)), caught(state, 'vole')];
    const item = caught(state, 'rabbit', old(state));
    state.world.zones.pine.ground.push({ item, pos: { zone: 'pine', x: 10, y: 10 } });
    const { play, step, saved } = await running(state);
    play.open('place');
    expect(play.rest('night')).toBe(true);
    const report = {
      day: 6,
      opening: 20,
      spoiled: { pile: 2, bag: 1, ground: 3 },
      closing: 18,
      fed: 16,
    };
    expect(play.view()).toMatchObject({
      panel: 'rest',
      // This also takes back what had not been read before the night.
      news: [],
      wake: { newDay: true, day: 7 },
      prey: [{ kind: 'vole' }],
      pile: 18,
      report,
    });
    play.close('rest');
    step(40);
    expect(play.view().news).toEqual([]);
    const { chronicle, schedule, world } = await saved();
    expect(chronicle.reports).toMatchObject([report]);
    expect(schedule.daily).toMatchObject({
      opening: 18,
      spoiled: { pile: 0, bag: 0, ground: 0 },
    });
    expect(world.zones.pine.ground).toEqual([]);
    play.dispose();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { startPlay } from '../../src/app/game.ts';
import { campLife, gameRules } from '../../src/app/rules.ts';
import { isSettled } from '../../src/game/ai/camp.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { calendarAt, tickAt } from '../../src/game/core/clock.ts';
import { seedStreams } from '../../src/game/core/rng.ts';
import type { HudView } from '../../src/game/core/session.ts';
import type { SceneFrame } from '../../src/game/core/stage.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { memoryBackend } from '../../src/game/persistence/backend.ts';
import { createSlotStore } from '../../src/game/persistence/slot-store.ts';
import type { RestMode } from '../../src/game/core/commands.ts';
import type { BoundaryRule, Rules } from '../../src/game/systems/session.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { NORMALS, seatsOf } from '../../src/game/world/portals.ts';
import { standsAt } from '../../src/game/world/validate-maps.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { atDen } from '../fixtures/den.ts';
import { finishTraining, sliceGame } from '../fixtures/game.ts';
import { codecFixture } from '../fixtures/saves.ts';

const world = createWorld(content);
const STEPS_PER_HOUR = 750;

/** Production rules with every processed boundary written down. */
function recordingRules() {
  const seen: number[] = [];
  const boundary = gameRules.boundary;
  if (!boundary) throw new Error('boundary rule missing');
  const spy: BoundaryRule = (state, at) => {
    seen.push(at.tick);
    return boundary(state, at);
  };
  return { rules: { ...gameRules, boundary: spy } satisfies Rules, seen };
}

/** Steps awake without input and lists every boundary the live clock processed. */
function stayAwake(state: GameState, steps: number) {
  const session = createSession(state, gameRules, 1);
  const seen: number[] = [];
  let before = state.schedule.lastBoundary;
  for (let step = 0; step < steps; step += 1) {
    // A copy of the whole game for each of these steps would take most of the time.
    const after = session.step().state.schedule.lastBoundary;
    if (after !== before) seen.push(after);
    before = after;
  }
  return { state: session.snapshot(), seen };
}

function rest(state: GameState, mode: RestMode) {
  const { rules, seen } = recordingRules();
  const session = createSession(state, rules, 1);
  session.setLease({ type: 'acquire', owner: 'place', reason: 'dialog' });
  const outcome = session.transact({
    generation: 1,
    lease: 'place',
    expectedRevision: session.revision,
    seq: 1,
    command: { type: 'Sleep', mode },
  });
  if (outcome.status !== 'applied') throw new Error(outcome.reason);
  return { state: session.snapshot(), seen, facts: outcome.facts };
}

/** Everything the calendar owns. Needs and action time differ by design. */
const calendarPart = (state: GameState) => ({
  tick: state.tick,
  day: state.day,
  minuteOfDay: state.minuteOfDay,
  season: state.season,
  weather: state.weather,
  windDirection: state.windDirection,
  rng: state.rng,
  schedule: state.schedule,
  tutorial: state.tutorial,
  pos: state.player.pos,
  pile: state.freshKill,
});

describe('SIM-02 sleep against staying awake', () => {
  it('runs the same nine boundaries from D9 21:00 once and charges each activity its own needs', () => {
    const start = atDen(9, 21 * 60);
    start.player.hunger = 90;
    start.player.energy = 50;
    const awake = stayAwake(start, 9 * STEPS_PER_HOUR);
    const asleep = rest(start, 'night');
    const dawn = tickAt(10, 360);
    const hours = Array.from({ length: 9 }, (_, hour) => tickAt(9, 22 * 60) + hour * 750);
    expect(awake.seen).toEqual(hours);
    expect(asleep.seen).toEqual(hours);
    expect(calendarPart(asleep.state)).toEqual(calendarPart(awake.state));
    expect(asleep.state.tick).toBe(dawn);
    expect(asleep.state.rng).not.toEqual(start.rng);
    // Nine hours asleep cost 13.5 hunger, awake 36 in clear weather.
    expect(start.player.hunger - asleep.state.player.hunger).toBeCloseTo(13.5, 9);
    expect(start.player.hunger - awake.state.player.hunger).toBeCloseTo(36, 9);
    expect(asleep.state.player.energy).toBe(100);
    expect(awake.state.player.energy).toBeCloseTo(5, 9);
    // Sleep moves only the calendar, never action time or the body.
    expect(asleep.state.world.activeStep).toBe(start.world.activeStep);
    expect(awake.state.world.activeStep).toBe(start.world.activeStep + 9 * STEPS_PER_HOUR);
    expect(asleep.facts.filter(({ type }) => type === 'dayOpened')).toHaveLength(1);
  });

  it('matches two awake hours with a nap, including the 14:00 weather check', () => {
    const start = atDen(4, 12 * 60);
    start.player.energy = 20;
    const awake = stayAwake(start, 2 * STEPS_PER_HOUR);
    const napped = rest(start, 'nap');
    expect(napped.seen).toEqual([tickAt(4, 13 * 60), tickAt(4, 14 * 60)]);
    expect(awake.seen).toEqual(napped.seen);
    expect(calendarPart(napped.state)).toEqual(calendarPart(awake.state));
    expect(napped.state.player.energy).toBeCloseTo(45, 9);
    expect(start.player.hunger - napped.state.player.hunger).toBeCloseTo(3, 9);
    expect(napped.facts.some(({ type }) => type === 'dayOpened')).toBe(false);
  });

  it('opens the next day exactly once when a night starts at 05:59', () => {
    const start = atDen(9, 5 * 60 + 59);
    const dawn = tickAt(10, 360);
    const awake = stayAwake(start, dawn - start.tick);
    const asleep = rest(start, 'night');
    expect(asleep.seen).toEqual([dawn]);
    expect(awake.seen).toEqual([dawn]);
    expect(calendarPart(asleep.state)).toEqual(calendarPart(awake.state));
    expect(asleep.facts.map(({ type, tick }) => [type, tick])).toEqual([['dayOpened', dawn]]);
  });

  it.each([
    ['a night from the evening on', 20 * 60, 'night', 50],
    ['a night of a few minutes', 5 * 60 + 50, 'night', 50],
    ['a nap at noon', 13 * 60, 'nap', 10],
    ['a nap while the hunters come and go', 8 * 60, 'nap', 10],
  ] as const)('finds the whole clan where the hour puts it after %s', (_, minute, mode, energy) => {
    const start = atDen(6, minute);
    start.player.energy = energy;
    const { birch } = start.npcs;
    if (!birch) throw new Error('no mentor');
    // Who goes along with the player stays there.
    birch.binding = { kind: 'companion', id: 'walk' };
    birch.pos = { ...start.player.pos };
    const { state } = rest(start, mode);
    const { goalOf } = campLife(state);
    const lost = Object.values(state.npcs).filter((cat) => {
      const goal = goalOf(cat);
      return cat.id !== 'birch' && goal && !isSettled(cat, goal);
    });
    expect(lost.map(({ id }) => id)).toEqual([]);
    expect(state.npcs['birch']?.pos).toEqual(start.player.pos);
  });
});

async function setup(state: GameState) {
  const store = createSlotStore(memoryBackend(), codecFixture());
  const created = await store.create('1', 0, state, false);
  if (!created.ok) throw new Error(`fixture save failed: ${created.problem}`);
  const play = startPlay(state, {
    store,
    slotId: '1',
    revision: created.revision,
    options: {
      zoom: 1,
      motion: true,
      outline: false,
      awards: true,
      sprint: 'hold',
      sneak: 'toggle',
      trail: 8,
    },
    touch: false,
    download: () => undefined,
  });
  play.frame(0);
  return { play, store };
}

describe('sleeping in the running game', () => {
  it('sleeps at the den and saves the exact morning while the report holds the game', async () => {
    const start = atDen(9, 21 * 60);
    start.player.energy = 30;
    const { play, store } = await setup(start);
    play.press('key', 'interact');
    play.release('key');
    expect(play.view()).toMatchObject({ panel: 'place', target: 'apprenticeDen' });
    expect(play.restOptions()).toEqual({
      place: 'apprenticeDen',
      isDayDone: false,
      night: {
        ok: true,
        day: 10,
        minuteOfDay: 360,
        energy: 100,
        danger: undefined,
        missesMeeting: false,
      },
      nap: { ok: false, reason: 'tooEarly' },
      gathering: { ok: false, reason: 'tooEarly' },
      evening: { ok: false, reason: 'lesson' },
    });
    expect(play.rest('night')).toBe(true);
    expect(play.view().panel).toBe('rest');
    expect(play.view().wake).toEqual({
      mode: 'night',
      day: 10,
      minuteOfDay: 360,
      // Full health stays full and is not worth a line.
      changes: [
        { stat: 'hunger', before: 90, after: 77 },
        { stat: 'energy', before: 30, after: 100 },
      ],
      hunger: undefined,
      newDay: true,
    });
    expect(play.vitals()).toMatchObject({ day: 10, minuteOfDay: 360, paused: true });
    await vi.waitFor(() => {
      expect(play.view().save).toBe('saved');
    });
    const saved = await store.inspect('1');
    if (saved.status !== 'ready') throw new Error('checkpoint unavailable');
    expect(saved.revision).toBe(2);
    expect(saved.envelope.reason).toBe('day');
    expect(saved.envelope.payload).toMatchObject({ tick: tickAt(10, 360), day: 10 });
    expect(saved.envelope.payload.world.activeStep).toBe(start.world.activeStep);
    // Closing the report resumes play from the saved morning, without a free step.
    play.close('rest');
    play.frame(5000);
    expect(play.hasUnsaved()).toBe(false);
    play.frame(5050);
    expect(play.vitals()).toMatchObject({ paused: false, day: 10 });
    expect(play.hasUnsaved()).toBe(true);
    play.dispose();
  });

  it('keeps the night locked during the first lessons without changing anything', async () => {
    const start = sliceGame();
    const den = content.pois.find(({ id }) => id === 'apprenticeDen');
    if (!den) throw new Error('den missing');
    const [spot] = standsAt(world, den, balance.movement.interactionRange);
    if (!spot) throw new Error('no place to stand at the den');
    start.player.pos = { zone: 'camp', ...spot };
    start.tick = tickAt(1, 20 * 60);
    Object.assign(start, calendarAt(start.tick));
    start.schedule.lastBoundary = start.tick;
    start.tutorial.clockHeld = true;
    const { play, store } = await setup(start);
    play.press('key', 'interact');
    play.release('key');
    expect(play.restOptions()).toMatchObject({
      night: { ok: false, reason: 'lesson' },
      nap: { ok: false, reason: 'tooEarly' },
    });
    expect(play.rest('night')).toBe(false);
    expect(play.view().panel).toBe('place');
    expect(play.vitals()).toMatchObject({ day: 1, minuteOfDay: 20 * 60 });
    expect((await store.inspect('1')).revision).toBe(1);
    play.dispose();
  });

  it('warns about the gathering and rests until 21:30 without a day checkpoint', async () => {
    const { play, store } = await setup(atDen(10, 20 * 60));
    play.press('key', 'interact');
    play.release('key');
    expect(play.restOptions()).toMatchObject({
      night: { ok: true, missesMeeting: true },
      gathering: { ok: true, missesMeeting: false, day: 10, minuteOfDay: 21 * 60 + 30 },
    });
    expect(play.rest('gathering')).toBe(true);
    expect(play.view().wake).toMatchObject({ day: 10, minuteOfDay: 21 * 60 + 30, newDay: false });
    expect(play.view().save).toBe('idle');
    expect((await store.inspect('1')).revision).toBe(1);
    play.dispose();
  });

  it.each([
    [44, undefined],
    [43, 'hungry'],
    [23, 'veryHungry'],
    // Low already before the rest, so no threshold is crossed any more.
    [9, 'veryHungry'],
  ] as const)('reports the hunger on waking after falling asleep at %d', async (hunger, level) => {
    const start = atDen(9, 21 * 60);
    start.player.hunger = hunger;
    const { play } = await setup(start);
    play.press('key', 'interact');
    play.release('key');
    expect(play.rest('night')).toBe(true);
    expect(play.view().wake?.hunger).toBe(level);
    // The report replaces the short warnings of the HUD.
    expect(play.view().warning).toBeUndefined();
    play.dispose();
  });

  it('neither opens the day nor saves when the cat starves exactly at dawn', async () => {
    const start = atDen(9, 21 * 60);
    Object.assign(start.player, { hunger: 0, hp: 18 });
    const { play, store } = await setup(start);
    const write = vi.spyOn(store, 'commit');
    play.press('key', 'interact');
    play.release('key');
    expect(play.restOptions().night).toMatchObject({ ok: true, danger: 'fatal' });
    expect(play.rest('night')).toBe(true);
    expect(play.vitals()).toMatchObject({ dead: true, day: 10, minuteOfDay: 360 });
    expect(play.view()).toMatchObject({ save: 'idle', wake: { newDay: false } });
    play.close('rest');
    play.frame(50);
    await Promise.resolve();
    expect(write).not.toHaveBeenCalled();
    expect((await store.inspect('1')).revision).toBe(1);
    const back = { revision: 1, day: 9, minuteOfDay: 21 * 60, zone: 'camp', lostMs: 0 };
    expect(await play.checkpoint()).toEqual(back);
    play.dispose();
  });

  it('reports a failed morning save and keeps the previous checkpoint', async () => {
    const { play, store } = await setup(atDen(9, 21 * 60));
    const write = vi
      .spyOn(store, 'commit')
      .mockResolvedValueOnce({ ok: false, problem: 'quota', details: [] });
    play.press('key', 'interact');
    play.release('key');
    expect(play.rest('night')).toBe(true);
    await vi.waitFor(() => {
      expect(play.view()).toMatchObject({ save: 'unsaved', problem: 'quota' });
    });
    expect(write).toHaveBeenCalledOnce();
    expect((await store.inspect('1')).revision).toBe(1);
    play.dispose();
  });
});

/** Same commands for every run: a hundred turns, then standing still until death. */
function playToDeath(play: ReturnType<typeof startPlay>) {
  const steps: { zone: string; cat: SceneFrame['cats'][number] | undefined; vitals: HudView }[] =
    [];
  play.frame(0);
  for (let count = 1; !play.vitals().dead; count += 1) {
    if (count > 20_000) throw new Error('the cat did not starve');
    if (count <= 100) {
      const angle = count * 2.4;
      play.grip('stick', { x: Math.cos(angle) + 0.5, y: Math.sin(angle) });
      if (count === 30) play.press('key', 'sprint');
      if (count === 60) play.release('key');
    } else if (count === 101) play.release('stick');
    const { zone, cats } = play.frame(count * 50);
    steps.push({ zone: zone.id, cat: cats[0], vitals: play.vitals() });
  }
  return steps;
}

describe('SIM-03 and SAVE-03 in the running game', () => {
  /** Outside, one tick before the first dawn after the tutorial. */
  function beforeDawnOutside(): GameState {
    const state = sliceGame();
    finishTraining(state);
    const sand = content.pois.find(({ zone }) => zone === 'sand');
    if (!sand) throw new Error('sand place missing');
    const [spot] = standsAt(world, sand, 2);
    if (!spot) throw new Error('no place to stand in the sand pit');
    state.player.pos = { zone: 'sand', ...spot };
    state.world.zones.sand.visited = true;
    state.world.outsideSinceStep = 0;
    state.tick = 17_999;
    Object.assign(state, calendarAt(state.tick));
    state.schedule.lastBoundary = tickAt(1, 5 * 60);
    return state;
  }

  it('opens D2 at tick 18000 and saves outside as soon as that is safe', async () => {
    const { play, store } = await setup(beforeDawnOutside());
    play.frame(50);
    expect(play.vitals()).toMatchObject({ day: 2, minuteOfDay: 360 });
    await vi.waitFor(() => {
      expect(play.view().save).toBe('saved');
    });
    const saved = await store.inspect('1');
    if (saved.status !== 'ready') throw new Error('checkpoint unavailable');
    expect(saved.envelope.reason).toBe('day');
    expect(saved.envelope.payload).toMatchObject({ tick: 18_000, day: 2 });
    expect(saved.envelope.payload.player.pos.zone).toBe('sand');
    play.dispose();
  });

  it('keeps the day checkpoint pending at zero hunger and drops it with the cat', async () => {
    const state = beforeDawnOutside();
    Object.assign(state.player, { hunger: 0, hp: 2 });
    const { play, store } = await setup(state);
    const write = vi.spyOn(store, 'commit');
    let ms = 0;
    for (let frame = 0; frame < 40; frame += 1) play.frame((ms += 50));
    expect(play.vitals()).toMatchObject({ day: 2, dead: false });
    expect(play.view().save).toBe('pending');
    for (let frame = 0; frame < STEPS_PER_HOUR; frame += 1) play.frame((ms += 50));
    expect(play.vitals().dead).toBe(true);
    expect(play.view().save).toBe('idle');
    await Promise.resolve();
    expect(write).not.toHaveBeenCalled();
    expect((await store.inspect('1')).revision).toBe(1);
    play.dispose();
  });

  it('saves the new day outside although a save by hand failed in camp before', async () => {
    const portal = content.portals.find(
      (entry) =>
        entry.zone === 'camp' &&
        content.portals.some((target) => target.id === entry.to && target.zone === 'sand'),
    );
    if (!portal) throw new Error('passage to the sand pit missing');
    const state = beforeDawnOutside();
    state.player.pos = { zone: 'camp', ...seatsOf(portal, world.grids.camp)[0] };
    delete state.world.outsideSinceStep;
    state.tick = 17_900;
    Object.assign(state, calendarAt(state.tick));
    const { play, store } = await setup(state);
    vi.spyOn(store, 'commit').mockResolvedValueOnce({ ok: false, problem: 'quota', details: [] });
    await play.save();
    expect(play.view()).toMatchObject({ save: 'unsaved', problem: 'quota' });
    play.grip('key', NORMALS[portal.side]);
    let ms = 0;
    while (play.view().zone === 'camp' && ms < 90 * 50) play.frame((ms += 50));
    play.release('key');
    expect(play.view()).toMatchObject({ zone: 'sand', save: 'unsaved' });
    expect(play.vitals().day).toBe(1);
    while (play.vitals().day === 1) play.frame((ms += 50));
    await vi.waitFor(() => {
      expect(play.view().save).toBe('saved');
    });
    const saved = await store.inspect('1');
    if (saved.status !== 'ready') throw new Error('checkpoint unavailable');
    expect(saved).toMatchObject({ revision: 2, envelope: { reason: 'day' } });
    expect(saved.envelope.payload).toMatchObject({
      tick: 18_000,
      player: { pos: { zone: 'sand' } },
    });
    play.dispose();
  });

  it('names the save that the way back would load now', async () => {
    const { play, store } = await setup(atDen(9, 21 * 60));
    // The time since the save of another tab is unknown.
    expect((await store.commit('1', 1, beforeDawnOutside())).ok).toBe(true);
    const back = { revision: 2, day: 1, minuteOfDay: 359, zone: 'sand', lostMs: undefined };
    expect(await play.checkpoint()).toEqual(back);
    // An older generation is not promised here. The list of saves offers it with its date.
    const read = await store.inspect('1');
    if (read.status !== 'ready') throw new Error('checkpoint unavailable');
    const older = { ...read, status: 'previous', problem: 'malformed' } as const;
    vi.spyOn(store, 'inspect').mockResolvedValueOnce(older);
    expect(await play.checkpoint()).toBeUndefined();
    play.dispose();
  });

  it('reloads exactly the morning after a later starvation and continues like the first run', async () => {
    const start = atDen(9, 21 * 60);
    start.player.hp = 5;
    start.player.hunger = 14;
    start.player.energy = 30;
    // With this seed rain falls at dawn and stops at 14:00, so a wrong RNG would show.
    start.rng = seedStreams(6);
    const { play, store } = await setup(start);
    play.press('key', 'interact');
    play.release('key');
    expect(play.rest('night')).toBe(true);
    await vi.waitFor(() => {
      expect(play.view().save).toBe('saved');
    });
    const read = await store.inspect('1');
    if (read.status !== 'ready') throw new Error('checkpoint unavailable');
    const morning = read.envelope.payload;
    expect(morning).toMatchObject({ tick: tickAt(10, 360), player: { hp: 25, energy: 100 } });
    expect(morning.player.hunger).toBeCloseTo(0.5, 9);
    expect(morning.rng).not.toEqual(start.rng);
    play.close('rest');
    const name = morning.player.currentName;
    expect(play.vitals().name).toBe(name);

    // A hundred steering commands after the save, then the way into death.
    const first = playToDeath(play);
    expect(first.length).toBeGreaterThan(tickAt(10, 14 * 60) - morning.tick);
    expect(first[99]?.cat?.pos).not.toEqual(first[0]?.cat?.pos);
    expect(first.at(0)?.vitals.weather).toBe('rain');
    expect(first.at(-1)?.vitals.weather).toBe('cloudy');
    // The way back names the morning. Only active play since then is lost.
    expect(await play.checkpoint()).toEqual({
      revision: 2,
      day: 10,
      minuteOfDay: 360,
      zone: 'camp',
      lostMs: first.length * 50,
    });
    const after = await store.inspect('1');
    if (after.status !== 'ready') throw new Error('checkpoint unavailable');
    expect(after.revision).toBe(2);
    expect(after.envelope.payload).toEqual(morning);

    // The loaded game sees the same frames, weather and needs up to the same step.
    const restored = await setup(after.envelope.payload);
    expect(restored.play.look).toEqual(play.look);
    expect(restored.play.vitals()).toMatchObject({
      name,
      day: 10,
      minuteOfDay: 360,
      dead: false,
    });
    expect(playToDeath(restored.play)).toEqual(first);
    play.dispose();
    restored.play.dispose();
  });
});

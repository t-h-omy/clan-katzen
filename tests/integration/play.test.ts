import { describe, expect, it, vi } from 'vitest';
import { world } from '../../src/app/rules.ts';
import { content } from '../../src/game/content/index.ts';
import { NORMALS, seatsOf } from '../../src/game/world/portals.ts';
import { createWorld } from '../../src/game/world/world.ts';
import { atDen } from '../fixtures/den.ts';
import { finishTraining, sliceGame, stock } from '../fixtures/game.ts';
import { pressAt, setup } from '../fixtures/play.ts';
import { toObject } from '../fixtures/saves.ts';

describe('running game', () => {
  it('works out the ways between the zones before its first picture', async () => {
    const prepare = vi.spyOn(world, 'prepare');
    const { play } = await setup();
    expect(prepare).toHaveBeenCalledOnce();
    play.dispose();
    prepare.mockRestore();
  });

  it('saves on a safe camp return after 90 active seconds outside', async () => {
    const world = createWorld(content);
    const portal = content.portals.find(
      (entry) =>
        entry.zone === 'sand' &&
        content.portals.some((target) => target.id === entry.to && target.zone === 'camp'),
    );
    if (!portal) throw new Error('camp passage missing');
    const state = sliceGame();
    finishTraining(state);
    state.player.pos = { zone: 'sand', ...seatsOf(portal, world.grids.sand)[0] };
    state.world.zones.sand.visited = true;
    state.world.outsideSinceStep = 0;
    const { play, store } = await setup(state);
    play.frame(0);
    for (let frame = 1; frame <= 1800; frame += 1) play.frame(frame * 50);
    expect((await store.inspect('1')).revision).toBe(1);
    const direction = NORMALS[portal.side];
    play.grip('finger', direction);
    let frame = 1800;
    while (play.view().zone !== 'camp' && frame < 1860) {
      frame += 5;
      play.frame(frame * 50);
    }
    expect(play.view().zone).toBe('camp');
    await Promise.resolve();
    const saved = await store.inspect('1');
    expect(saved).toMatchObject({ revision: 2, status: 'ready', envelope: { reason: 'return' } });
    if (saved.status !== 'ready') throw new Error('checkpoint unavailable');
    expect(saved.envelope.payload.player.pos.zone).toBe('camp');
    expect(saved.envelope.payload.world.outsideSinceStep).toBeUndefined();
    play.dispose();
  });
  it('does not save after a short trip, even if the game was paused for a long time', async () => {
    const world = createWorld(content);
    const portal = content.portals.find(
      (entry) =>
        entry.zone === 'sand' &&
        content.portals.some((target) => target.id === entry.to && target.zone === 'camp'),
    );
    if (!portal) throw new Error('camp passage missing');
    const state = sliceGame();
    finishTraining(state);
    state.player.pos = { zone: 'sand', ...seatsOf(portal, world.grids.sand)[0] };
    state.world.zones.sand.visited = true;
    state.world.outsideSinceStep = 0;
    const { play, store } = await setup(state);
    play.frame(0);
    for (let frame = 1; frame <= 100; frame += 1) play.frame(frame * 50);
    play.leave();
    play.frame(125000);
    play.comeBack();
    play.resume();
    play.grip('finger', NORMALS[portal.side]);
    let ms = 125000;
    while (play.view().zone !== 'camp' && ms < 128000) {
      ms += 250;
      play.frame(ms);
    }
    expect(play.view().zone).toBe('camp');
    expect((await store.inspect('1')).revision).toBe(1);
    play.dispose();
  });
  it('saves at exactly 1800 outside steps, but not one step earlier', async () => {
    const world = createWorld(content);
    const portal = content.portals.find(
      (entry) =>
        entry.zone === 'sand' &&
        content.portals.some((target) => target.id === entry.to && target.zone === 'camp'),
    );
    if (!portal) throw new Error('camp passage missing');
    const outside = () => {
      const state = sliceGame();
      finishTraining(state);
      state.player.pos = { zone: 'sand', ...seatsOf(portal, world.grids.sand)[0] };
      state.world.zones.sand.visited = true;
      state.world.outsideSinceStep = 0;
      return state;
    };
    const cross = (play: Awaited<ReturnType<typeof setup>>['play']) => {
      play.frame(0);
      play.grip('finger', NORMALS[portal.side]);
      let step = 0;
      while (play.view().zone !== 'camp' && step < 100) play.frame(++step * 50);
      expect(play.view().zone).toBe('camp');
      return step;
    };
    const probe = await setup(outside());
    const crossingSteps = cross(probe.play);
    probe.play.dispose();
    for (const [threshold, revision] of [
      [1799, 1],
      [1800, 2],
    ] as const) {
      const state = outside();
      state.world.activeStep = threshold - crossingSteps;
      state.world.playedTime = state.world.activeStep * 50;
      const { play, store } = await setup(state);
      expect(cross(play)).toBe(crossingSteps);
      await Promise.resolve();
      expect((await store.inspect('1')).revision).toBe(revision);
      play.dispose();
    }
  });
  it('holds the exact return state while a save is delayed and keeps a pause', async () => {
    const world = createWorld(content);
    const portal = content.portals.find(
      (entry) =>
        entry.zone === 'sand' &&
        content.portals.some((target) => target.id === entry.to && target.zone === 'camp'),
    );
    if (!portal) throw new Error('camp passage missing');
    const state = sliceGame();
    finishTraining(state);
    state.player.pos = { zone: 'sand', ...seatsOf(portal, world.grids.sand)[0] };
    state.world.zones.sand.visited = true;
    state.world.activeStep = 1800;
    state.world.playedTime = 90000;
    state.world.outsideSinceStep = 0;
    const { play, store } = await setup(state);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const commit = store.commit.bind(store);
    const write = vi.spyOn(store, 'commit').mockImplementation(async (...args) => {
      await gate;
      return commit(...args);
    });
    play.frame(0);
    play.grip('finger', NORMALS[portal.side]);
    let ms = 0;
    while (play.view().zone !== 'camp' && ms < 3000) play.frame((ms += 250));
    expect(play.view().zone).toBe('camp');
    await vi.waitFor(() => {
      expect(write).toHaveBeenCalledOnce();
    });
    const captured = write.mock.calls[0]?.[2];
    if (!captured) throw new Error('capture missing');
    const now = play.frame((ms += 250));
    play.open('pause');
    const paused = play.frame((ms += 250));
    expect(paused.cats[0]?.pos).toEqual(now.cats[0]?.pos);
    release();
    await vi.waitFor(() => {
      expect(play.view().save).toBe('saved');
    });
    expect(play.vitals().paused).toBe(true);
    const saved = await store.inspect('1');
    if (saved.status !== 'ready') throw new Error('checkpoint unavailable');
    expect(saved.envelope.payload.world.activeStep).toBe(captured.world.activeStep);
    expect(saved.envelope.payload.player.pos).toEqual(captured.player.pos);
    play.dispose();
  });
  it('tries again on a later qualifying return after a save failure', async () => {
    const world = createWorld(content);
    const portal = content.portals.find(
      (entry) =>
        entry.zone === 'sand' &&
        content.portals.some((target) => target.id === entry.to && target.zone === 'camp'),
    );
    if (!portal) throw new Error('camp passage missing');
    const back = content.portals.find((entry) => entry.id === portal.to);
    if (!back) throw new Error('return passage missing');
    const state = sliceGame();
    finishTraining(state);
    state.player.pos = { zone: 'sand', ...seatsOf(portal, world.grids.sand)[0] };
    state.world.zones.sand.visited = true;
    state.world.activeStep = 1800;
    state.world.playedTime = 90000;
    state.world.outsideSinceStep = 0;
    const { play, store } = await setup(state);
    const write = vi
      .spyOn(store, 'commit')
      .mockResolvedValueOnce({ ok: false, problem: 'quota', details: [] });
    let ms = 0;
    play.frame(ms);
    const travel = (direction: { x: number; y: number }, zone: 'camp' | 'sand') => {
      play.grip('finger', direction);
      for (let steps = 0; play.view().zone !== zone && steps < 80; steps += 1)
        play.frame((ms += 50));
      expect(play.view().zone).toBe(zone);
      play.steer('finger', { x: 0, y: 0 });
    };
    travel(NORMALS[portal.side], 'camp');
    await vi.waitFor(() => {
      expect(play.view().save).toBe('unsaved');
    });
    expect(write).toHaveBeenCalledTimes(1);
    travel(NORMALS[back.side], 'sand');
    for (let steps = 0; steps < 1800; steps += 1) play.frame((ms += 50));
    expect(write).toHaveBeenCalledTimes(1);
    travel(NORMALS[portal.side], 'camp');
    await vi.waitFor(() => {
      expect(play.view().save).toBe('saved');
    });
    expect(write).toHaveBeenCalledTimes(2);
    expect((await store.inspect('1')).revision).toBe(2);
    play.dispose();
  });
  it('discards a pending return save on fatal starvation', async () => {
    const world = createWorld(content);
    const portal = content.portals.find(
      (entry) =>
        entry.zone === 'sand' &&
        content.portals.some((target) => target.id === entry.to && target.zone === 'camp'),
    );
    if (!portal) throw new Error('camp passage missing');
    const state = sliceGame();
    finishTraining(state);
    state.player.pos = { zone: 'sand', ...seatsOf(portal, world.grids.sand)[0] };
    state.player.hunger = 0.001;
    state.player.hp = 2;
    state.world.zones.sand.visited = true;
    state.world.activeStep = 1800;
    state.world.playedTime = 90000;
    state.world.outsideSinceStep = 0;
    const { play, store } = await setup(state);
    const write = vi.spyOn(store, 'commit');
    play.frame(0);
    play.grip('finger', NORMALS[portal.side]);
    let ms = 0;
    while (play.view().zone !== 'camp' && ms < 3000) play.frame((ms += 50));
    expect(play.view().zone).toBe('camp');
    expect(play.view().save).toBe('pending');
    play.steer('finger', { x: 0, y: 0 });
    for (let steps = 0; steps < 800; steps += 1) play.frame((ms += 50));
    expect(play.vitals().dead).toBe(true);
    expect(write).not.toHaveBeenCalled();
    expect((await store.inspect('1')).revision).toBe(1);
    play.dispose();
  });
  it('keeps a critical return pending until camp healing makes it safe', async () => {
    const world = createWorld(content);
    const portal = content.portals.find(
      (entry) =>
        entry.zone === 'sand' &&
        content.portals.some((target) => target.id === entry.to && target.zone === 'camp'),
    );
    if (!portal) throw new Error('camp passage missing');
    const state = sliceGame();
    finishTraining(state);
    state.player.pos = { zone: 'sand', ...seatsOf(portal, world.grids.sand)[0] };
    state.player.hp = 24;
    // Food in the pile would help sooner.
    state.player.hunger = 59;
    stock(state, 0);
    state.world.zones.sand.visited = true;
    state.world.activeStep = 1800;
    state.world.playedTime = 90000;
    state.world.outsideSinceStep = 0;
    const { play, store } = await setup(state);
    const write = vi.spyOn(store, 'commit');
    play.frame(0);
    play.grip('finger', NORMALS[portal.side]);
    let ms = 0;
    while (play.view().zone !== 'camp' && ms < 3000) play.frame((ms += 50));
    expect(play.view().zone).toBe('camp');
    expect(play.view().save).toBe('pending');
    expect(play.view().canSave).toBe(false);
    for (let steps = 0; steps < 20; steps += 1) play.frame((ms += 50));
    expect(write).not.toHaveBeenCalled();
    expect((await store.inspect('1')).revision).toBe(1);
    for (let steps = 0; steps < 800; steps += 1) play.frame((ms += 50));
    await vi.waitFor(() => {
      expect(play.view().save).toBe('saved');
    });
    const saved = await store.inspect('1');
    if (saved.status !== 'ready') throw new Error('checkpoint unavailable');
    expect(saved.revision).toBe(2);
    expect(saved.envelope.payload.player.hp).toBeGreaterThanOrEqual(25);
    play.dispose();
  });
  it('freezes after starvation and leaves the checkpoint intact', async () => {
    const state = sliceGame();
    finishTraining(state);
    state.player.hunger = 0.001;
    state.player.hp = 2;
    const { play, store } = await setup(state);
    play.frame(0);
    for (let frame = 1; frame <= 760; frame += 1) play.frame(frame * 50);
    expect(play.vitals().dead).toBe(true);
    play.press('map', 'map');
    // The den of the warriors, still unknown.
    pressAt(play, { x: 35.5, y: 15.5 });
    play.pointAt('warriorDen');
    play.use('warriorDen');
    expect(play.view()).toMatchObject({ panel: undefined, note: undefined });
    const saved = await store.inspect('1');
    expect(saved.status).toBe('ready');
    if (saved.status !== 'ready') throw new Error('checkpoint unavailable');
    expect(saved.envelope.payload).toEqual(state);
    const restored = await setup(saved.envelope.payload);
    const control = await setup(state);
    restored.play.frame(0);
    control.play.frame(0);
    for (let frame = 1; frame <= 100; frame += 1) {
      expect(restored.play.frame(frame * 50)).toEqual(control.play.frame(frame * 50));
      expect(restored.play.vitals()).toEqual(control.play.vitals());
    }
    restored.play.dispose();
    control.play.dispose();
    play.dispose();
  });
  it('discards elapsed time and fractional steps across background pauses', async () => {
    const { play } = await setup();
    play.frame(0);
    play.frame(49);
    play.leave();
    play.comeBack();
    play.resume();
    play.press('KeyD', 'right');
    play.frame(120049);
    expect(play.hasUnsaved()).toBe(false);
    play.frame(120099);
    expect(play.hasUnsaved()).toBe(true);
    play.dispose();
  });

  it('changes nothing while nested pauses and a hidden page overlap for two minutes', async () => {
    const start = atDen(9, 21 * 60);
    Object.assign(start.player, { hunger: 40, energy: 40, stamina: 50 });
    const { play, store } = await setup(start);
    const saved = async () => {
      await play.save();
      const read = await store.inspect('1');
      if (read.status !== 'ready') throw new Error('save missing');
      return read.envelope.payload;
    };
    play.press('KeyW', 'up');
    play.press('ShiftLeft', 'sprint');
    play.frame(0);
    for (let ms = 50; ms <= 500; ms += 50) play.frame(ms);
    // Less than a step is left over. It must not count later.
    play.frame(549);
    play.open('pause');
    const before = await saved();
    expect(before.player.pos.y).toBeLessThan(start.player.pos.y);
    play.open('settings');
    // Hidden and blurred. Going back needs no choice, because the panels still wait.
    play.leave();
    play.leave();
    play.frame(60_549);
    play.press('KeyD', 'right');
    expect(play.grip('finger', { x: 1, y: 0 })).toBe(false);
    play.comeBack();
    expect(play.view()).toMatchObject({ panel: 'settings', away: false });
    play.frame(90_549);
    play.frame(90_599);
    // Only the top one closes.
    play.close('pause');
    expect(play.view().panel).toBe('settings');
    play.close('settings');
    // The one below knows whose button gets the focus, but only until it closes as well.
    expect(play.view()).toMatchObject({ panel: 'pause', closed: 'settings' });
    play.frame(120_549);
    play.frame(120_599);
    expect(play.view()).toMatchObject({ panel: 'pause', sprint: false });
    expect(await saved()).toEqual(before);

    play.close('pause');
    play.steer('finger', { x: 1, y: 0 });
    play.frame(121_000);
    for (let ms = 121_050; ms <= 122_000; ms += 50) play.frame(ms);
    // With the rest from before the pause, this would be one more step.
    play.frame(122_001);
    play.open('pause');
    expect(play.view().closed).toBeUndefined();
    const after = await saved();
    expect(after.player.pos).toEqual(before.player.pos);
    expect(after.world.activeStep - before.world.activeStep).toBe(20);

    // A new key does not bring back the one from before, which is still down.
    play.close('pause');
    play.press('KeyA', 'left');
    for (let ms = 122_050; ms <= 122_550; ms += 50) play.frame(ms);
    play.open('pause');
    const { x, y } = (await saved()).player.pos;
    expect(x).toBeLessThan(before.player.pos.x);
    expect(y).toBe(before.player.pos.y);
    play.dispose();
  });

  it('exports the last committed save rather than the unsaved position', async () => {
    const { play, state, files } = await setup();
    play.frame(0);
    play.press('KeyD', 'right');
    play.frame(100);
    expect(play.hasUnsaved()).toBe(true);
    expect(await play.exportNow()).toBeUndefined();
    const file = files[0];
    if (!file) throw new Error('export missing');
    expect(toObject(file).payload.player.pos).toEqual(state.player.pos);
    play.dispose();
  });

  it('retains both warnings when hunger and energy cross thresholds in one frame', async () => {
    const state = sliceGame();
    state.player.hunger = 30.001;
    state.player.energy = 20.001;
    const { play } = await setup(state);
    play.frame(0);
    play.frame(50);
    expect(play.view().warning?.map(({ stat, threshold }) => [stat, threshold])).toEqual([
      ['hunger', 30],
      ['energy', 20],
    ]);
    play.dispose();
  });

  it('keeps the first warning visible when a second arrives in the next frame', async () => {
    const state = sliceGame();
    state.player.hunger = 30.001;
    state.player.energy = 20.01;
    const { play } = await setup(state);
    play.frame(0);
    play.frame(50);
    expect(play.view().warning?.map(({ stat }) => stat)).toEqual(['hunger']);
    play.frame(100);
    expect(play.view().warning?.map(({ stat }) => stat)).toEqual(['hunger', 'energy']);
    play.frame(1600);
    expect(play.view().warning).toBeUndefined();
    play.dispose();
  });

  it('finds routes to places with blocked centres and back to camp', async () => {
    const state = sliceGame();
    state.world.discoveries = ['highRock', 'oldStump'];
    const { play } = await setup(state);
    play.open('map');
    expect(play.setGoal({ zone: 'camp', place: 'highRock' })).toBe(true);
    expect(play.setGoal({ zone: 'sand', place: 'oldStump' })).toBe(true);
    play.dispose();
    const sand = sliceGame();
    sand.player.pos = { zone: 'sand', x: 30, y: 20 };
    sand.world.zones.sand.visited = true;
    const { play: away } = await setup(sand);
    away.open('map');
    expect(away.setGoal({ zone: 'camp' })).toBe(true);
    away.dispose();
  });

  describe('a press on the world', () => {
    const unknown = { kind: 'refused', reason: 'unknownPlace' };
    const warriorDen = { zone: 'camp', place: 'warriorDen' };
    const at = (id: string, dx = 0, dy = 0) => {
      const place = content.pois.find((poi) => poi.id === id);
      if (!place) throw new Error(`no place ${id}`);
      return { x: place.x + dx, y: place.y + dy };
    };
    /** Stands in the middle of the camp, more than six tiles from both dens and the rock. */
    const inCamp = async (...discoveries: string[]) => {
      const state = sliceGame();
      // Before the first lesson has shown the map, nothing farther away counts.
      finishTraining(state);
      state.world.discoveries = discoveries;
      const { play, files } = await setup(state);
      play.frame(0);
      let ms = 0;
      const press = (pos: { x: number; y: number }) => {
        pressAt(play, pos);
        ms += 50;
        play.frame(ms);
        return play.view().goal;
      };
      return { play, press, files };
    };

    it('marks a farther place, never walks there and never takes the mark back', async () => {
      const { play, press, files } = await inCamp('warriorDen', 'leaderDen');
      const { x, y } = play.view();
      expect(press(at('warriorDen'))).toEqual(warriorDen);
      expect(press(at('warriorDen'))).toEqual(warriorDen);
      expect(play.view()).toMatchObject({ x, y, panel: undefined, note: undefined });
      expect(play.view().distance).toBeGreaterThan(10);
      // The next one replaces it.
      expect(press(at('leaderDen'))).toEqual({ zone: 'camp', place: 'leaderDen' });
      play.open('pause');
      await play.save();
      await play.exportNow();
      const file = files[0];
      if (!file) throw new Error('export missing');
      expect(toObject(file).payload.world.target).toEqual({ zone: 'camp', place: 'leaderDen' });
      play.dispose();
    });

    it('means the closest place of this zone up to two and a half tiles away', async () => {
      const { play, press } = await inCamp('warriorDen', 'leaderDen', 'highRock', 'training');
      // The training ground lies here in the next zone.
      expect(press(at('training'))).toBeUndefined();
      expect(press(at('warriorDen', -2.6))).toBeUndefined();
      expect(press(at('warriorDen', -2.4))).toEqual(warriorDen);
      // Between two places that are three tiles apart in both directions.
      expect(press(at('leaderDen', 1.4, -1.4))).toMatchObject({ place: 'leaderDen' });
      expect(press(at('leaderDen', 1.6, -1.6))).toMatchObject({ place: 'highRock' });
      play.dispose();
    });

    it('reports every press on an unknown place and keeps the mark', async () => {
      const { play, press } = await inCamp('warriorDen');
      press(at('warriorDen'));
      expect(press(at('leaderDen'))).toEqual(warriorDen);
      const first = play.view().note;
      expect(first).toEqual(unknown);
      expect(press(at('leaderDen'))).toEqual(warriorDen);
      const second = play.view().note;
      expect(second).toEqual(unknown);
      // A new object, so it shows again for the whole time.
      expect(second).not.toBe(first);
      // Open ground is no place at all.
      press({ x: 30, y: 20 });
      expect(play.view().note).toBe(second);
      play.dispose();
    });

    it('takes the report back with a new goal, in the world and on the map', async () => {
      const { play, press } = await inCamp('warriorDen');
      // The first step finds what lies right beside the cat.
      press({ x: 30, y: 20 });
      press(at('leaderDen'));
      expect(play.view().note).toEqual(unknown);
      expect(press(at('warriorDen'))).toEqual(warriorDen);
      expect(play.view().note).toBeUndefined();
      press(at('leaderDen'));
      expect(play.view().note).toEqual(unknown);
      // Also with the goal that was already there.
      expect(press(at('warriorDen'))).toEqual(warriorDen);
      expect(play.view().note).toBeUndefined();
      press(at('leaderDen'));
      expect(play.view().note).toEqual(unknown);
      play.open('map');
      expect(play.setGoal({ zone: 'sand' })).toBe(true);
      expect(play.view().note).toBeUndefined();
      play.dispose();
    });

    it('takes the report back with a find', async () => {
      const state = atDen(9, 540);
      state.world.discoveries = [];
      const { play } = await setup(state);
      play.frame(0);
      pressAt(play, at('elderDen'));
      expect(play.view()).toMatchObject({ found: undefined, note: unknown });
      play.frame(50);
      expect(play.view()).toMatchObject({ found: 'apprenticeDen', note: undefined });
      play.dispose();
    });

    it('opens a place in reach and does not mark it', async () => {
      const state = atDen(1, 540);
      state.world.discoveries = ['warriorDen'];
      state.world.target = { zone: 'camp', place: 'warriorDen' };
      const { play } = await setup(state);
      play.frame(0);
      play.frame(50);
      expect(play.view()).toMatchObject({ target: 'apprenticeDen', goal: warriorDen });
      // Beside it nothing happens, not even to the mark.
      pressAt(play, at('apprenticeDen', 2));
      play.frame(100);
      expect(play.view()).toMatchObject({ panel: undefined, goal: warriorDen, note: undefined });
      pressAt(play, at('apprenticeDen', 1.4));
      expect(play.view().panel).toBe('place');
      play.close('place');
      play.frame(150);
      expect(play.view().goal).toEqual(warriorDen);
      play.dispose();
    });

    it('does nothing under a panel or while the window is left', async () => {
      const { play, press } = await inCamp('warriorDen');
      play.open('map');
      expect(press(at('warriorDen'))).toBeUndefined();
      expect(press(at('leaderDen'))).toBeUndefined();
      // Not even if the press began before.
      play.pointAt('warriorDen');
      play.use('warriorDen');
      expect(play.view()).toMatchObject({ panel: 'map', goal: undefined, note: undefined });
      play.close('map');
      play.leave();
      expect(press(at('warriorDen'))).toBeUndefined();
      expect(press(at('leaderDen'))).toBeUndefined();
      play.resume();
      expect(play.view()).toMatchObject({ goal: undefined, note: undefined });
      // The first picture after a pause only starts the clock.
      press({ x: 30, y: 20 });
      expect(press(at('warriorDen'))).toEqual(warriorDen);
      play.dispose();
    });

    it('also marks from deep inside foreign land', async () => {
      const state = sliceGame();
      finishTraining(state);
      state.player.pos = { zone: 'wind', x: 2.5, y: 14.5 };
      state.world.zones.wind.visited = true;
      state.world.discoveries = ['hill', 'highRock'];
      const { play } = await setup(state);
      play.frame(0);
      pressAt(play, at('hill'));
      play.frame(50);
      expect(play.view().goal).toEqual({ zone: 'wind', place: 'hill' });
      expect(play.view().distance).toBeGreaterThan(20);
      play.open('map');
      expect(play.setGoal({ zone: 'camp', place: 'highRock' })).toBe(true);
      expect(play.view().via).toBe('sand');
      play.dispose();
    });
  });

  it('leads on behind a passage', async () => {
    const world = createWorld(content);
    const portal = content.portals.find(({ id }) => id === 'sand-camp');
    if (!portal) throw new Error('camp passage missing');
    const state = sliceGame();
    state.player.pos = { zone: 'sand', ...seatsOf(portal, world.grids.sand)[0] };
    state.world.zones.sand.visited = true;
    state.world.discoveries = ['highRock'];
    state.world.target = { zone: 'camp', place: 'highRock' };
    const { play } = await setup(state);
    play.frame(0);
    expect(play.view()).toMatchObject({ via: 'camp', way: ['sand-camp'] });
    play.grip('finger', NORMALS[portal.side]);
    for (let ms = 50; play.view().zone !== 'camp' && ms < 3000; ms += 50) play.frame(ms);
    expect(play.view()).toMatchObject({ zone: 'camp', goal: state.world.target, way: [] });
    expect(play.view().via).toBeUndefined();
    // From the western passage to the rock in the middle.
    expect(play.view().distance).toBeGreaterThan(20);
    play.dispose();
  });

  it('takes the report about an unknown place back behind a passage', async () => {
    const world = createWorld(content);
    const portal = content.portals.find(({ id }) => id === 'sand-camp');
    const training = content.pois.find(({ id }) => id === 'training');
    if (!portal || !training) throw new Error('camp passage or training ground missing');
    const state = sliceGame();
    finishTraining(state);
    state.player.pos = { zone: 'sand', ...seatsOf(portal, world.grids.sand)[0] };
    state.world.zones.sand.visited = true;
    const { play } = await setup(state);
    play.frame(0);
    pressAt(play, training);
    play.grip('finger', NORMALS[portal.side]);
    play.frame(50);
    expect(play.view()).toMatchObject({ zone: 'sand', note: { reason: 'unknownPlace' } });
    for (let ms = 100; play.view().zone !== 'camp' && ms < 3000; ms += 50) play.frame(ms);
    expect(play.view()).toMatchObject({ zone: 'camp', found: undefined, note: undefined });
    play.dispose();
  });

  it('offers no goal that the map does not show', async () => {
    const { play } = await setup();
    for (const isMap of [true, false]) {
      if (isMap) play.open('map');
      else play.close('map');
      expect(play.setGoal({ zone: 'camp', place: 'highRock' })).toBe(false);
      expect(play.setGoal({ zone: 'camp' })).toBe(false);
      expect(play.setGoal({ zone: 'oak' })).toBe(false);
      expect(play.setGoal({ zone: 'sand' })).toBe(true);
    }
    play.dispose();
  });

  it('restores a tracked destination and saves it without losing it to a menu', async () => {
    const state = sliceGame();
    state.world.discoveries = ['oldStump'];
    const { play, files } = await setup(state);
    play.open('map');
    expect(play.setGoal({ zone: 'sand', place: 'oldStump' })).toBe(true);
    expect(play.view().goal).toEqual({ zone: 'sand', place: 'oldStump' });
    play.close('map');
    play.open('pause');
    await play.save();
    await play.exportNow();
    const file = files[0];
    if (!file) throw new Error('export missing');
    const restored = await setup(toObject(file).payload);
    expect(restored.play.view().goal).toEqual({ zone: 'sand', place: 'oldStump' });
    expect(restored.play.view().via).toBe('sand');
    restored.play.dispose();
    play.dispose();
  });
});

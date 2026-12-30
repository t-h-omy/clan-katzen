import { describe, expect, it } from 'vitest';
import { startPlay } from '../../src/app/game.ts';
import { memoryBackend } from '../../src/game/persistence/backend.ts';
import { createSlotStore } from '../../src/game/persistence/slot-store.ts';
import { sliceGame } from '../fixtures/game.ts';
import { codecFixture, toObject } from '../fixtures/saves.ts';

async function setup(state = sliceGame()) {
  const store = createSlotStore(memoryBackend(), codecFixture());
  const created = await store.create('1', 0, state, false);
  if (!created.ok) throw new Error('fixture save failed');
  const files: Uint8Array[] = [];
  const play = startPlay(state, {
    store,
    slotId: '1',
    revision: created.revision,
    options: { zoom: 1, motion: true, outline: false, sprint: 'hold', sneak: 'toggle' },
    touch: true,
    download: (file) => files.push(file.bytes),
  });
  return { play, state, files, store };
}

describe('running game', () => {
  it('freezes after starvation and leaves the checkpoint intact', async () => {
    const state = sliceGame();
    state.tutorial.stage = 'done';
    state.player.hunger = 0.001;
    state.player.hp = 2;
    const { play, store } = await setup(state);
    play.frame(0);
    for (let frame = 1; frame <= 760; frame += 1) play.frame(frame * 50);
    expect(play.vitals().dead).toBe(true);
    play.press('map', 'map');
    expect(play.view().panel).toBeUndefined();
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

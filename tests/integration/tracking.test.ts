import { describe, expect, it } from 'vitest';
import { openGuestStore } from '../../src/app/slots/storage.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import type { MapTarget } from '../../src/game/core/state.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { createTracking } from '../../src/game/systems/tracking.ts';
import { sliceGame } from '../fixtures/game.ts';
import { codecFixture, resign, toObject } from '../fixtures/saves.ts';

const tracking = createTracking(content, balance.movement.interactionRange);
const noOverwrite = { overwrite: false, migrate: false };
const rock = { zone: 'camp', place: 'highRock' } as const;
const hollow = { zone: 'sand' } as const;

function setup() {
  const state = sliceGame();
  state.world.discoveries.push(rock.place);
  const session = createSession(state, tracking, 1);
  let seq = 0;
  const choose = (target: MapTarget | undefined, expectedRevision = session.revision) =>
    session.transact({
      generation: 1,
      lease: 'map',
      expectedRevision,
      seq: ++seq,
      command: { type: 'Track', target },
    });
  const open = () => session.setLease({ type: 'acquire', owner: 'map', reason: 'map' });
  /** As from a click in the running game. */
  const mark = (target: MapTarget | undefined) =>
    session.enqueue({
      generation: 1,
      step: session.snapshot().world.activeStep,
      seq: ++seq,
      command: { type: 'Track', target },
    });
  return { session, choose, open, mark };
}

describe('saved map destination', () => {
  it.each([rock, hollow])(
    'round-trips only the destination $zone through save and import',
    async (goal) => {
      const { session, choose, open } = setup();
      open();
      const input = { ...goal };
      expect(choose(input).status).toBe('applied');
      input.zone = input.zone === 'camp' ? 'sand' : 'camp';
      const save = session.capture(['manual']);
      if (!save.ok) throw new Error(save.reason);
      expect(save.state.world.target).toStrictEqual(goal);
      const store = openGuestStore();
      const created = await store.create('1', 0, save.state, false);
      if (!created.ok) throw new Error(created.details.join());
      const exported = await store.exportSlot('1');
      if (!exported.ok) throw new Error(exported.problem);
      const imported = await store.importFile('2', 0, exported.file.bytes, noOverwrite);
      if (!imported.ok) throw new Error(imported.details.join());
      expect(imported.envelope.payload).toStrictEqual(save.state);
      const resumed = createSession(imported.envelope.payload, tracking, 2);
      expect(resumed.step().state.world.target).toStrictEqual(goal);
    },
  );

  it('keeps the previous choice on illegal or stale input and allows clearing while paused', () => {
    const { session, choose, open } = setup();
    expect(choose(rock)).toMatchObject({ reason: 'notTopLease' });
    open();
    expect(choose(hollow).status).toBe('applied');
    expect(choose(rock, 0)).toMatchObject({ reason: 'staleRevision' });
    expect(choose({ zone: 'oak' })).toMatchObject({ reason: 'illegal' });
    expect(choose({ zone: 'camp', place: 'pile' })).toMatchObject({ reason: 'illegal' });
    expect(session.step().state.world.target).toEqual(hollow);
    expect(choose(undefined).status).toBe('applied');
    expect(session.snapshot().world).not.toHaveProperty('target');
    expect(session.snapshot().world.activeStep).toBe(0);
  });

  it('clears on the requested HUD step and emits exactly one fact', () => {
    const { session, choose, open } = setup();
    open();
    choose(hollow);
    session.setLease({ type: 'release', owner: 'map' });
    expect(
      session.enqueue({
        generation: 1,
        step: 1,
        seq: 2,
        command: { type: 'Track', target: undefined },
      }).status,
    ).toBe('queued');
    expect(session.step().state.world.target).toEqual(hollow);
    const frame = session.step();
    expect(frame.state.world).not.toHaveProperty('target');
    expect(frame.facts).toMatchObject([
      { type: 'trackingChanged', payload: { target: undefined } },
    ]);
    expect(session.step().facts).toEqual([]);
  });

  it('takes a destination on a live step and tells about each change once', () => {
    const { session, mark } = setup();
    const changes = () =>
      session
        .step()
        .facts.map(({ type, payload }) => [type, 'target' in payload ? payload.target : payload]);
    expect(mark(rock).status).toBe('queued');
    expect(session.snapshot().world).not.toHaveProperty('target');
    expect(changes()).toEqual([['trackingChanged', rock]]);
    expect(session.snapshot().world.target).toStrictEqual(rock);
    mark(rock);
    expect(changes()).toEqual([]);
    // Of several commands in one step the last one counts.
    mark(undefined);
    mark(hollow);
    expect(changes()).toEqual([['trackingChanged', hollow]]);
    mark(rock);
    mark(undefined);
    expect(changes()).toEqual([['trackingChanged', undefined]]);
    expect(session.snapshot().world).not.toHaveProperty('target');
  });

  it('keeps the previous choice on an illegal live command', () => {
    const { session, mark } = setup();
    mark(hollow);
    session.step();
    for (const target of [
      { zone: 'oak' },
      { zone: 'camp' },
      { zone: 'camp', place: 'pile' },
      { zone: 'sand', place: 'highRock' },
    ] as const) {
      mark(target);
      expect(session.step().facts).toEqual([]);
      expect(session.snapshot().world.target).toEqual(hollow);
    }
  });

  it.each([undefined, hollow])('never swaps %o for a place that is already in reach', (goal) => {
    const state = sliceGame();
    state.world.discoveries.push(rock.place);
    if (goal) state.world.target = goal;
    state.player.pos = { zone: 'camp', x: 24.5, y: 10.75 };
    const session = createSession(state, tracking, 1);
    const command = { type: 'Track', target: rock } as const;
    session.enqueue({ generation: 1, step: 0, seq: 1, command });
    const frame = session.step();
    expect(frame.state.world.target).toEqual(goal);
    expect(frame.facts).toEqual([]);
  });

  it.each([rock, hollow])('clears upon arriving at $zone in the movement phase', (goal) => {
    const state = sliceGame();
    state.world.discoveries.push(rock.place);
    state.world.target = goal;
    const session = createSession(
      state,
      {
        ...tracking,
        movement: ({ player }) => ({
          patch: { player: { ...player, pos: { zone: goal.zone, x: 24.5, y: 10.75 } } },
        }),
      },
      1,
    );
    const arrived = session.step();
    expect(arrived.state.world).not.toHaveProperty('target');
    expect(arrived.facts).toMatchObject([{ type: 'trackingChanged' }]);
  });

  it('rejects invalid destinations even with a matching checksum', async () => {
    const { session } = setup();
    const encoded = await codecFixture().encode({
      slotId: '1',
      parentSaveId: null,
      payload: session.snapshot(),
    });
    if (!encoded.ok) throw new Error(encoded.details.join());
    expect(toObject(encoded.bytes).payload.world).not.toHaveProperty('target');
    const store = openGuestStore();
    for (const target of [
      null,
      {},
      { zone: 'unknown' },
      { zone: 'camp' },
      { zone: 'oak' },
      { zone: 'camp', place: 'pile' },
      { zone: 'sand', place: 'highRock' },
      { ...rock, route: [] },
    ]) {
      const bad = await resign(encoded.bytes, ({ world }) => Object.assign(world, { target }));
      expect(await store.importFile('1', 0, bad, noOverwrite)).toMatchObject({
        ok: false,
        problem: 'invalidState',
      });
    }
    expect(await store.inspect('1')).toMatchObject({ status: 'empty' });
    expect(await store.importFile('1', 0, encoded.bytes, noOverwrite)).toMatchObject({ ok: true });
  });
});

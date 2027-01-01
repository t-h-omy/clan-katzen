import { describe, expect, it, vi } from 'vitest';
import { world } from '../../src/app/rules.ts';
import { content } from '../../src/game/content/index.ts';
import type { SceneCat, SceneFrame } from '../../src/game/core/stage.ts';
import type { GameState, Vec2 } from '../../src/game/core/state.ts';
import { spotAt } from '../fixtures/den.ts';
import { caught, stock } from '../fixtures/game.ts';
import { lessonStep, mouseAt, pointOf } from '../fixtures/hunt.ts';
import { begin, pressAt } from '../fixtures/play.ts';

const start = pointOf('lessonStart');
/** Before the first catch, with a mouse so far in the west, where the cat looks. */
function hunt(distance?: number, change: (state: GameState) => void = () => undefined): GameState {
  const state = lessonStep('T02', 'hunt');
  state.player.facing = { x: -1, y: 0 };
  const mouse = { x: start.x - (distance ?? 0), y: start.y };
  if (distance !== undefined) state.world.zones.sand.prey = [mouseAt(mouse, { untilStep: 500 })];
  // Without one, nobody disturbs the jumps into the air.
  else state.tutorial.preyAtStep = 1000;
  change(state);
  return state;
}
const own = ({ look }: { look: () => SceneFrame }): SceneCat | undefined => look().cats[0];
const refused = (reason: string) => ({ kind: 'refused', reason });
/** One jump, up to the moment in which the paws answer again. */
const JUMP = 14;

describe('following the nose', () => {
  it('shows what it smells for eight seconds and then needs a rest', async () => {
    const game = await begin(hunt(4));
    const { play, run, press, look } = game;
    expect(play.view()).toMatchObject({ scent: 'off', smells: [] });
    press('scent');
    run(2);
    expect(play.view()).toMatchObject({ scent: 'on', smells: ['prey'] });
    expect(look().smells).toHaveLength(1);
    run(160);
    expect(play.view()).toMatchObject({ scent: 'rest', smells: [] });
    press('scent');
    run();
    expect(play.view()).toMatchObject({ scent: 'rest', note: refused('noseTired') });
    run(30);
    expect(play.view().scent).toBe('off');
    press('scent');
    run(2);
    expect(play.view().scent).toBe('on');
    // Pressed again, it ends early.
    press('scent');
    run(2);
    expect(play.view().scent).toBe('rest');
    play.dispose();
  });

  it('changes what the screen shows only with the kinds of smells', async () => {
    const { play, run, press } = await begin(hunt(6));
    press('scent');
    run(2);
    const views = new Set<unknown>();
    for (let step = 0; step < 40; step += 1) {
      run();
      views.add(play.view());
    }
    // The clock moves on once.
    expect(views.size).toBeLessThanOrEqual(3);
    play.dispose();
  });
});

describe('a jump', () => {
  it('catches the mouse in reach and says what it brings', async () => {
    const game = await begin(hunt(2));
    const { play, run, press, store } = game;
    expect(play.view()).toMatchObject({ quarry: 'mouse', jumpLock: undefined });
    press('act');
    run(2);
    expect(own(game)?.leap?.phase).toBe('coil');
    // Nothing is locked now, it is just busy.
    expect(play.view()).toMatchObject({ isBusy: true, jumpLock: undefined });
    expect(play.view().quarry).toBeUndefined();
    run(3);
    expect(own(game)?.leap?.phase).toBe('air');
    run(JUMP);
    expect(play.view()).toMatchObject({
      note: { kind: 'caught', prey: 'mouse', portions: 1, isLying: false },
      progress: { quest: 'T02', objective: 'catch' },
      prey: [{ kind: 'mouse' }],
    });

    // The first catch is worth a save of its own. Loaded, it counts only once.
    await vi.waitFor(() => {
      expect(play.view().save).toBe('saved');
    });
    run(2);
    expect(own(game)?.leap).toBeUndefined();
    play.dispose();
    const saved = await store.inspect('1');
    if (saved.status !== 'ready') throw new Error(saved.status);
    const { player } = saved.envelope.payload;
    expect(player.skills.hunt.xp).toBe(8);
    const again = await begin(saved.envelope.payload);
    again.run(40);
    await again.play.save();
    const later = await again.store.inspect('1');
    if (later.status !== 'ready') throw new Error(later.status);
    expect(later.envelope.payload.player.skills.hunt.xp).toBe(8);
    expect(later.envelope.payload.player.prey).toHaveLength(1);
    again.play.dispose();
  });

  it('goes where the player steers, not where the cat has looked', async () => {
    const { play, run, press, hold } = await begin(
      hunt(2, ({ player }) => {
        player.facing = { x: 0, y: 1 };
      }),
    );
    expect(play.view().quarry).toBeUndefined();
    hold(['left']);
    press('act');
    hold([]);
    run(JUMP);
    expect(play.view().note).toMatchObject({ kind: 'caught' });
    play.dispose();
  });

  it('leaves the catch on the ground if there is no room for it', async () => {
    const full = hunt(2, (state) => {
      state.player.prey = [1, 2, 3, 4].map(() => caught(state, 'mouse'));
    });
    const { play, run, press } = await begin(full);
    press('act');
    run(JUMP);
    expect(play.view().note).toMatchObject({ kind: 'caught', isLying: true });
    expect(play.view()).toMatchObject({ thing: 'mouse' });
    expect(play.view().prey).toHaveLength(4);
    play.dispose();
  });

  it('says what is missing for it and does not begin', async () => {
    for (const [reason, change] of [
      ['tired', { stamina: 5, energy: 100 }],
      ['exhausted', { stamina: 50, energy: 0 }],
    ] as const) {
      const state = hunt(2, ({ player }) => Object.assign(player, change));
      const game = await begin(state);
      const { play, run, press } = game;
      expect(play.view(), reason).toMatchObject({ quarry: 'mouse', jumpLock: reason });
      press('act');
      run(3);
      expect(play.view().note).toEqual(refused(reason));
      expect(own(game)?.leap).toBeUndefined();
      play.dispose();
    }
  });

  it('is not made after prey on the land of another clan', async () => {
    const state = hunt();
    const at = (x: number): Vec2 => ({ x, y: 28.5 });
    state.player.pos = { zone: 'wind', ...at(6.6) };
    state.world.zones.wind.visited = true;
    const pos = { zone: 'wind' as const, ...at(5.2) };
    state.world.zones.wind.prey = [mouseAt(pos, { pos, untilStep: 500 })];
    const game = await begin(state);
    const { play, run, press } = game;
    expect(play.view().quarry).toBeUndefined();
    press('act');
    run(3);
    expect(play.view().note).toEqual(refused('foreign'));
    expect(own(game)?.leap).toBeUndefined();
    play.dispose();
  });

  it('is not begun twice, and not behind a panel', async () => {
    const { play, run, press } = await begin(hunt());
    press('act');
    run(4);
    press('act');
    run();
    // Nobody has to be told that it is already in the air.
    expect(play.view().note).toBeUndefined();
    run(JUMP - 5);
    expect(play.view().note).toEqual({ kind: 'missed' });
    const { stamina } = play.vitals();
    expect(stamina).toBe(90);
    press('bag');
    press('act');
    press('bag');
    run(JUMP);
    expect(play.vitals().stamina).toBeGreaterThanOrEqual(stamina);
    play.dispose();
  });
});

describe('a press on prey in the world', () => {
  const at = (distance: number, beside = 0) => ({ x: start.x - distance, y: start.y + beside });

  it('jumps at it, wherever the cat looks', async () => {
    const turned = ({ player }: GameState) => void (player.facing = { x: 0, y: 1 });
    const { play, run } = await begin(hunt(2, turned));
    expect(play.view().quarry).toBeUndefined();
    // Nobody hits such a small animal exactly.
    pressAt(play, at(2.3, 0.4));
    run(JUMP);
    expect(play.view().note).toMatchObject({ kind: 'caught', prey: 'mouse' });
    play.dispose();
  });

  it('means nothing beside it', async () => {
    const { play } = await begin(hunt(2));
    expect(play.aimAt(at(2, 0.9))).toBe('animal/1');
    expect(play.aimAt(at(2, 1.1))).toBeUndefined();
    play.dispose();
  });

  it('says what stands against it and wastes no strength', async () => {
    for (const [reason, distance, change] of [
      ['tooFar', 3.5, {}],
      ['tired', 2, { stamina: 5, energy: 100 }],
      ['exhausted', 2, { stamina: 50, energy: 0 }],
    ] as const) {
      const game = await begin(hunt(distance, ({ player }) => Object.assign(player, change)));
      const { play, run } = game;
      const { stamina } = play.vitals();
      pressAt(play, at(distance));
      expect(play.view().note, reason).toEqual(refused(reason));
      run(3);
      expect(own(game)?.leap, reason).toBeUndefined();
      expect(play.vitals().stamina, reason).toBeGreaterThanOrEqual(stamina);
      play.dispose();
    }
  });
});

describe('help after three misses', () => {
  it('comes once, after the landing, and never catches anything itself', async () => {
    const { play, run, press } = await begin(hunt());
    for (const miss of [1, 2, 3]) {
      expect(play.view().panel, String(miss)).toBeUndefined();
      press('act');
      run(8);
      // Known already, but the cat is still on its way.
      expect(play.view().panel).toBeUndefined();
      run(JUMP);
    }
    expect(play.view()).toMatchObject({ panel: 'coach', settings: { huntAssist: false } });
    // The next one comes at the far end of its round.
    expect(play.hint()).toMatchObject({ npc: 'birch', isGone: true, bearing: 6 });
    expect(play.view().prey).toEqual([]);

    expect(play.setAids({ huntAssist: true })).toBe(true);
    expect(play.view().settings).toMatchObject({ huntAssist: true, aimAssist: false });
    play.close('coach');
    expect(play.view().panel).toBeUndefined();
    expect(play.setAids({ huntAssist: false })).toBe(false);
    expect(play.view().settings.huntAssist).toBe(true);
    run(40);
    press('act');
    run(2 * JUMP);
    expect(play.view().panel).toBeUndefined();
    play.dispose();
  });

  it('comes again with every third miss, and says so', async () => {
    const { play, run, press } = await begin(hunt());
    for (const isAgain of [false, true]) {
      for (const miss of [1, 2, 3]) {
        expect(play.view().panel, String(miss)).toBeUndefined();
        press('act');
        run(2 * JUMP);
      }
      expect(play.view().panel).toBe('coach');
      expect(play.hint()).toMatchObject({ isAgain });
      play.close('coach');
    }
    play.dispose();
  });

  it('lets a cat that sneaks stay down, but stops it', async () => {
    const { play, run, press, hold, look } = await begin(
      hunt(undefined, ({ tutorial }) => {
        tutorial.misses = 2;
      }),
    );
    press('sneak');
    hold(['left']);
    run(3);
    expect(play.view().sneak).toBe(true);
    press('act');
    run(2 * JUMP);
    expect(play.view().panel).toBe('coach');
    play.close('coach');
    run(2);
    expect(play.view().sneak).toBe(true);
    // The key that is still down means nothing any more, neither for Tab nor for a jump.
    expect(play.isSteered()).toBe(false);
    const { pos } = own({ look }) ?? {};
    run(10);
    expect(own({ look })?.pos).toEqual(pos);
    // Any other panel has been asked for, and begins anew.
    press('bag');
    press('bag');
    run(2);
    expect(play.view().sneak).toBe(false);
    play.dispose();
  });

  it('waits until nothing else is open, and tells where the mouse sits', async () => {
    const { play, run, press } = await begin(
      hunt(4, ({ tutorial }) => {
        tutorial.misses = 2;
      }),
    );
    press('act');
    run(8);
    press('bag');
    run(JUMP);
    expect(play.view().panel).toBe('bag');
    press('bag');
    run(JUMP);
    expect(play.view().panel).toBe('coach');
    const hint = play.hint();
    // It has jumped 2.5 tiles toward the mouse, which was four tiles away.
    expect(hint).toMatchObject({ isGone: false, bearing: 6, distance: 2 });
    play.dispose();
  });

  it('has already been there in a game that was saved later', async () => {
    for (const [misses, more] of [
      [3, 3],
      [4, 2],
      [8, 1],
    ] as const) {
      const { play, run, press } = await begin(
        hunt(undefined, ({ tutorial }) => {
          tutorial.misses = misses;
        }),
      );
      run(5);
      expect(play.view().panel, String(misses)).toBeUndefined();
      // The arrow still shows where to go.
      expect(play.view().lead).toMatchObject({ zone: 'sand', prey: 'mouse' });
      for (let miss = 1; miss <= more; miss += 1) {
        expect(play.view().panel, String(misses)).toBeUndefined();
        press('act');
        run(2 * JUMP);
      }
      expect(play.view().panel, String(misses)).toBe('coach');
      expect(play.hint()?.isAgain).toBe(true);
      play.dispose();
    }
  });

  it('can be changed from the pause as well', async () => {
    const { play } = await begin(hunt(4));
    play.open('pause');
    expect(play.setAids({ aimAssist: true })).toBe(false);
    play.open('aids');
    const before = play.view().settings;
    expect(play.setAids({ aimAssist: true })).toBe(true);
    expect(play.view().settings).toEqual({ ...before, aimAssist: true });
    play.close('aids');
    expect(play.view().panel).toBe('pause');
    play.dispose();
  });
});

describe('drinking', () => {
  async function atWater(
    change: (state: GameState) => void = () => undefined,
    place: 'water' | 'crossing' = 'water',
  ) {
    const state = lessonStep('T03', 'eat');
    state.player.pos = { ...spotAt(place) };
    state.world.zones[state.player.pos.zone].visited = true;
    // The lesson about food tires the cat a little.
    Object.assign(state.player, { stamina: 40, energy: 0 });
    change(state);
    const game = await begin(state);
    expect(game.play.view().target).toBe(place);
    return game;
  }
  /** Whether the nearest water lies right in front of its nose. */
  const looksAtWater = ({ look }: { look: () => SceneFrame }) => {
    const { zone, cats } = look();
    const [cat] = cats;
    const grid = world.grids[zone.id];
    return [0.5, 1, 1.5, 2, 2.5, 3].some((far) => {
      const x = Math.floor((cat?.pos.x ?? 0) + (cat?.facing.x ?? 0) * far);
      const y = Math.floor((cat?.pos.y ?? 0) + (cat?.facing.y ?? 0) * far);
      return grid.shallow[y * grid.width + x] === 1;
    });
  };

  it('takes two quiet seconds and gives stamina back once a minute', async () => {
    const game = await atWater();
    const { play, run, press } = game;
    press('interact');
    expect(play.view()).toMatchObject({ panel: 'place', place: 'water' });
    expect(play.isWaterFresh()).toBe(true);
    const before = play.vitals().stamina;
    play.drink();
    expect(play.view()).toMatchObject({ panel: undefined, note: { kind: 'drinking' } });
    run(3);
    expect(own(game)).toMatchObject({ rest: 'eat', moving: false });
    expect(looksAtWater(game)).toBe(true);
    run(40);
    expect(play.view().note).toMatchObject({ kind: 'drank', stamina: 10 });
    expect(play.vitals().stamina).toBeGreaterThanOrEqual(before + 10);
    expect(own(game)?.rest).toBeUndefined();

    press('interact');
    expect(play.isWaterFresh()).toBe(false);
    play.drink();
    run(43);
    expect(play.view().note).toMatchObject({ kind: 'drank', stamina: 0 });
    play.dispose();
  });

  it('is possible at the brook as well, GDD §7', async () => {
    const game = await atWater(undefined, 'crossing');
    const { play, run, press } = game;
    press('interact');
    expect(play.view()).toMatchObject({ panel: 'place', place: 'crossing' });
    play.drink();
    run(3);
    expect(looksAtWater(game)).toBe(true);
    run(40);
    expect(play.view().note).toMatchObject({ kind: 'drank', stamina: 10 });
    play.dispose();
  });

  it('answers a second wish and a jump in the middle of it', async () => {
    const { play, run, press } = await atWater(({ player }) => {
      player.energy = 100;
    });
    press('interact');
    play.drink();
    run(5);
    const first = play.view().note;
    expect(first).toEqual({ kind: 'drinking' });
    press('act');
    run();
    expect(play.view().note).toEqual({ kind: 'drinking' });
    // A new object each time, so the same words show again.
    expect(play.view().note).not.toBe(first);
    play.open('place');
    play.drink();
    expect(play.view()).toMatchObject({ panel: undefined, note: { kind: 'drinking' } });
    run(40);
    expect(play.view().note).toMatchObject({ kind: 'drank' });
    play.dispose();
  });

  it('says why it cannot begin', async () => {
    const far = await begin(lessonStep('T03', 'eat', 'pile'));
    far.play.open('place');
    far.play.drink();
    expect(far.play.view().note).toEqual(refused('tooFar'));
    far.play.dispose();

    const { play, run, press } = await atWater(({ player }) => {
      player.energy = 100;
    });
    press('act');
    run(3);
    play.open('place');
    play.drink();
    expect(play.view().note).toEqual(refused('busy'));
    play.dispose();
  });

  it.each([
    ['later', 10],
    ['in the same moment', 0],
  ])('does not count for a cat that walks on %s', async (_, steps) => {
    const { play, run, press, hold } = await atWater();
    press('interact');
    play.drink();
    run(steps);
    hold(['up']);
    // The first picture after a panel only starts the clock.
    run(3);
    hold([]);
    expect(play.view().note).toEqual(refused('notDrunk'));
    run(45);
    expect(play.view().note).toEqual(refused('notDrunk'));
    play.dispose();
  });

  it('begins only from the open place', async () => {
    const game = await atWater();
    const { play, run } = game;
    play.drink();
    run(3);
    expect(own(game)?.rest).toBeUndefined();
    play.dispose();
  });
});

describe('what the task is about', () => {
  const pile = (): Vec2 => {
    const place = content.pois.find(({ id }) => id === 'pile');
    if (!place) throw new Error('no pile');
    return place;
  };
  /** At the pile, with these cats so far beside the own one. */
  function amid(step: string, beside: Record<string, number>): GameState {
    const state = lessonStep('T03', step, 'pile');
    const { pos } = state.player;
    for (const [id, far] of Object.entries(beside)) {
      const cat = state.npcs[id];
      if (!cat) throw new Error(id);
      cat.pos = { ...pos, x: pos.x + far };
    }
    return state;
  }

  it('is offered before a cat that stands closer, as long as the task leads there', async () => {
    const state = amid('give', { birch: 0.5 });
    state.player.prey = [caught(state, 'mouse')];
    const { play, press, run } = await begin(state);
    expect(play.view()).toMatchObject({ target: 'pile', targets: 2 });
    press('cycle');
    expect(play.view().target).toBe('birch');
    press('cycle');
    press('interact');
    expect(play.view()).toMatchObject({ panel: 'place', place: 'pile' });
    const items = state.player.prey.map(({ id }) => id);
    expect(play.handle({ type: 'DepositPrey', items })).toBe(true);
    play.close('place');
    // The first picture after a panel only starts the clock.
    run(2);
    // The task goes on elsewhere, but what was just used stays the one while it is in reach.
    expect(play.view()).toMatchObject({ target: 'pile', targets: 2 });
    play.dispose();
  });

  it('gives way to the cats again once the task goes on elsewhere', async () => {
    const { play } = await begin(amid('sleep', { birch: 0.5 }));
    expect(play.view()).toMatchObject({ target: 'birch', targets: 2 });
    play.dispose();
  });

  it.each([
    ['one to feed', 'feed', 'kit1', 'kit1'],
    ['one to talk to', 'talk', 'birch', 'birch'],
    ['but not one that only shows the way', 'back', 'birch', 'reed'],
  ])('can be a cat as well, %s', async (_, step, cat, first) => {
    const { play } = await begin(amid(step, { reed: 0.5, [cat]: -1 }));
    expect(play.view()).toMatchObject({ target: first, targets: 3 });
    play.dispose();
  });

  it('leaves the next place to those who wait with a question as well', async () => {
    const { play, press } = await begin(amid('feed', { reed: 0.5, kit1: -0.9, elder1: -1.1 }));
    const order: unknown[] = [];
    for (let left = 4; left > 0; left -= 1) {
      order.push(play.view().target);
      press('cycle');
    }
    expect(order).toEqual(['kit1', 'elder1', 'reed', 'pile']);
    play.dispose();
  });

  it('can be a piece that lies beside the pile, until it is picked up', async () => {
    const state = amid('give', { birch: 0.5 });
    const mouse = caught(state, 'mouse');
    state.player.prey = [mouse];
    const { play, press, run } = await begin(state);
    play.open('bag');
    expect(play.handle({ type: 'Drop', item: mouse.id })).toBe(true);
    play.close('bag');
    expect(play.view()).toMatchObject({ target: mouse.id, thing: 'mouse', targets: 3 });
    press('interact');
    run(2);
    expect(play.view()).toMatchObject({ target: 'pile', prey: [{ id: mouse.id }] });
    play.dispose();
  });

  it('comes before a cat that was picked on the way there', async () => {
    const state = amid('give', {});
    state.player.prey = [caught(state, 'mouse')];
    const { birch } = state.npcs;
    const { x, y } = pile();
    // One step too far away from it, beside the mentor.
    state.player.pos = { zone: 'camp', x, y: y + 1.35 };
    if (birch) birch.pos = { ...state.player.pos, x: x + 0.4 };
    const { play, press, hold, run } = await begin(state);
    expect(play.view()).toMatchObject({ target: 'birch', targets: 1 });
    press('interact');
    press('interact');
    expect(play.view()).toMatchObject({ panel: undefined, target: 'birch' });
    hold(['up']);
    while (play.view().place !== 'pile') run();
    expect(play.view()).toMatchObject({ target: 'pile', targets: 2 });
    // A choice beside it counts.
    hold([]);
    press('cycle');
    run();
    expect(play.view()).toMatchObject({ target: 'birch', targets: 2 });
    play.dispose();
  });

  it('ends a choice that is out of reach', async () => {
    const state = amid('sleep', {});
    const { x, y } = pile();
    state.player.pos = { zone: 'camp', x, y: y + 1.1 };
    const mouse = caught(state, 'mouse');
    const pos = { zone: 'camp', x: x + 0.5, y: y + 1.1 } as const;
    state.world.zones.camp.ground.push({ item: mouse, pos });
    const { play, press, hold, run } = await begin(state);
    expect(play.view()).toMatchObject({ target: 'pile', targets: 2 });
    press('cycle');
    hold(['down']);
    run(2);
    // The pile is too far away now, the mouse is not.
    expect(play.view()).toMatchObject({ target: mouse.id, place: undefined });
    while (play.view().target !== undefined) run();
    hold(['up']);
    while (play.view().place !== 'pile') run();
    expect(play.view()).toMatchObject({ target: 'pile', targets: 2 });
    play.dispose();
  });

  it('stays in front while the arrow leads to the own mark', async () => {
    const state = amid('give', { birch: 0.5 });
    state.player.prey = [caught(state, 'mouse')];
    state.world.discoveries = [...state.world.discoveries, 'leaderDen'];
    state.world.target = { zone: 'camp', place: 'leaderDen' };
    const { play } = await begin(state);
    expect(play.view()).toMatchObject({ target: 'pile', lead: { place: 'leaderDen' } });
    play.dispose();
  });
});

describe('an answer that is not possible now', () => {
  it('stays in sight, says why and does nothing', async () => {
    const state = lessonStep('T03', 'feed', 'pile');
    const kit = state.npcs['kit1'];
    if (!kit) throw new Error('no kit');
    state.player.pos = { ...kit.pos, x: kit.pos.x + 1 };
    stock(state, 0);
    const { play, press } = await begin(state);
    expect(play.view().target).toBe('kit1');
    press('interact');
    const { talk } = play.view();
    expect(talk).toMatchObject({
      options: [
        { id: 'offer', lock: 'dialog.pileEmpty' },
        { id: 'later', lock: undefined },
      ],
    });
    play.answer('offer');
    expect(play.view().talk).toBe(talk);
    play.answer('later');
    expect(play.view().panel).toBeUndefined();
    play.dispose();
  });
});

describe('what the screen learns about the zones', () => {
  it('is where the player has been, and never what lives there', async () => {
    const state = lessonStep('T02', 'way', 'gate');
    state.player.pos = { zone: 'camp', x: 3.5, y: 24 };
    const { play, run, hold } = await begin(state);
    expect(play.view().zones.sand.visited).toBe(false);
    hold(['left']);
    for (let left = 80; left > 0 && play.view().zone === 'camp'; left -= 1) run();
    hold([]);
    expect(play.view()).toMatchObject({ zone: 'sand', zones: { sand: { visited: true } } });
    const { zones } = play.view();
    run(80);
    expect(play.view().zones).toBe(zones);
    play.dispose();
  });
});

describe('the end of the first day', () => {
  it('leads from the evening back to the den, and from the night into the new day', async () => {
    const state = lessonStep('T03', 'sleep');
    state.player.pos = { ...spotAt('apprenticeDen') };
    const { play, press } = await begin(state);
    press('interact');
    expect(play.view()).toMatchObject({ panel: 'place', place: 'apprenticeDen' });
    expect(play.restOptions().night.ok).toBe(false);
    expect(play.rest('evening')).toBe(true);
    expect(play.view()).toMatchObject({ panel: 'rest', wake: { lesson: undefined } });
    play.close('rest');
    expect(play.view()).toMatchObject({ panel: 'place', report: undefined });
    expect(play.restOptions().evening.ok).toBe(false);
    expect(play.rest('night')).toBe(true);
    // The night was the last thing to do for it.
    expect(play.view()).toMatchObject({ panel: 'rest', wake: { newDay: true, lesson: 'T03' } });
    expect(play.view().followed).toBeUndefined();
    play.close('rest');
    expect(play.view()).toMatchObject({ panel: undefined, report: { day: 1 } });
    play.dispose();
  });
});

describe('what is laid onto the pile', () => {
  it('glides there once the panel is closed', async () => {
    const state = lessonStep('T03', 'give');
    state.player.pos = { ...spotAt('pile') };
    state.player.prey = [caught(state, 'mouse')];
    const { play, press } = await begin(state);
    const glides = (nowMs: number) => play.frame(nowMs).effects.filter(({ glide }) => glide);
    press('interact');
    const { prey } = play.view();
    expect(play.handle({ type: 'DepositPrey', items: prey.map(({ id }) => id) })).toBe(true);
    expect(glides(1000)).toEqual([]);
    play.close('place');
    expect(glides(1050)).toMatchObject([{ kind: 'delivered', glide: { kind: 'mouse' } }]);
    play.dispose();
  });
});

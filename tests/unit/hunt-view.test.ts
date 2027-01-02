import { describe, expect, it } from 'vitest';
import type { HuntView } from '../../src/app/hunt-view.ts';
import { createHuntView } from '../../src/app/hunt-view.ts';
import { hunting, scent } from '../../src/app/rules.ts';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { STEP_MS } from '../../src/game/core/clock.ts';
import { COMPASS } from '../../src/game/core/compass.ts';
import type { GameState, PreyMode, Vec2 } from '../../src/game/core/state.ts';
import { EFFECT_MS } from '../../src/game/presentation/world/signs.ts';
import { factOf } from '../fixtures/facts.ts';
import { caught, sliceGame } from '../fixtures/game.ts';
import { lessonStep, mouseAt, pointOf, pounce } from '../fixtures/hunt.ts';
import { findBall, lessonAt } from '../fixtures/lesson.ts';
import { until, walkingGame } from '../fixtures/walk.ts';

const start = pointOf('lessonStart');
const world = { hunting, scent, content, balance, ballOf: findBall };
const viewOf = (held: Vec2 = { x: 0, y: 0 }, points = 8): HuntView =>
  createHuntView({ ...world, held: () => held, points: () => points });
/** The last step of the lesson, with a mouse so far in the west, where the cat looks. */
function hunt(distance: number, changes: Parameters<typeof mouseAt>[1] = {}): GameState {
  const state = lessonStep('T02', 'hunt');
  state.player.facing = { x: -1, y: 0 };
  state.world.zones.sand.prey = [mouseAt({ x: start.x - distance, y: start.y }, changes)];
  return state;
}
const moment = (state: GameState, { was = state, share = 1, isStill = false, nowMs = 0 } = {}) => ({
  state,
  was,
  share,
  isStill,
  nowMs,
  partner: undefined,
});

describe('prey in sight', () => {
  it('stands between its last two places', () => {
    const shown = viewOf().show(moment(hunt(3), { was: hunt(3.2), share: 0.5 })).prey[0];
    expect(shown?.pos.x).toBeCloseTo(start.x - 3.1);
    expect(shown?.gait).toBe('walk');
    expect(viewOf().show(moment(hunt(3))).prey[0]?.gait).toBe('still');
    // Nothing moves behind a panel.
    const behind = moment(hunt(3), { was: hunt(3.2), isStill: true });
    expect(viewOf().show(behind).prey[0]?.gait).toBe('still');
  });

  it('runs when it flees, and does not slide to a place far away', () => {
    const fleeing = { mode: 'flee' as const };
    const run = moment(hunt(3, fleeing), { was: hunt(2.8, fleeing), share: 0.5 });
    expect(viewOf().show(run).prey[0]?.gait).toBe('flee');
    const other = moment(hunt(3), { was: hunt(9), share: 0.5 });
    expect(viewOf().show(other).prey[0]).toMatchObject({ pos: { x: start.x - 3 }, gait: 'still' });
  });

  it('says in two stages what it has noticed', () => {
    const noticeOf = (mode: PreyMode) => viewOf().show(moment(hunt(4, { mode }))).prey[0]?.notice;
    expect((['forage', 'wander', 'alert', 'startled', 'flee'] as const).map(noticeOf)).toEqual([
      0, 0, 1, 2, 2,
    ]);
  });
});

describe('the arc of a jump', () => {
  it('appears only when a jump would catch something', () => {
    const near = hunt(2);
    const [view, shown] = [viewOf(), viewOf().show(moment(near))];
    expect(shown.aim).toMatchObject({ target: { x: start.x - 2, y: start.y }, length: 2.5 });
    expect(view.quarry(near)).toBe('mouse');
    expect(viewOf().show(moment(hunt(4))).aim).toBeUndefined();
    expect(view.quarry(hunt(4))).toBeUndefined();
  });

  it('follows the direction that is held', () => {
    expect(viewOf({ x: 1, y: 0 }).show(moment(hunt(2))).aim).toBeUndefined();
    const behind = hunt(2);
    behind.player.facing = { x: 1, y: 0 };
    expect(viewOf().quarry(behind)).toBeUndefined();
    expect(viewOf({ x: -1, y: 0 }).quarry(behind)).toBe('mouse');
  });

  it('is gone while the cat cannot jump, although the prey still counts as in reach', () => {
    const tired = hunt(2);
    tired.player.stamina = 9;
    expect(viewOf().show(moment(tired)).aim).toBeUndefined();
    expect(viewOf().quarry(tired)).toBe('mouse');
    expect(viewOf().show(moment(hunt(2), { isStill: true })).aim).toBeUndefined();
    const jumping = hunt(2);
    jumping.player.action = {
      kind: 'pounce',
      id: 'attack/1',
      startStep: 0,
      from: { x: start.x, y: start.y },
      direction: { x: -1, y: 0 },
      length: 2.5,
    };
    expect(viewOf().show(moment(jumping)).aim).toBeUndefined();
    expect(viewOf().quarry(jumping)).toBeUndefined();
  });
});

describe('what the nose tells', () => {
  /** The mouse has come from the west in a straight line. */
  const smelling = (distance: number) => {
    const steps = Array.from({ length: 20 }, (_, at) => at);
    const trail = steps.map((at) => ({
      x: start.x - distance - 5 + at * 0.25,
      y: start.y,
      step: at * 10,
    }));
    const state = hunt(distance, { trail });
    state.world.activeStep = 200;
    state.player.scent = { isOn: true, step: 300 };
    return state;
  };

  it('is nothing until the cat follows it', () => {
    expect(viewOf().show(moment(hunt(3))).smells).toBeUndefined();
    expect(viewOf().smelled(hunt(3))).toEqual([]);
  });

  it('keeps the place of distant prey to itself', () => {
    const [far, near] = [7, 3].map((distance) => {
      return viewOf().show(moment(smelling(distance))).smells?.[0];
    });
    expect(far).toMatchObject({ kind: 'prey', pos: undefined, direction: { x: -1, y: 0 } });
    expect(near?.pos).toEqual({ x: start.x - 3, y: start.y });
    // The freshest points would give away where it is, or cover it.
    for (const smell of [far, near]) expect(smell?.trail.length).toBeGreaterThan(3);
    expect(Math.max(...(near?.trail ?? []).map(({ x }) => x))).toBeLessThan(start.x - 3.6);
    expect(Math.max(...(far?.trail ?? []).map(({ x }) => x))).toBeLessThan(start.x - 7.6);
  });

  it('draws no more points than wanted, always with the freshest one', () => {
    const trailOf = (points: number) =>
      viewOf(undefined, points).show(moment(smelling(3))).smells?.[0]?.trail ?? [];
    const all = trailOf(8);
    for (const points of [4, 6, 8]) {
      expect(trailOf(points).length).toBeLessThanOrEqual(points);
      expect(trailOf(points).at(-1)).toEqual(all.at(-1));
      expect(trailOf(points).length).toBeGreaterThan(points / 2);
    }
    const ages = all.map(({ age }) => age);
    expect([...ages].sort((a, b) => b - a)).toEqual(ages);
    expect(Math.max(...ages)).toBeLessThanOrEqual(1);
    // From nine seconds ago to half a second ago, out of twelve.
    expect(ages[0]).toBeGreaterThan(0.7);
    expect(ages.at(-1)).toBeLessThan(0.3);
  });

  it('names each kind once, with the same list as long as nothing changes', () => {
    const view = viewOf();
    const first = view.smelled(smelling(3));
    expect(first).toEqual(['prey']);
    expect(view.smelled(smelling(4))).toBe(first);
    // Between herbs there is more than one kind in the air.
    const state = smelling(3);
    const [mouse] = scent.smells(state);
    if (!mouse) throw new Error('no smell');
    const herb = { ...mouse, id: 'marigold1', kind: 'herb' as const };
    const among = (...smells: (typeof herb | typeof mouse)[]) =>
      createHuntView({
        ...world,
        scent: { ...scent, smells: () => smells },
        held: () => ({ x: 0, y: 0 }),
        points: () => 8,
      });
    const both = among(herb, mouse, mouse);
    expect(both.smelled(state)).toEqual(['prey', 'herb']);
    expect(both.smelled(state)).toBe(both.smelled(state));
    expect(among(herb).smelled(state)).toEqual(['herb']);
  });
});

describe('a jump', () => {
  it('coils, flies and lands, and comes down at once with a catch', () => {
    const phasesOf = (distance: number) => {
      const game = walkingGame(hunt(distance, { untilStep: 500 }));
      const view = viewOf();
      const seen: string[] = [];
      let air = 0;
      let was = game.now();
      game.press({ type: 'AttackOrPounce', direction: { x: -1, y: 0 } });
      for (let step = 0; step < 14; step += 1) {
        game.step();
        const leap = view.leapOf({ state: game.now(), was, share: 0.5 });
        if (leap) {
          expect(leap.share).toBeGreaterThanOrEqual(0);
          expect(leap.share).toBeLessThanOrEqual(1);
        }
        if ((leap?.phase ?? 'none') !== seen.at(-1)) seen.push(leap?.phase ?? 'none');
        if (leap?.phase === 'air') air += 1;
        was = game.now();
      }
      return { seen, air, caught: game.of('preyCaught').length };
    };
    const seen = ['coil', 'air', 'land', 'none'];
    expect(phasesOf(6)).toEqual({ seen, air: 4, caught: 0 });
    expect(phasesOf(2)).toEqual({ seen, air: 3, caught: 1 });
    expect(phasesOf(1)).toEqual({ seen, air: 2, caught: 1 });
  });
});

describe('the ball of moss', () => {
  const placeOf = (id: string) => {
    const { x, y } = pointOf(id);
    return { x, y };
  };
  /** Runs or jumps at it, until it has rolled on once more. */
  const play = (state: GameState, send: (game: ReturnType<typeof walkingGame>) => void) => {
    const game = walkingGame(state);
    const view = viewOf();
    let was = game.now();
    send(game);
    const hasRolled = () => game.of('ballRolled').length > 0;
    until(hasRolled, () => {
      was = game.now();
      game.step();
    });
    view.hear(game.facts, game.now(), was);
    return (nowMs: number) => view.show(moment(game.now(), { nowMs }));
  };

  it('rolls from its place to the next one, fast at first and then slower', () => {
    const fresh = viewOf().show(moment(sliceGame()));
    expect(fresh.ball).toEqual({ pos: placeOf('ball1'), rolled: 0 });
    const at = play(sliceGame(), (game) => game.steer({ x: 1, y: 0 }));
    const [from, to] = [placeOf('ball1'), placeOf('ball2')];
    expect(at(1000).ball?.pos).toEqual(from);
    const way = Math.hypot(to.x - from.x, to.y - from.y);
    const shares = [0, 325, 650, 5000].map((ms) => {
      const { ball } = at(1000 + STEP_MS + ms);
      const share = Math.abs(ball?.rolled ?? 0) / way;
      expect(ball?.pos.x).toBeCloseTo(from.x + (to.x - from.x) * share, 6);
      expect(ball?.pos.y).toBeCloseTo(from.y + (to.y - from.y) * share, 6);
      return share;
    });
    expect(shares.map((share) => Math.round(share * 100))).toEqual([0, 75, 100, 100]);
    // It turns to the side to which it rolls.
    expect(Math.sign(at(9000).ball?.rolled ?? 0)).toBe(Math.sign(to.x - from.x));
  });

  it('loses some moss when it is pushed, and is a catch after a jump', () => {
    const effectsOf = (at: ReturnType<typeof play>) =>
      at(1000).effects.map(({ kind, pos: { x, y } }) => [kind, { x, y }]);
    const pushed = play(sliceGame(), (game) => game.steer({ x: 1, y: 0 }));
    expect(effectsOf(pushed)).toEqual([['pushed', placeOf('ball1')]]);
    const ready = lessonAt('pounce');
    const { x, y } = placeOf('ball4');
    ready.player.pos = { ...ready.player.pos, x: x - 1.5, y };
    const caughtIt = play(ready, (game) =>
      game.press({ type: 'AttackOrPounce', direction: { x: 0, y: 0 } }),
    );
    expect(effectsOf(caughtIt)).toEqual([['caught', placeOf('ball4')]]);
  });

  it('is aimed at once a jump would reach it', () => {
    const state = lessonAt('pounce');
    const { x, y } = placeOf('ball4');
    const standAt = (distance: number): GameState => ({
      ...state,
      player: { ...state.player, pos: { zone: 'camp', x: x - distance, y } },
    });
    const view = viewOf();
    expect(view.quarry(standAt(1.5))).toBe('ball');
    expect(view.show(moment(standAt(1.5))).aim).toMatchObject({
      direction: { x: 1, y: 0 },
      target: { x, y },
    });
    expect(view.quarry(standAt(4))).toBeUndefined();
    expect(view.show(moment(standAt(4))).aim).toBeUndefined();
  });

  it('is not there in another zone and after its lesson', () => {
    const state = sliceGame();
    const { ball } = viewOf().show(moment(state));
    expect(ball).toBeDefined();
    const away = { ...state, player: { ...state.player, pos: pointOf('lessonStart') } };
    expect(viewOf().show(moment(away)).ball).toBeUndefined();
    expect(viewOf().show(moment(lessonStep('T02', 'way', 'pile'))).ball).toBeUndefined();
  });
});

describe('what has just happened', () => {
  it('shows where the animal was, or where the cat has landed, and then ends', () => {
    const game = walkingGame(hunt(2, { untilStep: 500 }));
    const view = viewOf();
    let was = game.now();
    game.press({ type: 'AttackOrPounce', direction: { x: -1, y: 0 } });
    const isCaught = () => game.of('preyCaught').length > 0;
    until(isCaught, () => {
      was = game.now();
      game.step();
    });
    view.hear(game.facts, game.now(), was);
    const at = (nowMs: number) => view.show(moment(game.now(), { nowMs })).effects;
    const { x, y } = game.now().player.pos;
    expect(at(1000)).toEqual([
      {
        id: 1,
        kind: 'caught',
        startMs: 1000 + STEP_MS,
        pos: was.world.zones.sand.prey[0]?.pos,
        // It comes to the cat that has it now.
        glide: { kind: 'mouse', to: { x, y } },
      },
    ]);
    expect(at(1500)).toHaveLength(1);
    expect(at(1700)).toEqual([]);

    const far = walkingGame(hunt(6));
    pounce(far, { x: 0, y: 1 });
    view.hear(far.facts, far.now(), far.now());
    const [missed] = view.show(moment(far.now(), { nowMs: 2000 })).effects;
    expect(missed).toMatchObject({ kind: 'missed', pos: { x: far.now().player.pos.x } });
  });

  it('leaves the catch where it lies while the bag is full', () => {
    const before = hunt(2);
    const { id } = before.world.zones.sand.prey[0] ?? { id: '' };
    const taken = { preyId: id, kind: 'mouse', itemId: 'prey9', portions: 1 } as const;
    const facts = [factOf(before, 'preyCaught', taken)];
    const view = viewOf();
    view.hear(facts, before, before);
    const [effect] = view.show(moment(before)).effects;
    expect(effect).toMatchObject({ kind: 'caught' });
    expect(effect).not.toHaveProperty('glide');
  });

  it('shows a friendship only when it has reached its next stage, and only close by', () => {
    const state = lessonStep('T03', 'give', 'pile');
    const [near, far] = Object.values(state.npcs);
    if (!near || !far) throw new Error('no cats');
    near.pos = { ...state.player.pos, x: state.player.pos.x + 1 };
    far.pos = { ...state.player.pos, zone: 'oak' };
    const shownAfter = (npc: string, from: number, to: number, isStill = false) => {
      const view = viewOf();
      view.hear([factOf(state, 'bondChanged', { npc, before: from, after: to })], state, state);
      return view.show(moment(state, { isStill })).effects.map(({ kind, cat }) => [kind, cat]);
    };
    const friend = [['bond', near.id]];
    expect([shownAfter(near.id, 10, 15), shownAfter(near.id, 15, 20)]).toEqual([[], friend]);
    expect([shownAfter(near.id, 40, 39), shownAfter(near.id, 39, 40)]).toEqual([[], friend]);
    expect(shownAfter(far.id, 15, 20)).toEqual([]);
    // They still talk with each other.
    expect(shownAfter(near.id, 15, 20, true)).toEqual([]);

    // The heart rises for as long as it is drawn, and then it is gone.
    const view = viewOf();
    const closer = { npc: near.id, before: 15, after: 20 };
    view.hear([factOf(state, 'bondChanged', closer)], state, state);
    const isShown = [0, STEP_MS + EFFECT_MS.bond, 3000].map(
      (nowMs) => view.show(moment(state, { nowMs })).effects.length > 0,
    );
    expect(isShown).toEqual([true, true, false]);
  });

  it('lets pieces glide to the pile one after another once the panel is closed', () => {
    const before = lessonStep('T03', 'give', 'pile');
    before.player.prey = [caught(before, 'mouse'), caught(before, 'thrush')];
    const after = { ...before, player: { ...before.player, prey: [] } };
    const givenBy = (source: string) =>
      before.player.prey.map(({ id, caughtAtTick }) => {
        const piece = { itemId: id, portions: 1, caughtAtTick, origin: id };
        return factOf(before, 'preyDeposited', { ...piece, source, destination: 'pile' });
      });
    const view = viewOf();
    view.hear(givenBy('player'), after, before);
    expect(view.show(moment(after, { isStill: true, nowMs: 100 })).effects).toEqual([]);
    const { effects } = view.show(moment(after, { nowMs: 900 }));
    expect(effects.map(({ startMs }) => startMs)).toEqual([950, 1040]);
    expect(effects.map(({ glide }) => glide?.kind)).toEqual(['mouse', 'thrush']);
    const { x, y } = pointOf('pile');
    expect(effects[0]?.glide?.to).toMatchObject({ x, y });
    // What the hunters bring does not come from the paws of the player.
    const other = viewOf();
    other.hear(givenBy('hunters'), after, before);
    expect(other.show(moment(after)).effects).toEqual([]);
  });
});

it('the wind blows where somebody hunts, not in the camp', () => {
  const sand = hunt(3);
  sand.windDirection = 3;
  expect(viewOf().show(moment(sand)).wind).toEqual(COMPASS[3]);
  expect(viewOf().show(moment(lessonStep('T03', 'give', 'pile'))).wind).toBeUndefined();
});

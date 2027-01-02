import { describe, expect, it } from 'vitest';
import { hunting } from '../../src/app/rules.ts';
import { balance } from '../../src/game/balance/config.ts';
import { ballStop } from '../../src/game/core/quests.ts';
import type { GameState, Vec2 } from '../../src/game/core/state.ts';
import { content } from '../../src/game/content/index.ts';
import { BALL } from '../../src/game/systems/ball.ts';
import { lessonStep, pointOf, pounce } from '../fixtures/hunt.ts';
import { findBall, lessonAt } from '../fixtures/lesson.ts';
import { walkingGame } from '../fixtures/walk.ts';

const STILL = { x: 0, y: 0 };
const WAYS: readonly Vec2[] = [
  ...[-1, 1].flatMap((way) => [
    { x: way, y: 0 },
    { x: 0, y: way },
  ]),
];
/** The moment in which a jump is asked for, with the cat so far beside the ball. */
function beside(offset: Vec2, change: (state: GameState) => void = () => undefined): GameState {
  const state = lessonAt('pounce');
  const ball = findBall(state)?.pos;
  if (!ball) throw new Error('no ball');
  state.player.pos = { ...ball, x: ball.x + offset.x, y: ball.y + offset.y };
  change(state);
  return state;
}

describe('where the ball of moss lies', () => {
  it('is its next place, for as long as the first lesson goes on', () => {
    const at = (state: GameState) => findBall(state);
    const free = { isQuarry: false, isFree: true };
    expect(at(lessonAt('chase'))).toEqual({ pos: pointOf('ball1'), ...free });
    expect(at(lessonAt('stalk'))).toEqual({ pos: pointOf('ball4'), ...free });
    expect(at(lessonAt('pounce'))).toEqual({ pos: pointOf('ball4'), ...free, isQuarry: true });
    // It has played enough and lies where it came to rest.
    expect(at(lessonAt('naming'))).toEqual({ pos: pointOf('ball6'), ...free });
    for (const stage of ['home', 'report'] as const) {
      const pos = pointOf('ball6');
      expect(at(lessonAt(stage)), stage).toEqual({ pos, isQuarry: false, isFree: false });
    }
    expect(at(lessonAt('over'))).toBeUndefined();
    expect(at(lessonStep('T02', 'hunt'))).toBeUndefined();
  });

  it('is beside no wall, so that a cat reaches it from every side', () => {
    const quest = content.quests.find(({ ball }) => ball);
    // Nobody has to reach the last one.
    for (const id of quest?.ball?.slice(0, -1) ?? []) {
      const state = beside(STILL, ({ player }) => (player.pos = pointOf(id)));
      for (const way of WAYS) {
        // A wall would stop it before the end of a free jump.
        expect(hunting.aim(state, way).length, id).toBeGreaterThanOrEqual(1.5);
      }
    }
  });

  it('rolls no farther than a small screen shows', () => {
    const places = (content.quests.find(({ ball }) => ball)?.ball ?? []).map(pointOf);
    places.slice(1).forEach((place, index) => {
      const before = places[index] ?? place;
      expect(Math.abs(place.x - before.x)).toBeLessThanOrEqual(7);
      expect(Math.abs(place.y - before.y)).toBeLessThanOrEqual(4);
    });
  });

  it('is nowhere for a quest without one', () => {
    const state = lessonStep('T02', 'hunt');
    const [quest, def] = [state.quests['T02'], content.quests.find(({ id }) => id === 'T02')];
    if (!quest || !def) throw new Error('no lesson');
    expect(ballStop(quest, def)).toBeUndefined();
  });
});

describe('a jump at the ball', () => {
  it('finds it from every side, wherever the cat looks', () => {
    for (const { x, y } of WAYS) {
      for (const facing of WAYS) {
        const state = beside({ x: x * -1.6, y: y * -1.6 }, ({ player }) => {
          player.facing = facing;
        });
        const aim = hunting.aim(state, STILL);
        expect(aim.target).toBe(BALL);
        expect(aim.direction.x).toBeCloseTo(x, 5);
        expect(aim.direction.y).toBeCloseTo(y, 5);
      }
    }
  });

  it('goes the other way if the player wants that', () => {
    const state = beside({ x: -1.6, y: 0 });
    expect(hunting.aim(state, { x: 0.9, y: 0.4 })).toMatchObject({ target: BALL });
    const away = hunting.aim(state, { x: -1, y: 0 });
    expect(away).toMatchObject({ direction: { x: -1, y: 0 }, target: undefined });
  });

  it('brings a cat closer that is too far away, and leaves alone who is farther still', () => {
    const near = hunting.aim(beside({ x: -3.5, y: 0 }), STILL);
    expect(near).toMatchObject({ direction: { x: 1, y: 0 }, target: undefined });
    const state = beside({ x: -6, y: 0 }, ({ player }) => (player.facing = { x: 0, y: 1 }));
    expect(hunting.aim(state, STILL)).toMatchObject({ direction: { x: 0, y: 1 } });
  });

  it('costs nothing, also with empty paws, until the display shows what a jump costs', () => {
    const tired = (state: GameState) => {
      state.player.stamina = 0;
      return state;
    };
    const state = tired(beside({ x: -6, y: 0 }));
    expect(hunting.refusal(state)).toBeUndefined();
    const game = walkingGame(state);
    pounce(game, { x: 0, y: 1 });
    expect(game.of('missed')).toHaveLength(1);
    expect(game.now().player.stamina).toBeGreaterThanOrEqual(0);
    for (const stage of ['chase', 'stalk', 'naming'] as const) {
      expect(hunting.refusal(tired(lessonAt(stage))), stage).toBeUndefined();
    }
    expect(hunting.refusal(tired(lessonAt('home')))).toBe('tired');
    // Nobody plays where the prey lives.
    const away = tired(lessonAt('naming'));
    away.player.pos = pointOf('lessonMentor');
    expect(hunting.refusal(away)).toBe('tired');
  });

  it('lands on it, lets it roll on and counts as a catch of no prey', () => {
    const game = walkingGame(beside({ x: -1.6, y: 0 }));
    const { stamina, prey, skills } = game.now().player;
    pounce(game, STILL);
    expect(game.of('ballCaught')).toHaveLength(1);
    expect(game.of('ballRolled').map(({ payload }) => payload)).toEqual([
      { from: 'ball4', to: 'ball5' },
    ]);
    expect(game.of('missed')).toEqual([]);
    expect(game.of('preyCaught')).toEqual([]);
    // The cat stands where it has touched the ball and not behind it.
    const ball = pointOf('ball4');
    expect(ball.x - game.now().player.pos.x).toBeCloseTo(balance.hunt.pounce.width / 2, 1);
    expect(game.now().player).toMatchObject({ stamina, prey, skills });
    expect(game.now().tutorial.misses).toBe(0);
    expect(game.now().quests['T01']?.objectives).toMatchObject({ pounce: 1 });
  });

  it('reaches as far as one at prey, and no farther', () => {
    const far = beside({ x: -2.7, y: 0 });
    expect(hunting.aim(far, STILL).target).toBe(BALL);
    const hit = walkingGame(far);
    pounce(hit, STILL);
    expect(hit.of('ballCaught')).toHaveLength(1);

    const short = walkingGame(beside({ x: -3.5, y: 0 }));
    const from = short.now().player.pos.x;
    pounce(short, STILL);
    expect(short.of('ballCaught')).toEqual([]);
    expect(short.of('missed')).toHaveLength(1);
    expect(short.now().player.pos.x - from).toBeCloseTo(balance.hunt.pounce.range, 1);
  });

  it('is a flight, step by step', () => {
    const { range, leapMs } = balance.hunt.pounce;
    const game = walkingGame(beside({ x: -2.7, y: 0 }));
    game.press({ type: 'AttackOrPounce', direction: STILL });
    let before = game.now().player.pos.x;
    for (let left = 20; left > 0; left -= 1) {
      game.step();
      const { x } = game.now().player.pos;
      expect(x - before).toBeLessThanOrEqual((range * 50) / leapMs + 0.01);
      before = x;
    }
    expect(game.of('ballCaught')).toHaveLength(1);
  });

  it('finds nothing there while the lesson asks for something else', () => {
    const state = lessonAt('naming');
    const ball = findBall(state)?.pos;
    if (!ball) throw new Error('no ball');
    state.player.pos = { ...ball, x: ball.x - 1.6 };
    state.player.facing = { x: 0, y: 1 };
    expect(hunting.aim(state, STILL)).toMatchObject({
      direction: { x: 0, y: 1 },
      target: undefined,
    });
    const game = walkingGame(state);
    pounce(game, { x: 1, y: 0 });
    expect(game.of('ballCaught')).toEqual([]);
  });

  it('beside it is no miss that anybody counts', () => {
    const game = walkingGame(beside({ x: -1.6, y: 0 }));
    pounce(game, { x: -1, y: 0 });
    expect(game.of('ballCaught')).toEqual([]);
    expect(game.now().tutorial.misses).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import type { RunningPlay } from '../../src/app/play.ts';
import type { SceneFrame } from '../../src/game/core/stage.ts';
import { lessonStep, pointOf } from '../fixtures/hunt.ts';
import { findBall, lessonAt } from '../fixtures/lesson.ts';
import { begin, pressAt } from '../fixtures/play.ts';
import { until } from '../fixtures/walk.ts';

type Running = Awaited<ReturnType<typeof begin>>;
const lessonOf = (play: RunningPlay) => {
  const quest = play.view().quests['T01'];
  if (!quest) throw new Error('no lesson');
  return quest;
};
const isAt = (play: RunningPlay, step: number) => () => lessonOf(play).stepIndex >= step;
/** What a learner sees: the buttons so far, and the one that the lesson asks for. */
const shownBy = (play: RunningPlay) => ({
  known: play.view().known,
  wanted: play.view().wanted,
});
/** From the own cat to the ball. */
const tilesTo = ({ cats: [own], ball }: SceneFrame): number => {
  if (!own || !ball) throw new Error('nothing to see');
  return Math.hypot(ball.pos.x - own.pos.x, ball.pos.y - own.pos.y);
};
/** Presses the button for a jump once it would catch something, and follows the arrow until then. */
const leap = ({ play, press, run, followArrow }: Running) => {
  followArrow(() => play.view().wanted === 'act');
  press('act');
  run(14);
};

describe('the first minute', () => {
  it('teaches running, sneaking and jumping, one after the other', async () => {
    const game = await begin();
    const { play, press, run, followArrow } = game;
    expect(shownBy(play)).toEqual({ known: ['move'], wanted: 'move' });
    followArrow(isAt(play, 1));
    expect(lessonOf(play).objectives).toMatchObject({ chase: 3 });

    expect(shownBy(play)).toEqual({ known: ['move', 'sneak'], wanted: 'sneak' });
    press('sneak');
    run();
    // Once the cat lies low, it has to go on from there.
    expect(play.view()).toMatchObject({ sneak: true, wanted: 'move' });
    followArrow(isAt(play, 2));

    expect(play.view().known).toEqual(['move', 'sneak', 'act']);
    until(
      isAt(play, 3),
      () => {
        leap(game);
      },
      6,
    );
    expect(lessonOf(play).objectives).toMatchObject({ pounce: 2 });
    expect(play.view().known).toEqual(['move', 'sneak', 'act', 'interact']);
    play.dispose();
  });

  // Learners may take more than twice as long. `first-minute.spec.ts` holds how much they read.
  it('takes somebody who knows all of it less than five seconds', async () => {
    const game = await begin();
    const { play, look, press, run, followArrow } = game;
    const from = look().nowMs;
    followArrow(isAt(play, 1));
    press('sneak');
    run();
    followArrow(isAt(play, 2));
    until(
      isAt(play, 3),
      () => {
        leap(game);
      },
      6,
    );
    expect((look().nowMs - from) / 1000).toBeLessThan(5);
    play.dispose();
  });

  it('asks for a jump only where it would reach the ball', async () => {
    const state = lessonAt('pounce');
    const ball = pointOf('ball4');
    state.player.pos = { ...ball, x: ball.x - 5 };
    const { play, look, followArrow } = await begin(state);
    expect(play.view()).toMatchObject({ wanted: 'move', quarry: undefined });
    followArrow(() => play.view().wanted === 'act');
    expect(play.view().quarry).toBe('ball');
    expect(tilesTo(look())).toBeLessThan(3);
    play.dispose();
  });

  it('lets the cat stand up again once the play is over', async () => {
    const { play, press, run } = await begin(lessonAt('pounce'));
    press('sneak');
    run();
    expect(play.view().sneak).toBe(true);
    until(
      isAt(play, 3),
      () => {
        press('act');
        run(14);
      },
      12,
    );
    expect(play.view().sneak).toBe(false);
    // Later it goes on sneaking for as long as the player wants.
    press('sneak');
    run(40);
    expect(play.view().sneak).toBe(true);
    play.dispose();
  });

  it('costs no strength and never speaks of a miss', async () => {
    const { play, press, run } = await begin(lessonAt('pounce'));
    const { stamina } = play.vitals();
    for (let jumps = 0; jumps < 4; jumps += 1) {
      play.press('left', 'left');
      press('act');
      run(14);
      play.release('left');
      expect(play.view().note).toBeUndefined();
      expect(play.vitals().stamina).toBe(stamina);
    }
    play.dispose();
  });
});

describe('a press on the ball', () => {
  it('jumps at it, from afar a little closer each time', async () => {
    const state = lessonAt('pounce');
    const ball = pointOf('ball4');
    state.player.pos = { ...ball, x: ball.x - 3.5 };
    const { play, run } = await begin(state);
    until(
      () => lessonOf(play).objectives['pounce'] === 1,
      () => {
        pressAt(play, ball);
        run(14);
      },
      4,
    );
    // It is no place to which a way could lead.
    expect(play.view().goal).toBeUndefined();
    play.dispose();
  });

  it('means nothing before a jump is asked for', async () => {
    const { play, run } = await begin();
    const ball = pointOf('ball1');
    expect(play.aimAt(ball)).not.toBe('ball');
    pressAt(play, ball);
    run(14);
    expect(lessonOf(play).objectives).toMatchObject({ chase: 0, pounce: 0 });
    play.dispose();
  });
});

describe('the picture of the first lesson', () => {
  it('points out the own cat and the ball until the first touch', async () => {
    const { play, look, followArrow } = await begin();
    expect(look()).toMatchObject({ isNew: true, ball: { rolled: 0, isSought: true } });
    followArrow(() => (lessonOf(play).objectives['chase'] ?? 0) > 0);
    expect(look()).toMatchObject({ isNew: false, ball: { isSought: true } });
    play.dispose();
  });

  it('has an arrow on the ground only to what is out of reach', async () => {
    const { play, look, followArrow } = await begin();
    const { heading, cats, ball } = look();
    const [own] = cats;
    if (!own || !ball || !heading) throw new Error('nothing to see');
    const way = { x: ball.pos.x - own.pos.x, y: ball.pos.y - own.pos.y };
    const length = Math.hypot(way.x, way.y);
    expect(length).toBeGreaterThan(2.5);
    expect(heading.x).toBeCloseTo(way.x / length, 5);
    expect(heading.y).toBeCloseTo(way.y / length, 5);
    followArrow(() => tilesTo(look()) < 2.5);
    expect(lessonOf(play).objectives).toMatchObject({ chase: 0 });
    expect(look().heading).toBeUndefined();
    play.dispose();
  });

  it('leads on to the leader, whose sign takes the place of that of the ball', async () => {
    const { play, look, run } = await begin(lessonAt('pounce'));
    until(
      isAt(play, 3),
      () => {
        play.pointAt('ball');
        run(14);
      },
      12,
    );
    const { ball, cats, heading } = look();
    expect(ball).toMatchObject({ isSought: false });
    expect(cats.filter(({ isSought }) => isSought).map(({ id }) => id)).toEqual(['leader']);
    expect(heading).toBeDefined();
    expect(play.view().wanted).toBeUndefined();
    play.dispose();
  });

  it('goes on with arrows until the training is over, and not under a panel', async () => {
    const way = await begin(lessonStep('T02', 'way', 'pile'));
    expect(way.look().heading).toBeDefined();
    way.press('map');
    way.run();
    expect(way.look().heading).toBeUndefined();
    way.play.dispose();
    expect(findBall(lessonStep('T02', 'way', 'pile'))).toBeUndefined();
  });
});

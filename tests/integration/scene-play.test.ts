import { describe, expect, it } from 'vitest';
import { before } from '../fixtures/day.ts';
import { atDen, spotAt } from '../fixtures/den.ts';
import { lessonAt } from '../fixtures/lesson.ts';
import { hunting, pointOf } from '../fixtures/hunt.ts';
import { begin } from '../fixtures/play.ts';

const NOON = 12 * 60;
type Running = Awaited<ReturnType<typeof begin>>;
const ownOf = ({ look }: Running) => look().cats[0];
const secondsOf = (seconds: number) => seconds * 20;

describe('the own cat in the picture', () => {
  it('washes when nothing happens, and stops with the first key', async () => {
    const game = await begin(atDen(4, NOON));
    const { play, run, press, hold } = game;
    expect(ownOf(game)?.rest).toBeUndefined();
    run(secondsOf(8.2));
    expect(ownOf(game)?.rest).toBe('sit');
    run(secondsOf(1.5));
    expect(ownOf(game)?.rest).toBe('groom');
    hold(['down']);
    run();
    expect(ownOf(game)?.rest).toBeUndefined();
    hold([]);

    // A panel is no time to wash, and waiting begins anew after it.
    run(secondsOf(9.5));
    expect(ownOf(game)?.rest).toBe('groom');
    press('map');
    run();
    expect(ownOf(game)?.rest).toBeUndefined();
    play.close('map');
    run(secondsOf(7));
    expect(ownOf(game)?.rest).toBeUndefined();
    play.dispose();
  });

  it('does not wash right after a drink, for waiting begins anew', async () => {
    const state = atDen(4, NOON);
    const game = await begin({
      ...state,
      player: { ...state.player, pos: spotAt('water'), stamina: 40 },
    });
    game.run(secondsOf(7));
    game.press('interact');
    game.play.drink();
    game.run(secondsOf(1.5));
    expect(ownOf(game)?.rest).toBe('eat');
    game.run(secondsOf(4));
    expect(game.play.view().note).not.toMatchObject({ kind: 'drinking' });
    expect(ownOf(game)?.rest).toBeUndefined();
    game.run(secondsOf(5));
    expect(ownOf(game)?.rest).toBe('sit');
    game.play.dispose();
  });

  it('sneaks on without washing', async () => {
    const game = await begin(atDen(4, NOON));
    game.press('sneak');
    game.run(secondsOf(9.5));
    expect(ownOf(game)).toMatchObject({ gait: 'crouch', rest: undefined });
    game.play.dispose();
  });

  it('sleeps while the night passes and below the report of the morning', async () => {
    const game = await begin(before('night').now());
    const { play, run, press, look } = game;
    press('interact');
    expect(play.view().panel).toBe('place');
    expect(ownOf(game)?.rest).toBeUndefined();
    expect(play.rest('night')).toBe(true);
    run();
    expect(play.view()).toMatchObject({ panel: 'rest', wake: { newDay: true } });
    expect(look()).toMatchObject({ minuteOfDay: 6 * 60, isResting: true });
    expect(ownOf(game)?.rest).toBe('sleep');
    play.close('rest');
    run(2);
    expect(ownOf(game)?.rest).toBeUndefined();
    expect(look().isResting).toBe(false);
    play.dispose();
  });

  it('waits for the evening awake, and nobody still eats what was there at noon', async () => {
    const state = before('evening').now();
    const game = await begin({
      ...state,
      player: { ...state.player, pos: spotAt('apprenticeDen') },
    });
    const { play, run, press, look } = game;
    const eating = () => look().cats.filter(({ rest }) => rest === 'eat');
    press('interact');
    expect(play.rest('evening')).toBe(true);
    run();
    expect(play.view()).toMatchObject({ panel: 'rest', wake: { mode: 'evening' } });
    // The light runs to the evening all the same.
    expect(look()).toMatchObject({ minuteOfDay: 20 * 60, isResting: true });
    expect(ownOf(game)?.rest).toBe('sit');
    expect(eating()).toEqual([]);
    play.close('rest');
    play.close('place');
    run(2);
    expect(eating()).toEqual([]);
    play.dispose();
  });

  it('lies down when its life ends', async () => {
    const state = atDen(4, NOON);
    Object.assign(state.player, { hp: 2, hunger: 0.001 });
    const game = await begin(state);
    for (let left = 800; left > 0 && !game.play.vitals().dead; left -= 1) game.run();
    expect(game.play.vitals().dead).toBe(true);
    expect(ownOf(game)).toMatchObject({ rest: 'sleep', moving: false });
    game.play.dispose();
  });
});

describe('the clan in the picture', () => {
  it('waits at the high rock in its light, and calls the new name', async () => {
    const game = await begin(lessonAt('naming'));
    const { play, run, press, look } = game;
    const rock = look().feast;
    expect(rock).toBeDefined();
    const callers = () => look().cats.filter(({ isCalling }) => isCalling);
    press('interact');
    play.skipTalk();
    expect(callers()).toEqual([]);
    play.answer('accept');
    run();
    expect(play.view().talk).toMatchObject({ card: 'name' });
    // Everybody who is awake, and nobody in a nest.
    const [, ...clan] = look().cats;
    expect(callers().length).toBeGreaterThan(5);
    expect(callers()).toHaveLength(clan.filter(({ rest }) => rest !== 'sleep').length);
    expect(look().feast).toEqual(rock);
    expect(play.heard()).toMatchObject({ music: 'ceremony', hush: undefined });
    play.skipTalk();
    run();
    expect(callers()).toEqual([]);
    expect(look().feast).toEqual(rock);
    press('interact');
    run();
    expect(play.view().panel).toBeUndefined();
    expect(look().feast).toBeUndefined();
    expect(play.heard()).toMatchObject({ music: 'camp' });
    play.dispose();
  });

  it('leaves the light at the rock, even if the cat walks out of the camp before', async () => {
    const state = lessonAt('naming');
    Object.assign(state.player, { pos: pointOf('lessonMentor'), safeTicks: 0 });
    const { play, look } = await begin(state);
    expect(look().zone).not.toBe('camp');
    expect(look().feast).toBeUndefined();
    play.dispose();
  });

  it('greets a new friend once the two have spoken', async () => {
    const state = atDen(4, NOON, 'pile');
    const friend = Object.values(state.npcs)
      .filter(({ id, pos }) => pos.zone === 'camp' && id !== 'leader')
      .sort((a, b) => a.pos.x + a.pos.y - b.pos.x - b.pos.y)[0];
    if (!friend) throw new Error('no cat');
    Object.assign(friend, { relationship: 19, bondToday: 0, talksToday: 0 });
    state.player.pos = { zone: 'camp', x: friend.pos.x + 1, y: friend.pos.y };
    const game = await begin(state);
    const { play, run, press, look } = game;
    const seen = () => look().cats.find(({ id }) => id === friend.id);
    expect(play.view().target).toBe(friend.id);
    press('interact');
    for (let left = 9; left > 0 && play.view().panel === 'talk'; left -= 1) {
      expect(look().effects).toEqual([]);
      play.turnPage();
    }
    run(3);
    expect(look().effects).toMatchObject([{ kind: 'bond', cat: friend.id }]);
    expect(seen()).toMatchObject({ rest: 'greet' });
    expect(seen()?.facing.x).toBeGreaterThan(0.9);
    run(secondsOf(2));
    expect(look().effects).toEqual([]);
    expect(seen()?.rest).not.toBe('greet');
    play.dispose();
  });
});

it('an achievement is heard when the screen shows it, and only once', async () => {
  const state = lessonAt('home');
  state.chronicle.achievements = [];
  const { play, run, press, followArrow } = await begin(state);
  const isHeard = () => {
    run();
    return play.heard().cues.some(({ cue }) => cue === 'award');
  };
  followArrow(() => play.view().award !== undefined);
  // Something else may still be in its place.
  expect(isHeard()).toBe(false);
  play.showAward('A05');
  expect([isHeard(), isHeard()]).toEqual([true, false]);
  for (const panel of ['bag', 'map'] as const) {
    press(panel);
    run();
    expect(play.view().award).toBeUndefined();
    press(panel);
    expect(play.view().award).toBe('A05');
    play.showAward('A05');
    expect(isHeard()).toBe(false);
  }
  play.dispose();
});

it('what happens in the game is heard in the same moment', async () => {
  const game = await begin(hunting(2));
  const heard = () => {
    game.run();
    return game.play.heard().cues.map(({ cue }) => cue);
  };
  heard();
  expect(heard()).toEqual([]);
  game.press('scent');
  expect(heard()).toEqual(['smell']);
  game.press('scent');
  expect(heard()).toEqual(['smellOff']);
  game.press('act');
  const jump = Array.from({ length: 12 }, heard).flat();
  // The jump itself and its end come from the picture, the lesson comes from the facts.
  expect(jump).toEqual(expect.arrayContaining(['leap', 'caught', 'met']));
  game.play.dispose();
});

it('the end of a life is heard, and the music ends with it', async () => {
  const state = atDen(4, NOON);
  Object.assign(state.player, { hp: 2, hunger: 0.001 });
  const { play, run } = await begin(state);
  const cues: string[] = [];
  const listen = () => {
    run();
    cues.push(...play.heard().cues.map(({ cue }) => cue));
  };
  listen();
  expect(play.heard().music).toBe('camp');
  for (let left = 800; left > 0 && !play.vitals().dead; left -= 1) listen();
  expect(play.vitals().dead).toBe(true);
  for (let left = 20; left > 0; left -= 1) listen();
  expect(cues.filter((cue) => cue === 'lost')).toHaveLength(1);
  expect(play.heard().music).toBeUndefined();
  play.dispose();
});

it('the picture knows what the display covers, and when it is', async () => {
  const { play, look } = await begin(atDen(4, NOON));
  expect(look()).toMatchObject({ minuteOfDay: NOON, season: 'newleaf', covers: undefined });
  const winter = await begin(atDen(31, NOON));
  expect(winter.look().season).toBe('leafbare');
  winter.play.dispose();
  const covers = [{ from: 'top', reach: 90, spare: 0, start: 8, end: 180 }] as const;
  // Behind a panel some of the display is missing. That is better than nothing.
  play.keepClear(covers, false);
  expect(look().covers).toEqual(covers);
  const all = [...covers, { from: 'bottom', reach: 120, spare: 0, start: 8, end: 120 }] as const;
  play.keepClear(all, true);
  expect(look().covers).toEqual(all);
  // With the next panel the picture stays where it is.
  play.keepClear(covers, false);
  expect(look().covers).toEqual(all);
  play.keepClear(covers, true);
  expect(look().covers).toEqual(covers);
  play.dispose();
});

it('a press that is over before the next step still moves the cat', async () => {
  const { play, state, run, press, look } = await begin(atDen(4, NOON));
  const { x, y } = state.player.pos;
  press('down');
  run(3);
  const [cat] = look().cats;
  expect(cat?.pos.x).toBeCloseTo(x, 5);
  expect(Math.abs((cat?.pos.y ?? 0) - y)).toBeGreaterThan(0.1);
  expect(Math.abs((cat?.pos.y ?? 0) - y)).toBeLessThan(0.3);
  play.dispose();
});

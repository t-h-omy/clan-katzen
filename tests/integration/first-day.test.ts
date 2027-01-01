import { describe, expect, it } from 'vitest';
import { TICKS_PER_HOUR } from '../../src/game/core/clock.ts';
import { portionsOf } from '../../src/game/core/ledger.ts';
import type { GameState } from '../../src/game/core/state.ts';
import {
  before,
  giveAll,
  guestOf,
  LEGS,
  play,
  playInLegs,
  PRIORITY,
  questOf,
} from '../fixtures/day.ts';
import { laterToday } from '../fixtures/den.ts';
import { caught, sliceGame } from '../fixtures/game.ts';
import { hunt, lessonStep, pointOf, pounce, preyOf } from '../fixtures/hunt.ts';
import type { Game } from '../fixtures/lesson.ts';
import { goTo, visit } from '../fixtures/lesson.ts';
import { codecFixture } from '../fixtures/saves.ts';
import { until, walkingGame } from '../fixtures/walk.ts';

/** Ten in the evening of the first day, where the training holds the clock. */
const EVENING = 14 * TICKS_PER_HOUR;
const EAST = { x: 1, y: 0 };
const copy = (state: Readonly<GameState>) => JSON.parse(JSON.stringify(state)) as GameState;
const t02 = (game: Game) => questOf(game.now(), 'T02');
const t03 = (game: Game) => questOf(game.now(), 'T03');
const pile = (game: Game) => portionsOf(game.now().freshKill);
const catOf = (game: Game, id: string) => {
  const cat = game.now().npcs[id];
  if (!cat) throw new Error(`no cat ${id}`);
  return cat;
};
describe('QUEST-02 the first day', () => {
  it('begins with what the contract of the first day names', () => {
    const { player, freshKill, herbStock, settings, day, minuteOfDay, weather } = sliceGame();
    expect({ day, minuteOfDay, weather }).toEqual({ day: 1, minuteOfDay: 360, weather: 'clear' });
    expect(player).toMatchObject({
      rank: 'apprentice',
      hp: 100,
      stamina: 100,
      energy: 100,
      hunger: 90,
      reputation: 20,
      prey: [],
      herbs: [],
    });
    expect(Object.values(player.skills).every(({ xp }) => xp === 0)).toBe(true);
    expect([freshKill.length, portionsOf(freshKill), herbStock]).toEqual([14, 20, 5]);
    expect(settings).toMatchObject({ difficulty: 'normal', huntAssist: false, aimAssist: false });
  });

  it('is played from the first step to the second morning', () => {
    const game = before('way');
    expect(catOf(game, 'birch').binding).toEqual({ kind: 'companion', id: 'T02' });

    LEGS.way(game);
    expect(t02(game)).toMatchObject({ stepIndex: 1, objectives: { follow: 1 } });
    // A nose that finds nothing proves nothing.
    game.press({ type: 'ToggleScent' });
    game.wait(2);
    expect(game.now().player.scent.isOn).toBe(true);
    game.press({ type: 'ToggleScent' });
    game.wait(32);
    expect(t02(game)).toMatchObject({ stepIndex: 1, objectives: { scent: 0 } });
    // Both have really come along, and she waits where the lesson takes place.
    expect(catOf(game, 'birch').pos.zone).toBe('sand');
    expect(catOf(game, 'birch').binding).toEqual({ kind: 'quest', id: 'T02' });
    LEGS.scent(game);
    expect(t02(game)).toMatchObject({ stepIndex: 2, objectives: { scent: 1 } });
    LEGS.sneak(game);
    expect(t02(game)).toMatchObject({ stepIndex: 3, objectives: { sneak: 2000 } });

    expect(game.now().player.stamina).toBe(100);
    LEGS.hunt(game);
    // One jump was enough, and it has been paid for once.
    expect(game.of('missed')).toEqual([]);
    expect(game.now().player.stamina).toBe(90);
    expect(t02(game)).toMatchObject({ status: 'ready', objectives: { catch: 1, second: 1 } });
    expect(game.now().player.prey).toHaveLength(1);
    expect(portionsOf(game.now().player.prey)).toBe(1);
    expect(game.now().player.skills.hunt).toEqual({ xp: 8, earnedToday: 8 });
    expect(game.now().chronicle.achievements.map(({ id }) => id)).toEqual(['A05', 'A01']);
    LEGS.report(game);
    expect(t02(game).status).toBe('completed');
    expect(game.now().tutorial.stage).toBe('T03');

    LEGS.home(game);
    expect(t03(game)).toMatchObject({ stepIndex: 1, objectives: { return: 1 } });
    const stock = pile(game);
    LEGS.give(game);
    expect(game.now().player.prey).toEqual([]);
    expect(pile(game)).toBe(stock + 1);
    expect(t03(game).stepIndex).toBe(2);

    const guest = guestOf(game.now());
    expect(game.now().schedule.needs[guest]).not.toHaveProperty('meal');
    LEGS.feed(game);
    expect(pile(game)).toBe(stock);
    expect(catOf(game, guest).fedToday).toBe(true);
    expect(t03(game).stepIndex).toBe(3);
    LEGS.eat(game);
    expect(t03(game)).toMatchObject({ stepIndex: 4, objectives: { eat: 1, drink: 0 } });
    // The voluntary drink still counts a step later.
    LEGS.drink(game);
    expect(t03(game).objectives['drink']).toBe(1);
    LEGS.talk(game);
    expect(t03(game).stepIndex).toBe(5);

    LEGS.evening(game);
    expect(game.now()).toMatchObject({ tick: EVENING, tutorial: { clockHeld: true } });
    LEGS.night(game);
    const morning = game.now();
    expect(morning).toMatchObject({
      day: 2,
      minuteOfDay: 360,
      tutorial: { stage: 'T04', clockHeld: false },
    });
    expect(Object.values(morning.quests).map(({ id, status }) => [id, status])).toEqual([
      ['T01', 'completed'],
      ['T02', 'completed'],
      ['T03', 'completed'],
      ['T04', 'available'],
    ]);
    // 20 to begin with, 17 from the hunters, 1 from the player, less 16 meals and the own one.
    expect(pile(game)).toBe(20 + 17 + 1 - 16 - 1);
    expect(morning.chronicle.reports).toHaveLength(1);
    expect(morning.chronicle.reports[0]).toMatchObject({
      day: 1,
      opening: 20,
      closing: 21,
      incoming: { player: 1, npc: 17 },
      eaten: { clan: 16, player: 1 },
    });
    // Nobody has invented any reputation for it.
    expect(morning.player.reputation).toBe(sliceGame().player.reputation);
    expect(morning.player.skills.hunt.xp).toBe(8);
    expect(morning.player.prefix).toBe('Mond');
    expect(game.of('checkpointRequested').map(({ payload }) => payload.reason)).toEqual([
      'tutorial',
      'tutorial',
      'tutorial',
      'tutorial',
    ]);
  });

  it('is the same when every leg begins with loading the last save', () => {
    const whole = walkingGame(sliceGame());
    play(whole, 'first');
    expect(playInLegs(sliceGame())).toEqual(whole.now());
  });

  it.each([
    ['way', 9],
    ['hunt', 15],
    ['give', 11],
    ['give', 13],
    ['feed', 17],
    ['eat', 12.5],
    ['talk', 18.5],
    ['evening', 19.5],
  ] as const)('ends the same if everything waits before „%s“ until %d', (leg, hour) => {
    const game = before(leg);
    until(
      () => game.now().minuteOfDay >= hour * 60,
      () => {
        game.wait(20);
      },
    );
    play(game, leg);
    const { day, minuteOfDay, chronicle } = game.now();
    expect({ day, minuteOfDay }).toEqual({ day: 2, minuteOfDay: 360 });
    // Nobody goes without, no hunter stays at home, and nothing is counted twice.
    expect(chronicle.reports).toMatchObject([
      {
        opening: 20,
        incoming: { npc: 17, player: 1 },
        eaten: { clan: 16, player: 1 },
        spoiled: { pile: 0 },
        closing: 21,
      },
    ]);
    expect(pile(game)).toBe(21);
  });

  it('comes back from its save exactly as it was', async () => {
    const game = before('way');
    play(game, 'way');
    const codec = codecFixture();
    const saved = await codec.encode({ slotId: '1', parentSaveId: null, payload: game.now() });
    if (!saved.ok) throw new Error('not saved');
    const loaded = await codec.decode(saved.bytes, 'slot');
    expect(loaded).toMatchObject({ ok: true });
    if (loaded.ok) expect(loaded.envelope.payload).toEqual(game.now());
  });

  it('is mechanically the same for a cat that looks different', () => {
    const one = walkingGame(sliceGame());
    const other = sliceGame();
    other.player.address = 'female';
    other.player.appearance = {
      baseColor: 'black',
      pattern: 'tabby',
      patternColor: 'gray',
      leftEye: 'blue',
      rightEye: 'amber',
      furLength: 'long',
      body: 'stocky',
      ears: 'rounded',
      tail: 'bushy',
      whiteMarkings: 'paws',
    };
    const two = walkingGame(other);
    play(one, 'first', 'eat');
    play(two, 'first', 'eat');
    const plain = ({ player, ...state }: GameState) => {
      const { appearance, address, ...rest } = player;
      expect([appearance, address]).toHaveLength(2);
      return { ...state, player: rest };
    };
    expect(plain(two.now())).toEqual(plain(one.now()));
  });
});

describe('QUEST-02 the hunt of the second lesson', () => {
  it('may fail as often as it likes', () => {
    const game = before('hunt');
    for (let tries = 1; tries <= 5; tries += 1) {
      game.walkTo(pointOf('lessonStart'));
      until(
        () => game.now().player.stamina === 100,
        () => {
          game.wait(1);
        },
      );
      pounce(game, EAST);
      expect(game.now().tutorial.misses).toBe(tries);
      expect(game.now().player.stamina).toBe(90);
      expect(game.of('missed')).toHaveLength(tries);
    }
    // Nothing is given away for it, whether the offered help is taken or not.
    expect(t02(game)).toMatchObject({ status: 'active', stepIndex: 3, objectives: { catch: 0 } });
    expect(game.now().player.skills.hunt.xp).toBe(0);
    expect(game.now().settings.huntAssist).toBe(false);
    game.wait(100);
    hunt(game);
    expect(t02(game).status).toBe('ready');
    expect(game.now().player.skills.hunt.xp).toBe(8);
  });

  it('goes on for as long as it takes while the evening waits', () => {
    const state = copy(before('hunt').now());
    state.tick = EVENING - 40;
    Object.assign(state, { minuteOfDay: 1197 });
    state.schedule.lastBoundary = EVENING - TICKS_PER_HOUR;
    const game = walkingGame(state);
    game.wait(100);
    expect(game.now()).toMatchObject({ tick: EVENING, tutorial: { clockHeld: true } });
    // Paws, mice and noses do not stand still.
    const { activeStep } = game.now().world;
    play(game, 'hunt', 'talk');
    expect(game.now()).toMatchObject({ tick: EVENING, day: 1 });
    expect(game.now().world.activeStep).toBeGreaterThan(activeStep + 500);
    visit(game, 'apprenticeDen');
    // It is late, so the night follows at once.
    expect(game.send({ type: 'Sleep', mode: 'evening' }).status).toBe('rejected');
    LEGS.night(game);
    expect(game.now()).toMatchObject({ day: 2, minuteOfDay: 360, tutorial: { stage: 'T04' } });
  });

  it('gives the points of a catch once, also after its save has been loaded', () => {
    const game = before('hunt');
    const saves = game.of('checkpointRequested').length;
    LEGS.hunt(game);
    expect(game.of('checkpointRequested')).toHaveLength(saves + 1);
    const { payload } = game.of('checkpointRequested').at(-1) ?? {};
    expect(payload).toEqual({ reason: 'tutorial' });
    const again = walkingGame(copy(game.now()));
    again.wait(5);
    expect(again.facts.filter(({ type }) => type !== 'moved')).toEqual([]);
    expect(again.now().player.skills.hunt.xp).toBe(8);
    // A second mouse is welcome, but neither new nor needed.
    hunt(again);
    expect(t02(again)).toMatchObject({ status: 'ready', objectives: { catch: 1, second: 2 } });
    expect(again.now().player.skills.hunt.xp).toBe(13);
    expect(again.now().chronicle.achievements).toHaveLength(2);
    // After that the sand stays empty.
    again.wait(200);
    expect(preyOf(again.now())).toEqual([]);
  });

  it('keeps a catch that is faster than the lesson', () => {
    const game = before('scent');
    const saves = game.of('checkpointRequested').length;
    hunt(game);
    expect(t02(game)).toMatchObject({ status: 'active', stepIndex: 1, objectives: { catch: 1 } });
    // GDD §12.1 wants the save after the first catch, whenever it comes. Once is enough.
    expect(game.of('checkpointRequested')).toHaveLength(saves + 1);
    play(game, 'scent', 'sneak');
    expect(t02(game).status).toBe('ready');
    expect(game.of('checkpointRequested')).toHaveLength(saves + 1);
    play(game, 'report', 'give');
    expect(t03(game).stepIndex).toBe(2);
  });

  it('counts no misses before the hunt is what it asks for', () => {
    const game = before('scent');
    pounce(game, EAST);
    expect(game.of('missed')).toHaveLength(1);
    expect(game.now().tutorial.misses).toBe(0);
    play(game, 'scent', 'sneak');
    pounce(game, EAST);
    expect(game.now().tutorial.misses).toBe(1);
  });

  it('lays the mouse beside a full bag, from where it can be fetched', () => {
    const state = copy(before('hunt').now());
    state.player.prey = [caught(state), caught(state), caught(state), caught(state)];
    const game = walkingGame(state);
    LEGS.hunt(game);
    const [lying] = game.now().world.zones.sand.ground;
    expect(lying?.item.kind).toBe('mouse');
    expect(t02(game).status).toBe('ready');
    LEGS.report(game);
    // One of the four is enough for the lesson.
    play(game, 'home', 'give');
    expect(t03(game).stepIndex).toBe(2);
    expect(game.now().player.prey).toEqual([]);
  });
});

describe('QUEST-02 the way home of the third lesson', () => {
  it('sends another mouse if nothing is left of the first one', () => {
    const game = before('give');
    const [item] = game.now().player.prey;
    // Eaten on the way, before anybody could stop the paws.
    expect(game.send({ type: 'EatPortion', item: item?.id ?? '', confirmed: true }).status).toBe(
      'applied',
    );
    expect(game.now().player.prey).toEqual([]);
    expect(t03(game)).toMatchObject({ stepIndex: 1, objectives: { deposit: 0, eat: 1 } });
    game.leaveFor('sand');
    // She stays at home. Only the first way was one together.
    game.walkTo({ x: pointOf('lessonStart').x + 1, y: pointOf('lessonStart').y });
    hunt(game);
    expect(game.now().player.skills.hunt.xp).toBe(13);
    game.leaveFor('camp');
    giveAll(game);
    expect(t03(game).stepIndex).toBe(2);
    LEGS.feed(game);
    // The meal from the bag was already the own one.
    expect(t03(game).stepIndex).toBe(4);
    play(game, 'talk');
    expect(game.now()).toMatchObject({ day: 2, tutorial: { stage: 'T04' } });
  });

  it('sends none while the first one still lies somewhere', () => {
    const game = before('home');
    const [item] = game.now().player.prey;
    expect(game.send({ type: 'Drop', item: item?.id ?? '' }).status).toBe('applied');
    LEGS.home(game);
    expect(t03(game).stepIndex).toBe(1);
    // Back for it, as the arrow says.
    game.leaveFor('sand');
    game.walkTo(pointOf('lessonStart'));
    game.wait(100);
    expect(preyOf(game.now())).toEqual([]);
    const [lying] = game.now().world.zones.sand.ground;
    if (!lying) throw new Error('it is gone');
    game.walkTo(lying.pos, 0.6);
    game.press({ type: 'Collect', item: lying.item.id });
    game.wait(2);
    expect(game.now().player.prey.map(({ id }) => id)).toEqual([item?.id]);
    game.leaveFor('camp');
    giveAll(game);
    expect(t03(game).stepIndex).toBe(2);
  });

  it('takes the mouse at a full pile as soon as there is room', () => {
    const state = copy(before('give').now());
    const room = 40 - portionsOf(state.freshKill);
    state.freshKill = [
      ...state.freshKill,
      ...Array.from({ length: room }, () =>
        caught(state, 'mouse', { source: 'npc', actorId: 'reed' }),
      ),
    ];
    state.schedule.daily.incoming.npc += room;
    const game = walkingGame(state);
    expect(pile(game)).toBe(40);
    visit(game, 'pile');
    const items = game.now().player.prey.map(({ id }) => id);
    expect(game.send({ type: 'DepositPrey', items }).status).toBe('rejected');
    // A meal makes room, and it is the one that the lesson asks for later.
    LEGS.eat(game);
    expect(game.send({ type: 'DepositPrey', items }).status).toBe('applied');
    expect(pile(game)).toBe(40);
    expect(t03(game)).toMatchObject({ stepIndex: 2, objectives: { deposit: 1, eat: 1 } });
  });

  it('thanks for the offer if everybody has eaten, without a second meal', () => {
    // Three in the afternoon, long after the common meals.
    const game = walkingGame(laterToday(lessonStep('T03', 'feed', 'pile'), 15 * 60));
    const { needs } = game.now().schedule;
    expect(PRIORITY.filter((id) => !needs[id]?.meal)).toEqual([]);
    const stock = pile(game);
    const meals = game.of('fed').length;
    goTo(game, 'elder1');
    const offer = { type: 'ChooseDialog', node: 'T03.elder1', choice: 'offer' } as const;
    expect(game.send(offer).status).toBe('applied');
    expect(pile(game)).toBe(stock);
    expect(game.of('mealOffered').map(({ payload }) => payload)).toEqual([{ npc: 'elder1' }]);
    expect(game.of('fed')).toHaveLength(meals);
    expect(t03(game).stepIndex).toBe(3);
  });

  it('counts a mouse that goes straight from the bag to a hungry kit', () => {
    const state = copy(before('give').now());
    state.player.prey.push(caught(state));
    const game = walkingGame(state);
    const guest = guestOf(game.now());
    expect(PRIORITY).toContain(guest);
    goTo(game, guest);
    const [gift] = game.now().player.prey;
    expect(game.send({ type: 'Give', target: guest, item: gift?.id ?? '' }).status).toBe('applied');
    expect(t03(game).objectives).toMatchObject({ deposit: 0, offer: 1 });
    giveAll(game);
    expect(t03(game).stepIndex).toBe(3);
  });

  it('does without everything that is voluntary', () => {
    const game = before('drink');
    play(game, 'talk');
    expect(t03(game)).toMatchObject({ status: 'completed', objectives: { drink: 0 } });
    expect(game.now()).toMatchObject({ day: 2, tutorial: { stage: 'T04' } });
  });

  it('needs its night, not an early one', () => {
    const game = before('talk');
    visit(game, 'apprenticeDen');
    for (const mode of ['evening', 'night'] as const) {
      expect(game.send({ type: 'Sleep', mode }).status, mode).toBe('rejected');
    }
    // A nap is a nap.
    game.send({ type: 'Sleep', mode: 'nap' });
    expect(t03(game).objectives['sleep']).toBe(0);
  });
});

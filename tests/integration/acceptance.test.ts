import { describe, expect, it, vi } from 'vitest';
import { content } from '../../src/game/content/index.ts';
import { createRoll } from '../../src/app/random.ts';
import { parseName, rollAppearance } from '../../src/game/core/creator.ts';
import type { Command } from '../../src/game/core/commands.ts';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/game/core/clock.ts';
import { portionsOf } from '../../src/game/core/ledger.ts';
import { nextWord } from '../../src/game/core/rng.ts';
import type { Appearance, GameState, Position, Vec2 } from '../../src/game/core/state.ts';
import { ADDRESSES, APPEARANCE_OPTIONS } from '../../src/game/core/state.ts';
import { memoryBackend } from '../../src/game/persistence/backend.ts';
import { createSlotStore } from '../../src/game/persistence/slot-store.ts';
import { before, giveAll, play, questOf } from '../fixtures/day.ts';
import { laterToday, spotAt } from '../fixtures/den.ts';
import { caught, finishTraining, sliceGame } from '../fixtures/game.ts';
import { hunt, mouseAt, pointOf, pounce } from '../fixtures/hunt.ts';
import type { Game } from '../fixtures/lesson.ts';
import { goTo, lessonAt } from '../fixtures/lesson.ts';
import { begin } from '../fixtures/play.ts';
import { codecFixture } from '../fixtures/saves.ts';
import { until, walkingGame } from '../fixtures/walk.ts';

const copy = (state: Readonly<GameState>) => JSON.parse(JSON.stringify(state)) as GameState;

/** The option with this number in every field. */
const lookOf = (number: number) =>
  Object.fromEntries(
    Object.entries(APPEARANCE_OPTIONS).map(
      ([field, options]) => [field, options[number % options.length]] as const,
    ),
  ) as unknown as Appearance;
/** Another cat with this look, its own address and its own name. */
function dressed(number: number, prefix: string, appearance = lookOf(number)): GameState {
  const state = sliceGame();
  const name = parseName(prefix, []);
  const address = ADDRESSES[number % ADDRESSES.length];
  if (!name.ok || !address) throw new Error(`no cat ${prefix}`);
  Object.assign(state.player, {
    appearance,
    address,
    prefix: name.prefix,
    apprenticeName: name.fullName,
    currentName: name.fullName,
  });
  return state;
}
/** Who the cat is, and all the rest of the game. */
function parted({ player, ...state }: Readonly<GameState>) {
  const { appearance, address, prefix, apprenticeName, currentName, ...rest } = player;
  return {
    identity: { appearance, address, prefix, apprenticeName, currentName },
    mechanics: { ...state, player: rest },
  };
}

describe('CC-05 what a cat looks like changes nothing but the picture', () => {
  /** The whole first day with what every step of it brings. */
  function dayOf(initial: GameState) {
    const game = walkingGame(initial);
    const steps: unknown[] = [];
    const { session } = game;
    const step = session.step.bind(session);
    session.step = () => {
      const frame = step();
      const { player, rng, tick } = frame.state;
      steps.push({ tick, pos: player.pos, hp: player.hp, rng: { ...rng }, facts: frame.facts });
      return frame;
    };
    play(game, 'first');
    return { steps, state: game.now(), facts: game.facts };
  }

  it('every cat lives the same first day, step by step', () => {
    const plain = dayOf(sliceGame());
    expect(plain.steps.length).toBeGreaterThan(1000);
    expect(plain.state.day).toBe(2);
    // Chosen ones, and some from the dice of the creator.
    const roll = createRoll(41);
    const cats = [
      dressed(1, 'Farn'),
      dressed(2, 'Ähre'),
      dressed(4, 'Sturmwind'),
      dressed(0, 'Nebel', rollAppearance(roll)),
      dressed(1, 'Glut', rollAppearance(roll)),
    ];
    for (const cat of cats) {
      const other = dayOf(cat);
      // The same ways and collisions, and the same next words of chance after each step.
      expect(other.steps).toEqual(plain.steps);
      // The same rewards, also from everything that was decided in between.
      expect(other.facts).toEqual(plain.facts);
      expect(parted(other.state).mechanics).toEqual(parted(plain.state).mechanics);
      expect(parted(other.state).identity).toEqual(parted(cat).identity);
      expect(parted(other.state).identity).not.toEqual(parted(plain.state).identity);
    }
  });

  it('runs into the same trees with every look and with every length of a name', () => {
    /** Always straight on for a while, so that something is often in the way. */
    const wayOf = (state: GameState, from: Position) => {
      state.player.pos = { ...from };
      const game = walkingGame(state);
      const way: Vec2[] = [];
      let word = 5;
      for (let turn = 0; turn < 40; turn += 1) {
        word = nextWord(word);
        const angle = ((word % 8) * Math.PI) / 4;
        game.steer({ x: Math.cos(angle), y: Math.sin(angle) });
        game.press({ type: 'SetSprint', on: turn % 4 === 3 });
        for (let steps = 0; steps < 18; steps += 1) {
          game.step();
          const { x, y } = game.now().player.pos;
          way.push({ x, y });
        }
      }
      return way;
    };
    const names = ['Uh', 'Efeu', 'Wurzel', 'Sturmwind', 'Regenbogenfarben'];
    const looks = Math.max(...Object.values(APPEARANCE_OPTIONS).map(({ length }) => length));
    for (const from of [spotAt('apprenticeDen'), spotAt('healerDen')]) {
      const plain = wayOf(sliceGame(), from);
      const blocked = plain.filter(({ x, y }, step) => {
        const before = plain[step - 1] ?? from;
        return Math.hypot(x - before.x, y - before.y) < 0.2;
      });
      expect(blocked.length).toBeGreaterThan(300);
      // By then each field has had all of its options.
      for (let number = 0; number < looks; number += 1) {
        const name = names[number % names.length] ?? '';
        expect(wayOf(dressed(number, name), from), `${String(number)} ${name}`).toEqual(plain);
      }
    }
  });
});

describe('SAVE-03 the way back to the last save', () => {
  /** Presses on real keys, chosen by chance but always the same ones. */
  function morePresses(game: Game, presses: number, seed: number) {
    const states: GameState[] = [];
    let word = seed;
    const pick = (limit: number) => (word = nextWord(word)) % limit;
    for (let count = 0; count < presses; count += 1) {
      const angle = (pick(8) * Math.PI) / 4;
      const vector = { x: Math.cos(angle), y: Math.sin(angle) };
      const commands: Command[] = [
        { type: 'MoveInput', vector },
        { type: 'MoveInput', vector },
        { type: 'SetSprint', on: pick(2) === 0 },
        { type: 'SetCrouch', on: pick(2) === 0 },
        { type: 'ToggleScent' },
        { type: 'AttackOrPounce', direction: vector },
      ];
      const command = commands[pick(commands.length)];
      if (command) game.press(command);
      for (let steps = 5 + pick(10); steps > 0; steps -= 1) game.step();
      states.push(copy(game.now()));
    }
    return states;
  }
  /** A game that has been played for a while and is saved from the pause menu. */
  function savedGame(start: GameState) {
    const game = walkingGame(start);
    const { session } = game;
    morePresses(game, 15, 3);
    // No cat is saved in the middle of a jump.
    game.wait(20);
    session.setLease({ type: 'acquire', owner: 'pause', reason: 'user' });
    const save = session.capture(['manual']);
    if (!save.ok) throw new Error(save.reason);
    return {
      ...{ game, save },
      goOn() {
        const { operation } = save;
        expect(session.settleWrite({ generation: 1, operation, committed: true })).toBe(true);
        session.setLease({ type: 'release', owner: 'pause' });
      },
    };
  }
  /**
   * Two games live the same life and are saved at the same moment. The first one goes on as if
   * nothing had happened. The second one is played on in this way, and then all of that is lost.
   */
  async function saveAndLose(start: GameState, playOn: (game: Game) => void) {
    const store = createSlotStore(memoryBackend(), codecFixture());
    const first = await store.create('1', 0, start, false);
    if (!first.ok) throw new Error(first.details.join());
    const [unbroken, left] = [savedGame(start), savedGame(start)];
    const written = await store.commit('1', first.revision, left.save.state);
    if (!written.ok) throw new Error(written.details.join());
    unbroken.goOn();
    left.goOn();
    playOn(left.game);
    // Nothing in between has asked for another save.
    expect(left.game.of('checkpointRequested')).toEqual([]);

    const slot = await store.inspect('1');
    if (slot.status !== 'ready') throw new Error('no checkpoint');
    expect(slot.revision).toBe(written.revision);
    const saved = slot.envelope.payload;
    expect(saved).toEqual(unbroken.save.state);
    const again = morePresses(walkingGame(saved), 100, 7);
    expect(again).toEqual(morePresses(unbroken.game, 100, 7));
    const [last] = again.slice(-1);
    if (!last) throw new Error('no press');
    expect(last.player.pos).not.toEqual(saved.player.pos);
    expect(parted(last).identity).toEqual(parted(start).identity);
    return { saved, lost: left.game.now(), last };
  }

  it('a death takes back everything since then, and nothing before', async () => {
    // Named and trained, in the morning after it. As weak as a cat may be for a save.
    const morning = before('night');
    play(morning, 'night');
    const state = copy(morning.now());
    finishTraining(state);
    Object.assign(state.player, { hp: 25, hunger: 1.5, prey: [caught(state)] });
    // A wild one, without a lesson that would bring or take it.
    const untilStep = state.world.activeStep + 500;
    const mouse = mouseAt(pointOf('lessonStart'), { untilStep });
    delete mouse.quest;
    state.world.zones.sand.prey = [mouse];

    const { saved, lost, last } = await saveAndLose(laterToday(state, 7 * 60 + 35), (game) => {
      // The clan gets its prey and a friendly word, and its hunters come home.
      giveAll(game);
      goTo(game, 'reed');
      const words = content.dialogs.filter(({ speaker }) => speaker === 'reed');
      expect(
        words.some(
          ({ id }) => game.send({ type: 'Talk', npc: 'reed', node: id }).status === 'applied',
        ),
      ).toBe(true);
      game.wait(TICKS_PER_HOUR * 2);
      // Then out into the sand, where nobody saves, for another mouse and a last hour.
      game.leaveFor('sand');
      hunt(game);
      until(
        () => game.session.view().dead,
        () => {
          game.step();
        },
        TICKS_PER_DAY,
      );
    });
    expect(saved).toMatchObject({ day: 2, player: { rank: 'apprentice', prefix: 'Mond' } });
    expect(lost.player).toMatchObject({ hp: 0, skills: { hunt: { xp: 13 } } });
    expect(lost.player.prey).not.toEqual(saved.player.prey);
    expect(portionsOf(lost.freshKill)).not.toBe(portionsOf(saved.freshKill));
    expect(lost.npcs['reed']?.relationship).toBeGreaterThan(saved.npcs['reed']?.relationship ?? 0);
    expect(lost.tick).toBeGreaterThan(saved.tick + 10 * TICKS_PER_HOUR);
    expect(lost.rng).not.toEqual(saved.rng);
    // The hunters come home meanwhile, so chance has its say in both.
    expect(last.rng).not.toEqual(saved.rng);
  });

  it('leaving in the middle of a lesson does the same with the cats bound to it', async () => {
    const { saved, lost } = await saveAndLose(copy(before('way').now()), (game) => {
      play(game, 'way', 'scent');
      pounce(game, { x: 1, y: 0 });
    });
    expect(saved.npcs['birch']?.binding).toEqual({ kind: 'companion', id: 'T02' });
    expect(lost.npcs['birch']?.binding).toEqual({ kind: 'quest', id: 'T02' });
    expect(questOf(lost, 'T02').stepIndex).toBe(2);
    expect(lost.player.stamina).toBeLessThan(saved.player.stamina);
  });

  it('a first report that cannot be written is as if it had never been given', async () => {
    const start = lessonAt('report');
    const { play, press, run, store } = await begin(copy(start));
    vi.spyOn(store, 'commit').mockResolvedValue({ ok: false, problem: 'quota', details: [] });
    press('interact');
    play.skipTalk();
    await vi.waitFor(() => {
      expect(play.view()).toMatchObject({ save: 'unsaved', mustSave: true });
    });
    // The game has the result, but it does not go on with it.
    expect(play.view().quests['T01']?.status).toBe('completed');
    const { minuteOfDay } = play.vitals();
    run(200);
    expect(play.vitals().minuteOfDay).toBe(minuteOfDay);
    play.dispose();

    const slot = await store.inspect('1');
    if (slot.status !== 'ready') throw new Error('no checkpoint');
    expect(slot.revision).toBe(1);
    const saved = slot.envelope.payload;
    expect(saved).toEqual(start);
    // Loaded again it is the same game as one that has never tried, and can report once more.
    const again = walkingGame(copy(saved));
    expect(morePresses(again, 100, 7)).toEqual(morePresses(walkingGame(copy(start)), 100, 7));
    const other = walkingGame(saved);
    expect(other.send({ type: 'Report', instance: 'T01' }).status).toBe('applied');
    const { player } = other.now();
    expect(player).toMatchObject({ rank: 'apprentice', prefix: 'Mond' });
    expect(player.appearance).toEqual(start.player.appearance);
  });
});

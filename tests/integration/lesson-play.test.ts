import { describe, expect, it, vi } from 'vitest';
import type { RunningPlay } from '../../src/app/play.ts';
import type { GameState } from '../../src/game/core/state.ts';
import { caught, freeGame, stock } from '../fixtures/game.ts';
import { lessonStep } from '../fixtures/hunt.ts';
import { lessonAt } from '../fixtures/lesson.ts';
import { begin, pressAt } from '../fixtures/play.ts';

const pageOf = (play: RunningPlay) => {
  const { talk } = play.view();
  if (talk?.kind !== 'page') throw new Error('nobody speaks');
  return talk;
};
const lesson = (play: RunningPlay) => play.view().quests['T01'];
/** Beside a cat with no part in the lesson, after so many talks with it today. */
function besideReed(talksToday: number): GameState {
  const state = lessonAt('over');
  const reed = state.npcs['reed'];
  if (!reed) throw new Error('no cat');
  state.player.pos = { ...reed.pos, x: reed.pos.x + 1 };
  Object.assign(reed, { talksToday, bondToday: talksToday });
  return state;
}

describe('the first lesson as it is played', () => {
  it('redraws the bar for sneaking only now and then', async () => {
    const { play, run, press, hold } = await begin(lessonAt('stalk'));
    const shown = new Set<unknown>();
    press('sneak');
    hold(['down']);
    // Half of the second, so half of the twenty steps of the bar, one of them for every step.
    for (let step = 0; step < 10; step += 1) {
      run();
      shown.add(play.view().quests);
    }
    expect(shown.size).toBeGreaterThan(8);
    for (let step = 0; step < 40; step += 1) {
      run();
      shown.add(play.view().quests);
    }
    expect(shown.size).toBeLessThan(23);
    play.dispose();
  });

  it('leads with its arrow from the first step to the saved report', async () => {
    const { play, run, press, followArrow, store } = await begin();
    expect(play.view()).toMatchObject({ followed: 'T01', aim: 'chase', lead: { prey: 'ball' } });
    followArrow(() => play.view().aim === 'stalk');
    press('sneak');
    followArrow(() => play.view().aim === 'pounce');
    // Each jump turns to the ball by itself, and the next one waits until the paws are free.
    for (let left = 5; left > 0 && play.view().aim === 'pounce'; left -= 1) {
      followArrow(() => play.view().wanted === 'act');
      press('act');
      run(20);
    }
    expect(play.view()).toMatchObject({
      progress: { quest: 'T01', objective: 'pounce' },
      aim: 'name',
      lead: { npc: 'leader' },
    });

    followArrow(() => play.view().target === 'leader');
    // Earned with the first step. Nothing gets ahead of the ceremony.
    expect(play.view().achievements).toEqual([{ id: 'A05', day: 1 }]);
    expect(play.view().award).toBeUndefined();
    press('interact');
    expect(pageOf(play)).toMatchObject({ speaker: 'leader', page: 1, pages: 3, options: [] });
    press('interact');
    press('interact');
    expect(pageOf(play).options.map(({ id }) => id)).toEqual(['accept', 'later']);
    const asked = play.view().talk;
    press('interact');
    expect(play.view().talk).toBe(asked);
    play.answer('accept');
    expect(pageOf(play)).toMatchObject({ card: 'name', speaker: 'leader', page: 1, pages: 3 });
    press('interact');
    expect(pageOf(play)).toMatchObject({ card: undefined, speaker: 'birch' });
    press('interact');
    expect(play.view().award).toBeUndefined();
    press('interact');
    expect(play.view()).toMatchObject({ panel: undefined, talk: undefined, award: 'A05' });

    for (const [index, place] of ['pile', 'healerDen', 'apprenticeDen'].entries()) {
      expect(play.view().aim).toBe(place);
      followArrow(() => play.view().progress?.objective === place);
      const { objectives = {} } = lesson(play) ?? {};
      const seen = ['pile', 'healerDen', 'apprenticeDen'].filter((id) => objectives[id] === 1);
      expect(seen).toHaveLength(index + 1);
    }
    expect(lesson(play)?.status).toBe('ready');
    expect(play.view()).toMatchObject({ aim: 'report', lead: { npc: 'birch' } });
    followArrow(() => play.view().target === 'birch');
    press('interact');
    press('interact');
    // Read to its end, so it counts. The result only comes with the next press.
    expect(lesson(play)?.status).toBe('completed');
    expect(pageOf(play)).toMatchObject({ page: 2, pages: 2 });
    await vi.waitFor(() => {
      expect(play.view()).toMatchObject({ mustSave: false, save: 'saved' });
    });
    press('interact');
    expect(play.view().talk).toMatchObject({ kind: 'end', quest: 'T01' });
    press('interact');
    // The next lesson has begun, and its guide walks ahead.
    expect(play.view()).toMatchObject({
      panel: undefined,
      followed: 'T02',
      aim: 'follow',
      lead: { zone: 'sand' },
    });

    const saved = await store.inspect('1');
    if (saved.status !== 'ready') throw new Error(saved.status);
    expect(saved.envelope.payload.quests['T01']?.status).toBe('completed');
    expect(saved.envelope.payload.tutorial.stage).toBe('T02');
    play.dispose();
  });

  it('means the same after loading at every point', async () => {
    for (const [stage, aim] of [
      ['chase', 'chase'],
      ['stalk', 'stalk'],
      ['pounce', 'pounce'],
      ['naming', 'name'],
      ['home', 'pile'],
      ['report', 'report'],
      ['over', 'follow'],
    ] as const) {
      const { play } = await begin(lessonAt(stage));
      expect(play.view().aim, stage).toBe(aim);
      play.dispose();
    }
  });
});

describe('a talk in the running game', () => {
  it('stops the world, keeps every save away and gives the game back', async () => {
    const { play, run, press } = await begin(lessonAt('naming'));
    expect(play.view().canSave).toBe(true);
    press('interact');
    const before = play.vitals().minuteOfDay;
    run(60);
    expect(play.vitals().minuteOfDay).toBe(before);
    expect(play.view()).toMatchObject({ panel: 'talk', canSave: false });
    await play.save();
    expect(play.view().save).toBe('idle');
    play.close('talk');
    expect(play.view()).toMatchObject({ panel: undefined, canSave: true });
    // Broken off, it has not happened.
    expect(lesson(play)?.choices).toEqual({});
    play.dispose();
  });

  it('looks at both cats once the words have told how much room they leave', async () => {
    const { play, press } = await begin(lessonAt('naming'));
    const focus = () => play.frame(100_000).focus;
    expect(focus()).toBeUndefined();
    press('interact');
    expect(focus()).toBeUndefined();
    play.leaveRoom(0.6);
    const { cats, focus: seen } = play.frame(100_000);
    const both = ['player', 'leader'].map((id) => cats.find((cat) => cat.id === id)?.pos);
    expect(seen).toEqual({ cats: both, room: 0.6 });
    // Every page says so anew.
    press('interact');
    play.leaveRoom(0.4);
    expect(focus()?.room).toBe(0.4);
    play.close('talk');
    expect(focus()).toBeUndefined();
    // The next talk has not told yet.
    press('interact');
    expect(play.view().panel).toBe('talk');
    expect(focus()).toBeUndefined();
    play.dispose();
  });

  it('ends with the way back of the browser, which otherwise pauses the game', async () => {
    const { play, press } = await begin(lessonAt('naming'));
    press('interact');
    expect(play.view().panel).toBe('talk');
    play.back();
    expect(play.view()).toMatchObject({ panel: undefined, talk: undefined });
    play.back();
    expect(play.view()).toMatchObject({ panel: 'pause', canSave: true });
    play.back();
    expect(play.view().panel).toBe('pause');
    play.dispose();
  });

  it('later is an answer that changes nothing', async () => {
    const { play, press } = await begin(lessonAt('naming'));
    const before = lesson(play);
    press('interact');
    play.skipTalk();
    play.answer('later');
    expect(play.view().panel).toBeUndefined();
    expect(lesson(play)).toEqual(before);
    press('interact');
    expect(pageOf(play).page).toBe(1);
    play.dispose();
  });

  it('goes on where it was after the page was away', async () => {
    const { play, press } = await begin(lessonAt('naming'));
    press('interact');
    play.skipTalk();
    const page = play.view().talk;
    play.leave();
    // Nobody can answer a page that is out of sight.
    play.answer('accept');
    expect(lesson(play)?.choices).toEqual({});
    play.comeBack();
    expect(play.view()).toMatchObject({ away: false, panel: 'talk' });
    expect(play.view().talk).toBe(page);
    play.answer('accept');
    expect(lesson(play)?.choices).toEqual({ 'T01.naming': 'accept' });
    play.dispose();
  });

  it('takes no answer while something else is open above it', async () => {
    const { play, press } = await begin(lessonAt('naming'));
    press('interact');
    play.skipTalk();
    play.open('help');
    play.answer('accept');
    expect(play.view().panel).toBe('help');
    expect(lesson(play)?.choices).toEqual({});
    play.close('help');
    play.answer('accept');
    expect(lesson(play)?.choices).toEqual({ 'T01.naming': 'accept' });
    play.dispose();
  });

  it('counts as soon as a save that was just being written is done', async () => {
    const { play, press, store } = await begin(besideReed(0));
    const commit = store.commit.bind(store);
    let write = () => {};
    vi.spyOn(store, 'commit').mockImplementation(async (...args) => {
      await new Promise<void>((resolve) => (write = resolve));
      return commit(...args);
    });
    const saving = play.save();
    await vi.waitFor(() => {
      expect(play.view().save).toBe('saving');
    });
    press('interact');
    expect(pageOf(play)).toMatchObject({ npc: 'reed', bond: 0 });
    write();
    await saving;
    expect(pageOf(play)).toMatchObject({ npc: 'reed', bond: 1 });
    play.dispose();
  });

  it('begins with a press on a cat in reach, and says so if it is too far away', async () => {
    const { play, state } = await begin(lessonAt('naming'));
    const cat = (id: string) => {
      const pos = state.npcs[id]?.pos;
      if (!pos) throw new Error(id);
      return { x: pos.x, y: pos.y - 0.4 };
    };
    pressAt(play, cat('birch'));
    expect(play.view()).toMatchObject({
      panel: undefined,
      note: { kind: 'refused', reason: 'tooFar' },
    });
    pressAt(play, cat('leader'));
    expect(play.view()).toMatchObject({ panel: 'talk', talk: { npc: 'leader' } });
    play.dispose();
  });

  it('offers the cat with the question or the report first, even behind another one', async () => {
    const state = lessonAt('report');
    const { pos } = state.player;
    const birch = state.npcs['birch'];
    const reed = state.npcs['reed'];
    if (!birch || !reed) throw new Error('no cats');
    birch.pos = { ...pos, x: pos.x + 1 };
    reed.pos = { ...pos, x: pos.x - 0.75 };
    const { play, press } = await begin(state);
    expect(play.view()).toMatchObject({ target: 'birch', targets: 2 });
    press('cycle');
    expect(play.view().target).toBe('reed');
    play.dispose();
  });

  it('keeps a meal out of the story', async () => {
    const state = lessonAt('home');
    state.player.prey = [caught(state, 'squirrel')];
    const { play, press } = await begin(state);
    press('interact');
    expect(pageOf(play)).toMatchObject({ npc: 'leader', page: 1, pages: 1, meal: undefined });
    const { talk } = play.view();
    play.share();
    expect(play.view().talk).toBe(talk);
    expect(play.view().prey[0]?.remainingPortions).toBe(2);
    play.dispose();
  });

  it('shares a meal and tells what has come of it', async () => {
    // They have already talked today, so only the meal brings something now.
    const state = besideReed(1);
    state.player.prey = [caught(state, 'squirrel')];
    const { play, press } = await begin(state);
    expect(play.view().target).toBe('reed');
    press('interact');
    expect(pageOf(play)).toMatchObject({ meal: 'possible', bond: 0, reputation: 0 });
    play.share();
    expect(pageOf(play)).toMatchObject({ meal: undefined, bond: 4, reputation: 1 });
    expect(play.view().prey[0]?.remainingPortions).toBe(1);
    const guest = play.frame(100_000).cats.find(({ id }) => id === 'reed');
    expect(guest?.rest).toBe('eat');
    // A second portion would be too much for one day.
    const shared = play.view().talk;
    play.share();
    expect(play.view().talk).toBe(shared);
    press('interact');
    press('interact');
    expect(pageOf(play)).toMatchObject({ meal: 'over', reputation: 0 });
    play.dispose();
  });
});

describe('the report that has to be kept', () => {
  async function reported() {
    const game = await begin(lessonAt('report'));
    const commit = game.store.commit.bind(game.store);
    const spy = vi
      .spyOn(game.store, 'commit')
      .mockResolvedValue({ ok: false, problem: 'quota', details: [] });
    game.press('interact');
    game.play.skipTalk();
    await vi.waitFor(() => {
      expect(game.play.view().save).toBe('unsaved');
    });
    const repair = () => {
      spy.mockImplementation(commit);
    };
    return { ...game, spy, repair };
  }

  it('holds the game until it is on disk', async () => {
    const { play, run, press, repair, store } = await reported();
    expect(play.view()).toMatchObject({ mustSave: true, problem: 'quota' });
    // The last page can still be left, and then the result stays.
    play.close('talk');
    expect(play.view().talk?.kind).toBe('end');
    press('interact');
    play.close('talk');
    run(5);
    expect(play.view()).toMatchObject({ panel: 'talk', talk: { kind: 'end' }, mustSave: true });
    expect(play.hasUnsaved()).toBe(true);
    await play.save();
    await vi.waitFor(() => {
      expect(play.view().save).toBe('unsaved');
    });
    expect(play.view().mustSave).toBe(true);

    repair();
    await play.save();
    await vi.waitFor(() => {
      expect(play.view()).toMatchObject({ mustSave: false, save: 'saved' });
    });
    expect(play.hasUnsaved()).toBe(false);
    play.close('talk');
    expect(play.view().panel).toBeUndefined();
    const saved = await store.inspect('1');
    if (saved.status !== 'ready') throw new Error(saved.status);
    expect(saved.envelope.payload.quests['T01']?.status).toBe('completed');
    play.dispose();
  });

  it('can be taken along in a file meanwhile', async () => {
    const { play, files } = await reported();
    expect(await play.exportNow()).toBeUndefined();
    expect(files).toHaveLength(1);
    expect(play.view().mustSave).toBe(true);
    play.dispose();
  });

  it('is written once, although both pages of the report are read slowly', async () => {
    const { play, press, store } = await begin(lessonAt('report'));
    const spy = vi.spyOn(store, 'commit');
    press('interact');
    expect(spy).not.toHaveBeenCalled();
    press('interact');
    await vi.waitFor(() => {
      expect(play.view().save).toBe('saved');
    });
    press('interact');
    press('interact');
    expect(play.view().panel).toBeUndefined();
    expect(spy).toHaveBeenCalledTimes(1);
    play.dispose();
  });
});

describe('the arrow and the questbook', () => {
  it('goes from one aim to the next and back from the own mark', async () => {
    const { play, run, press } = await begin(lessonAt('home'));
    expect(play.aims('T01')).toEqual(['pile', 'healerDen', 'apprenticeDen']);
    const seen: (string | undefined)[] = [];
    for (let count = 0; count < 3; count += 1) {
      press('track');
      seen.push(play.view().aim);
      expect(play.view().note).toMatchObject({ kind: 'aim' });
      expect(play.view().lead?.place).toBe(play.view().aim);
    }
    expect(seen).toEqual(['healerDen', 'apprenticeDen', 'pile']);

    press('map');
    expect(play.setGoal({ zone: 'sand' })).toBe(true);
    press('map');
    expect(play.view()).toMatchObject({ goal: { zone: 'sand' }, lead: { zone: 'sand' } });
    // The quest waits. One press leads back to where it was.
    press('track');
    run(2);
    expect(play.view()).toMatchObject({ goal: undefined, aim: 'pile', lead: { place: 'pile' } });
    play.dispose();
  });

  it('chooses an aim in the questbook and takes the own mark away', async () => {
    const { play, press } = await begin(lessonAt('home'));
    press('map');
    play.setGoal({ zone: 'sand' });
    press('map');
    expect(play.follow('T01', 'apprenticeDen')).toBe(false);
    press('quests');
    const { quests, achievements } = play.view();
    expect(play.follow('T09')).toBe(false);
    expect(play.follow('T01', 'apprenticeDen')).toBe(true);
    expect(play.view()).toMatchObject({
      goal: undefined,
      followed: 'T01',
      aim: 'apprenticeDen',
      lead: { place: 'apprenticeDen' },
    });
    // Reading and following replays nothing.
    expect(play.view().quests).toEqual(quests);
    expect(play.view().achievements).toEqual(achievements);
    expect(play.view().progress).toBeUndefined();
    press('quests');
    expect(play.view().panel).toBeUndefined();
    play.dispose();
  });

  it('says why there is nowhere to go', async () => {
    const nothing = freeGame(6, 12 * 60);
    stock(nothing, 12);
    const free = await begin(nothing);
    free.press('track');
    expect(free.play.view().note).toEqual({ kind: 'refused', reason: 'noQuest' });
    expect(free.play.aims('T01')).toEqual([]);
    free.play.dispose();
    // Sneaking a little can be done anywhere.
    const { play, press } = await begin(lessonStep('T02', 'sneak'));
    press('track');
    expect(play.view().note).toEqual({ kind: 'refused', reason: 'noAim' });
    play.dispose();
  });

  it('marks the cat with whom the quest goes on, also under an own mark, but not in a talk', async () => {
    const { play, press } = await begin(lessonAt('report'));
    const sought = () =>
      play
        .frame(100_000)
        .cats.filter(({ isSought }) => isSought)
        .map(({ id }) => id);
    expect(sought()).toEqual(['birch']);
    press('map');
    play.setGoal({ zone: 'sand' });
    press('map');
    expect(sought()).toEqual(['birch']);
    press('interact');
    expect(sought()).toEqual([]);
    play.dispose();
  });
});

describe('news of an achievement', () => {
  it('waits for a free moment and comes once', async () => {
    const { play, press } = await begin();
    // Not before the naming, which stands at the start of every game.
    expect(play.view().award).toBeUndefined();
    play.dispose();

    const state = lessonAt('home');
    state.chronicle.achievements = [];
    const next = await begin(state);
    next.followArrow(() => next.play.view().award !== undefined);
    expect(next.play.view().award).toBe('A05');
    next.press('bag');
    expect(next.play.view().award).toBeUndefined();
    next.press('bag');
    expect(next.play.view().award).toBe('A05');
    next.play.dismissAward('A05');
    next.run(40);
    expect(next.play.view().award).toBeUndefined();
    expect(next.play.view().achievements).toEqual([{ id: 'A05', day: 1 }]);
    next.play.dispose();
    press('bag');
  });

  it('is not lost if the game was left before the naming', async () => {
    const state = lessonAt('naming');
    expect(state.chronicle.achievements).toEqual([{ id: 'A05', day: 1 }]);
    const { play, press } = await begin(state);
    expect(play.view().award).toBeUndefined();
    press('interact');
    play.skipTalk();
    play.answer('accept');
    play.skipTalk();
    press('interact');
    expect(play.view()).toMatchObject({ talk: undefined, award: 'A05' });
    play.dispose();

    // Whoever has turned them off or has been named already hears nothing of it again.
    const later = await begin(lessonAt('home'));
    expect(later.play.view().award).toBeUndefined();
    later.play.dispose();
  });

  it('can be turned off without losing the achievement', async () => {
    // After the naming, so that nothing else holds the news back.
    const state = lessonAt('home');
    state.chronicle.achievements = [];
    const { play, run, hold } = await begin(state);
    expect(play.view().achievements).toEqual([]);
    const options = {
      zoom: 1,
      motion: true,
      outline: false,
      sprint: 'hold',
      sneak: 'toggle',
      trail: 8,
    } as const;
    play.configure({ ...options, awards: false });
    hold(['down']);
    run(10);
    hold([]);
    play.configure({ ...options, awards: true });
    expect(play.view().award).toBeUndefined();
    expect(play.view().achievements).toEqual([{ id: 'A05', day: 1 }]);
    play.dispose();
  });
});

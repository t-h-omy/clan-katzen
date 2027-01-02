import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Bus, Cue, Sounding, SoundFrame } from '../../src/game/core/sound.ts';
import type { SoundKey } from '../../src/game/presentation/sound/keys.ts';
import { CUE_KEYS } from '../../src/game/presentation/sound/keys.ts';
import { fakeAudio, LOUD } from '../fixtures/audio.ts';

const quiet: SoundFrame = {
  music: undefined,
  ambience: {},
  caller: undefined,
  hush: undefined,
  cues: [],
};
/** Lets every promise that is ready do its work. */
const settle = () => vi.advanceTimersByTimeAsync(0);

/** Somebody has pressed, and everything short is rendered. */
async function awake(setup: Parameters<typeof fakeAudio>[0] = {}) {
  const audio = fakeAudio(setup);
  const { sound, pass, heard } = audio;
  sound.setVolumes(LOUD);
  sound.wake();
  await settle();
  // The first press fades everything in.
  pass(1);
  const show = (frame: Partial<SoundFrame>, passedS = 0.1) => {
    pass(passedS);
    sound.show({ ...quiet, ...frame });
  };
  const cues = (...list: Sounding[]) => {
    show({ cues: list });
  };
  /** Plays this until it is as loud as it gets. */
  const play = async (frame: Partial<SoundFrame>) => {
    show(frame);
    await settle();
    show(frame);
    show(frame, 3);
  };
  /** How loud each of these is now, for whoever listens. */
  const gains = () =>
    Object.fromEntries(
      heard().map(({ key, gain }) => [key ?? '', Number(gain.toFixed(3))] as const),
    );
  return { ...audio, show, cues, play, gains };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the sound of the browser', () => {
  it('waits for the first press', async () => {
    const { sound, browser, ordered } = fakeAudio();
    sound.setVolumes(LOUD);
    sound.show({ ...quiet, music: 'camp', cues: [{ cue: 'met' }] });
    sound.play('press');
    expect([browser.opened, sound.state()]).toEqual([0, 'waiting']);
    const states: string[] = [];
    sound.subscribe(() => states.push(sound.state()));
    sound.wake();
    await settle();
    expect([browser.opened, states]).toEqual([1, ['on']]);
    // Everything short comes first, because steps cannot wait for music.
    expect(ordered).toEqual(CUE_KEYS);
    sound.wake();
    expect(browser.opened).toBe(1);
  });

  it('renders nothing while it is muted, and begins when it no longer is', async () => {
    const { sound, browser } = fakeAudio();
    sound.setVolumes({ ...LOUD, isMuted: true });
    sound.wake();
    expect(browser.opened).toBe(0);
    sound.setVolumes(LOUD);
    await settle();
    expect([browser.opened, sound.state()]).toEqual([1, 'on']);
  });

  it('plays what has happened, as late, as loud and as high as it should', async () => {
    const { cues, heard } = await awake();
    cues({ cue: 'met' }, { cue: 'mew', delayMs: 250, gain: 0.5, pitch: 1.4 });
    const both = { pan: 0, isLoop: false };
    expect(heard()).toEqual([
      { ...both, key: 'cue/met/0', gain: 1, inS: 0, pitch: 1 },
      { ...both, key: 'cue/mew/0', gain: 0.5, inS: expect.closeTo(0.25) as number, pitch: 1.4 },
    ]);
  });

  it('is silent for everything that it has missed', async () => {
    const { sound, cues, sources } = await awake();
    sound.setAway(true);
    cues({ cue: 'met' });
    sound.step({ material: 'grass', tread: 'walk' });
    sound.play('press');
    expect(sources).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(200);
    sound.setAway(false);
    await settle();
    expect(sources).toHaveLength(0);
    sound.play('press');
    expect(sources).toHaveLength(1);
  });

  it('fades out for another window and then lets the device rest, and back again', async () => {
    const { sound, play, gains, pass, browser } = await awake();
    await play({ music: 'camp' });
    sound.setAway(true);
    expect(gains()).toEqual({ 'music/camp': 1 });
    pass(0.05);
    // Half of the way, because the end of a wave would click.
    expect(gains()).toEqual({ 'music/camp': 0.5 });
    expect(browser.state).toBe('running');
    pass(0.1);
    await vi.advanceTimersByTimeAsync(200);
    expect([gains(), browser.state]).toEqual([{}, 'suspended']);
    sound.setAway(false);
    await settle();
    pass(0.2);
    expect([gains(), browser.state]).toEqual([{ 'music/camp': 1 }, 'running']);
    sound.setVolumes({ ...LOUD, isMuted: true });
    pass(0.2);
    expect(gains()).toEqual({});
  });

  it('needs no pictures for the buttons of a menu', async () => {
    const { sound, sources, pass } = await awake();
    for (let count = 0; count < 3; count += 1) {
      sound.play('press');
      pass(0.2);
    }
    expect(sources).toHaveLength(3);
    // At the same moment they are one.
    sound.play('press');
    sound.play('press');
    expect(sources).toHaveLength(4);
  });

  it.each([0, 0.5, 0.99])('never repeats the same kind of a sound (%d)', async (luck) => {
    const { cues, sources } = await awake({ random: () => luck });
    for (let count = 0; count < 4; count += 1) cues({ cue: 'mew' });
    const played = sources.map(({ key }) => key);
    expect(played.every((key) => key?.startsWith('cue/mew/'))).toBe(true);
    for (const [at, key] of played.entries()) expect(key).not.toBe(played[at + 1]);
  });

  it('lets every other paw come down softer', async () => {
    const { sound, show, heard } = await awake();
    const steps = Array.from({ length: 3 }, () => {
      show({});
      sound.step({ material: 'soil', tread: 'walk' });
      return heard().at(-1);
    });
    expect(steps.map((step) => step?.gain)).toEqual([1, 0.72, 1]);
    for (const step of steps) expect(step?.key).toMatch(/^cue\/soil\.walk\//);
  });

  it('has room again for everybody once enough sounds are over', async () => {
    const { cues, heard, pass, show, sound } = await awake();
    const alarms = (...list: Cue[]) => {
      for (const cue of list) cues({ cue });
    };
    // Nothing gives way to a paw as long as everything else matters more.
    const isStepHeard = () => {
      sound.step({ material: 'grass', tread: 'walk' });
      return heard().some(({ key }) => key?.startsWith('cue/grass.walk'));
    };
    const four = ['noticed', 'startled', 'warning', 'lost'] as const;
    for (let round = 0; round < 4; round += 1) {
      // All of them will begin in the same ten seconds, and none of them is over before.
      show({ cues: four.map((cue) => ({ cue, delayMs: 10_000 + round * 70 })) }, 0);
    }
    expect(heard()).toHaveLength(16);
    expect(isStepHeard()).toBe(false);
    alarms('refused');
    // The newest alarm takes the place of the oldest one, which really stops.
    expect(heard()).toHaveLength(16);
    expect(heard().filter(({ key }) => key === 'cue/noticed/0')).toHaveLength(3);
    pass(20);
    expect(heard()).toEqual([]);
    expect(isStepHeard()).toBe(true);
  });
});

describe('the sliders', () => {
  /** Something of every kind at once. */
  const everything: Partial<SoundFrame> = { music: 'camp', ambience: { wind: 0.5 } };
  async function playing(change: Partial<typeof LOUD>, frame: Partial<SoundFrame> = {}) {
    const audio = await awake();
    await audio.play(everything);
    audio.sound.setVolumes({ ...LOUD, ...change });
    audio.show({ ...everything, ...frame }, 0);
    audio.pass(1);
    audio.show({ ...everything, ...frame, cues: [{ cue: 'bird' }, { cue: 'press' }] }, 0);
    return audio.gains();
  }

  it.each<[Bus | 'master', object]>([
    ['master', { music: 0.25, wind: 0.125, bird: 0.25, press: 0.25 }],
    ['music', { music: 0.25 }],
    ['effects', { press: 0.25 }],
    ['ambience', { wind: 0.125, bird: 0.25 }],
  ])('at half of its way %s makes only its own sounds half as loud', async (bus, change) => {
    const { music, wind, bird, press } = { music: 1, wind: 0.5, bird: 1, press: 1, ...change };
    expect(await playing({ [bus]: 50 })).toEqual({
      'music/camp': music,
      'ambience/wind': wind,
      'cue/bird/0': bird,
      'cue/press/0': press,
    });
  });

  it('do not change that music and surroundings step back for a panel', async () => {
    const open = await playing({}, { hush: 'panel' });
    expect(open['music/camp']).toBeLessThan(0.7);
    expect(open['ambience/wind']).toBeLessThan(0.3);
    expect(open['cue/press/0']).toBe(1);
    const sneaking = await playing({}, { hush: 'sneak' });
    expect(sneaking['music/camp']).toBeLessThan(0.7);
    expect(sneaking['ambience/wind']).toBe(0.5);
  });

  it('let the music step back quickly, but not with a jump', async () => {
    const { show, pass, play, gains } = await awake();
    await play(everything);
    const at = () => gains()['music/camp'] ?? 0;
    show({ ...everything, hush: 'panel' }, 0);
    expect(at()).toBe(1);
    pass(0.1);
    const halfway = at();
    pass(0.4);
    expect(halfway).toBeLessThan(1);
    expect(halfway).toBeGreaterThan(at());
    const low = at();
    pass(1);
    expect(at()).toBe(low);
  });
});

describe('music', () => {
  const pieces = (ordered: readonly SoundKey[]) =>
    ordered.filter((key) => key.startsWith('music/'));

  it('fades from one piece to the next within one and a half seconds', async () => {
    const { show, gains, ordered, pass, heard } = await awake();
    show({ music: 'camp' });
    await settle();
    show({ music: 'camp' });
    expect([pieces(ordered), gains()]).toEqual([['music/camp'], {}]);
    pass(0.75);
    expect(gains()).toEqual({ 'music/camp': 0.5 });
    show({ music: 'forest' }, 1);
    await settle();
    show({ music: 'forest' }, 0);
    expect(gains()).toEqual({ 'music/camp': 1 });
    pass(0.75);
    // One goes down while the other one comes up.
    expect(gains()).toEqual({ 'music/camp': 0.5, 'music/forest': 0.5 });
    expect(heard().every(({ isLoop, pitch }) => isLoop && pitch === 1)).toBe(true);
    show({ music: 'forest' }, 0.75);
    expect(gains()).toEqual({ 'music/forest': 1 });
  });

  it('ends what is no longer heard', async () => {
    const { play, sources } = await awake();
    await play({ music: 'camp', ambience: { wind: 1, water: 0.5 } });
    await play({ music: 'forest', ambience: { wind: 1 } });
    const over = sources.filter(({ isOver }) => isOver).map(({ key }) => key);
    expect(over.sort()).toEqual(['ambience/water', 'music/camp']);
  });

  it('keeps two pieces, so that the way home renders nothing again', async () => {
    const { play, ordered } = await awake();
    for (const music of ['camp', 'forest', 'camp', 'forest'] as const) await play({ music });
    expect(pieces(ordered)).toEqual(['music/camp', 'music/forest']);
    await play({ music: 'night' });
    await play({ music: 'forest' });
    expect(pieces(ordered)).toHaveLength(3);
    await play({ music: 'camp' });
    expect(pieces(ordered)).toHaveLength(4);
  });

  it('costs nothing if nobody wants it', async () => {
    const { sound, play, ordered, sources } = await awake();
    sound.setVolumes({ ...LOUD, music: 0, ambience: 0 });
    await play({ music: 'camp', ambience: { wind: 1 } });
    expect([pieces(ordered), sources]).toEqual([[], []]);
  });

  it.each([
    ['bird', 3.5, 9],
    ['owl', 14, 26],
  ] as const)('lets a %s call now and then, each time from somewhere else', async (...given) => {
    const [caller, least, most] = given;
    let roll = 0;
    // Runs through everything that chance could bring.
    const { show, heard, sources } = await awake({ random: () => (roll = (roll + 0.37) % 1) });
    const calls = new Map<unknown, { gain: number; pan: number; pitch: number }>();
    show({});
    for (let count = 0; count < 3000; count += 1) {
      show({ caller });
      for (const source of sources) {
        const one = calls.has(source) ? undefined : heard().at(-1);
        if (one) calls.set(source, one);
      }
    }
    const at = sources.map(({ startAt = 0 }) => startAt);
    const pauses = at.map((time, index) => time - (at[index - 1] ?? 1.1));
    expect(Math.min(...pauses)).toBeGreaterThanOrEqual(least - 0.01);
    expect(Math.max(...pauses)).toBeLessThanOrEqual(most + 0.2);
    expect(Math.max(...pauses)).toBeGreaterThan((least + most) / 2);
    const sides = [...calls.values()].map(({ pan }) => pan);
    expect(calls.size).toBe(sources.length);
    expect(Math.min(...sides)).toBeLessThan(-0.3);
    expect(Math.max(...sides)).toBeGreaterThan(0.3);
    for (const { gain, pan, pitch } of calls.values()) {
      expect(Math.abs(pan)).toBeLessThanOrEqual(0.8);
      expect(gain).toBeGreaterThanOrEqual(0.35);
      expect(gain).toBeLessThanOrEqual(1);
      expect(Math.abs(pitch - 1)).toBeLessThanOrEqual(0.061);
    }
  });
});

describe('without any sound', () => {
  it('the game goes on, and the player may try again', async () => {
    const { sound, browser } = fakeAudio({ refuses: true });
    sound.setVolumes(LOUD);
    sound.wake();
    expect(sound.state()).toBe('failed');
    sound.show({ ...quiet, music: 'camp', cues: [{ cue: 'met' }] });
    sound.step({ material: 'grass', tread: 'walk' });
    browser.refuses = false;
    // Not with every key, because each time would open a new device.
    sound.wake();
    expect(browser.opened).toBe(0);
    sound.retry();
    await settle();
    expect([browser.opened, sound.state()]).toEqual([1, 'on']);
  });

  it('takes another device once the browser has closed the first', async () => {
    const { sound, browser, play, gains } = await awake();
    await play({ music: 'camp' });
    browser.turn?.('closed');
    expect(browser.opened).toBe(1);
    sound.wake();
    await settle();
    expect([browser.opened, sound.state()]).toEqual([2, 'on']);
    await play({ music: 'forest' });
    expect(gains()).toEqual({ 'music/forest': 1 });
  });

  it('can be asked for again after the closed device has failed', async () => {
    const { sound, browser } = fakeAudio();
    browser.isMute = true;
    sound.setVolumes(LOUD);
    sound.wake();
    await vi.advanceTimersByTimeAsync(2000);
    browser.turn?.('closed');
    browser.isMute = false;
    sound.retry();
    await settle();
    expect([browser.opened, sound.state()]).toEqual([2, 'on']);
  });

  it('does not wait forever for an answer, and takes it whenever it comes', async () => {
    const { sound, browser } = fakeAudio();
    browser.isMute = true;
    sound.setVolumes(LOUD);
    sound.wake();
    await vi.advanceTimersByTimeAsync(1000);
    expect(sound.state()).toBe('waiting');
    await vi.advanceTimersByTimeAsync(1000);
    expect(sound.state()).toBe('failed');
    // The device is there, so any press may bring it to life.
    browser.isMute = false;
    sound.wake();
    await settle();
    expect([sound.state(), browser.opened]).toEqual(['on', 1]);
  });

  it.each(['hasNoWorker', 'rendererFails', 'isFull'] as const)(
    'gives the device back if the browser %s, and says so until it works',
    async (fault) => {
      const { sound, browser, sources } = fakeAudio();
      browser[fault] = true;
      sound.setVolumes(LOUD);
      sound.wake();
      await settle();
      expect([sound.state(), browser.opened, browser.closed]).toEqual(['failed', 1, 1]);
      sound.wake();
      await settle();
      expect([sound.state(), browser.opened]).toEqual(['failed', 1]);
      browser[fault] = false;
      sound.retry();
      await settle();
      expect([sound.state(), browser.opened, browser.closed]).toEqual(['on', 2, 1]);
      sound.play('press');
      expect(sources).toHaveLength(1);
    },
  );
});

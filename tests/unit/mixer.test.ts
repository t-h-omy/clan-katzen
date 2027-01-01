import { describe, expect, it } from 'vitest';
import type { Cue } from '../../src/game/core/sound.ts';
import {
  busOf,
  CROSSFADE_S,
  Fader,
  isAudible,
  levelsOf,
  MAX_VOICES,
  Voices,
} from '../../src/game/presentation/sound/mixer.ts';
import { LOUD } from '../fixtures/audio.ts';

/** Starts these one after the other, each long after the last one. */
function playing(...cues: Cue[]) {
  const voices = new Voices<{ cue: Cue; id: number }>();
  cues.forEach((cue, id) => {
    voices.add({ cue, id });
  });
  return voices;
}
/** GDD §16.4 names the number of voices and how long the music takes to change. */
const ROOM = 16;
const many = (cue: Cue, count = ROOM): Cue[] => Array.from({ length: count }, () => cue);

it('the limits are those of the GDD', () => {
  expect([MAX_VOICES, CROSSFADE_S]).toEqual([ROOM, 1.5]);
});

describe('short sounds at once', () => {
  it('are never more than sixteen', () => {
    const voices = playing(...many('caught'));
    expect(voices.admit('met', 0)).toMatchObject({ isHeard: true, evicted: { id: 0 } });
    expect(voices.count).toBe(ROOM - 1);
    expect(playing(...many('caught', ROOM - 1)).admit('met', 0)).toEqual({ isHeard: true });
  });

  it('give way in the order of what they tell', () => {
    const [bird, step, feedback, alarm] = ['bird', 'grass.walk', 'caught', 'noticed'] as const;
    const full = (...first: Cue[]) => playing(...first, ...many(alarm, ROOM - first.length));
    // The bird goes first, although it is not the oldest.
    expect(full(step, feedback, bird).admit(alarm, 0).evicted?.cue).toBe(bird);
    expect(full(feedback, step).admit(feedback, 0).evicted?.cue).toBe(step);
    expect(full(feedback).admit(alarm, 0).evicted?.cue).toBe(feedback);
    // Nothing that matters more has to stop for it.
    expect(full(feedback).admit(step, 0)).toEqual({ isHeard: false });
    expect(full().admit(bird, 0)).toEqual({ isHeard: false });
    expect(full().count).toBe(ROOM);
  });

  it('let every warning through, even if everything else is busy', () => {
    for (const cue of ['noticed', 'startled', 'warning', 'lost', 'refused'] as const) {
      expect(playing(...many('caught')).admit(cue, 0), cue).toMatchObject({ isHeard: true });
      // Nothing that only belongs to the story may take its place.
      expect(playing(...many(cue)).admit('caught', 0), cue).toEqual({ isHeard: false });
    }
  });

  it('are heard once if the same one comes twice in the same moment', () => {
    const voices = playing();
    expect(voices.admit('rustle', 1000).isHeard).toBe(true);
    expect(voices.admit('rustle', 1040).isHeard).toBe(false);
    expect(voices.admit('met', 1040).isHeard).toBe(true);
    expect(voices.admit('rustle', 1090).isHeard).toBe(true);
    // One that is to start later may be known before.
    expect(voices.admit('rustle', 1000).isHeard).toBe(true);
  });

  it('never let steps patter, whatever the paws step on', () => {
    const voices = playing();
    expect(voices.admit('grass.walk', 0).isHeard).toBe(true);
    expect(voices.admit('soil.sprint', 60).isHeard).toBe(false);
    expect(voices.admit('soil.sprint', 90).isHeard).toBe(true);
  });

  it('belong to the effects, apart from the voices of the forest', () => {
    expect(['caught', 'press', 'soil.crouch', 'mew'].map((cue) => busOf(cue as Cue))).toEqual(
      many('caught', 4).map(() => 'effects'),
    );
    expect(busOf('bird')).toBe('ambience');
    expect(busOf('owl')).toBe('ambience');
  });
});

describe('loudness', () => {
  it('rises as the ear hears it', () => {
    const at = (master: number) => levelsOf({ ...LOUD, master }, undefined).master;
    expect([0, 50, 100].map(at)).toEqual([0, 0.25, 1]);
  });

  it('steps back below a panel and while the cat sneaks', () => {
    const [free, panel, sneak] = ([undefined, 'panel', 'sneak'] as const).map((hush) =>
      levelsOf(LOUD, hush),
    );
    expect(free).toEqual({ master: 1, music: 1, effects: 1, ambience: 1 });
    // Clearly softer, but still there.
    for (const level of [panel?.music, panel?.ambience, sneak?.music]) {
      expect(level).toBeLessThan(0.7);
      expect(level).toBeGreaterThan(0.3);
    }
    // The steps themselves must stay as clear as before, and so must the wind.
    expect(sneak).toMatchObject({ effects: 1, ambience: 1 });
    expect(panel?.effects).toBe(1);
  });

  it('is nothing at all if everything is turned down', () => {
    expect(isAudible(LOUD)).toBe(true);
    expect(isAudible({ ...LOUD, isMuted: true })).toBe(false);
    expect(isAudible({ ...LOUD, master: 0 })).toBe(false);
    expect(isAudible({ ...LOUD, music: 0, effects: 0, ambience: 0 })).toBe(false);
    expect(isAudible({ ...LOUD, music: 0, effects: 0 })).toBe(true);
  });
});

describe('a fader', () => {
  function fader(value: number) {
    const log: [string, number, number?][] = [];
    const param = {
      cancelScheduledValues: (time: number) => log.push(['cancel', time]),
      setValueAtTime: (to: number, time: number) => log.push(['set', to, time]),
      linearRampToValueAtTime: (to: number, time: number) => log.push(['ramp', to, time]),
    };
    return { log, fader: new Fader(param, value) };
  }

  it('moves evenly and can turn around on its way', () => {
    const { log, fader: music } = fader(0);
    music.move(1, 10, 2);
    expect([9, 10, 11, 12, 20].map((time) => music.at(time))).toEqual([0, 0, 0.5, 1, 1]);
    music.move(0, 11, 2);
    // It goes on from where it was, because a jump would click.
    expect([11, 12, 13].map((time) => music.at(time))).toEqual([0.5, 0.25, 0]);
    expect(log.slice(-3)).toEqual([
      ['cancel', 11],
      ['set', 0.5, 11],
      ['ramp', 0, 13],
    ]);
  });

  it('goes on undisturbed if it is asked for the same again', () => {
    const { log, fader: music } = fader(0);
    music.move(1, 0, 2);
    const before = log.length;
    for (const time of [0.1, 0.5, 1]) music.move(1, time, 2);
    expect(log).toHaveLength(before);
    expect(music.at(2)).toBe(1);
  });
});

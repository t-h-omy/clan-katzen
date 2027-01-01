import { describe, expect, it } from 'vitest';
import type { Season } from '../../src/game/core/clock.ts';
import { isNight } from '../../src/game/core/clock.ts';
import type { Hour, Light } from '../../src/game/presentation/world/light.ts';
import { Daylight, lightAt, litBy } from '../../src/game/presentation/world/light.ts';

const WHITE = 0xffffff;
const SEASONS: Season[] = ['newleaf', 'greenleaf', 'leaffall', 'leafbare'];
const DAY = Array.from({ length: 24 * 60 }, (_, minute) => minute);
const partsOf = (color: number) => [color >> 16, (color >> 8) & 255, color & 255] as const;
const brightness = (color: number) => {
  const [red, green, blue] = partsOf(color);
  return 0.3 * red + 0.59 * green + 0.11 * blue;
};

describe('the light of the day', () => {
  it('leaves every color alone from seven in the morning until the evening', () => {
    for (const season of SEASONS) {
      for (const hour of [7, 9, 12, 16, 16.4]) {
        expect(lightAt(hour * 60, season)).toEqual({
          land: WHITE,
          things: WHITE,
          life: WHITE,
          dark: 0,
          beams: 0,
        });
      }
    }
    expect(lightAt(18 * 60, 'greenleaf').land).toBe(WHITE);
  });

  it('is darkest at night, and nobody has to search for a cat then', () => {
    for (const season of SEASONS) {
      for (const minute of DAY) {
        const { land, things, life, dark } = lightAt(minute, season);
        const where = `${season} ${String(minute)}`;
        // The words over the world say when it is night, so the picture must not be later.
        if (isNight(minute)) expect(dark, where).toBe(1);
        expect(brightness(life), where).toBeGreaterThan(0.85 * 255);
        expect(brightness(things), where).toBeLessThanOrEqual(brightness(life));
        expect(brightness(land), where).toBeLessThanOrEqual(brightness(things));
        expect(brightness(land), where).toBeGreaterThan(0.4 * 255);
      }
    }
    const { land, life } = lightAt(0, 'newleaf');
    expect(brightness(life) / brightness(land)).toBeGreaterThan(1.8);
    // Moonlight is blue, the light of the evening is red.
    const [red, , blue] = partsOf(land);
    expect(blue).toBeGreaterThan(red * 1.5);
    const [warm, , cool] = partsOf(lightAt(19 * 60, 'newleaf').land);
    expect(warm).toBeGreaterThan(cool * 1.3);
    // What lies on the ground is found more easily than the ground itself.
    const { things } = lightAt(0, 'newleaf');
    expect(brightness(things) / brightness(land)).toBeGreaterThan(1.3);
    expect(lightAt(0, 'newleaf', { sun: 1, shade: 1 }).beams).toBe(0);
  });

  it('is cool before the sun comes, and then the morning is gold', () => {
    for (const season of SEASONS) {
      const tone = (hour: number) => partsOf(lightAt(hour * 60, season).land);
      for (const hour of [5.1, 5.4])
        expect(tone(hour)[2], String(hour)).toBeGreaterThan(tone(hour)[0]);
      for (const hour of [5.75, 6, 6.5]) {
        const [red, green, blue] = tone(hour);
        expect(red, String(hour)).toBeGreaterThan(green);
        expect(green, String(hour)).toBeGreaterThan(blue);
      }
    }
  });

  it('changes so slowly that no minute looks like a jump', () => {
    for (const season of SEASONS) {
      for (const minute of DAY) {
        const [now, next] = [lightAt(minute, season), lightAt((minute + 1) % DAY.length, season)];
        for (const layer of ['land', 'things', 'life'] as const) {
          const steps = partsOf(now[layer]).map((part, at) =>
            Math.abs(part - (partsOf(next[layer])[at] ?? 0)),
          );
          expect(Math.max(...steps), `${season} ${String(minute)} ${layer}`).toBeLessThan(6);
        }
      }
    }
  });

  it('brings the winter evening an hour and a half earlier', () => {
    for (const hour of [18.5, 19, 19.5, 20]) {
      expect(lightAt((hour - 1.5) * 60, 'leafbare')).toEqual(lightAt(hour * 60, 'leaffall'));
    }
    expect(lightAt(6 * 60, 'leafbare')).toEqual(lightAt(6 * 60, 'leaffall'));
  });

  it('colors what is drawn in it', () => {
    expect(litBy(0x336699, WHITE)).toBe(0x336699);
    expect(litBy(WHITE, 0x804020)).toBe(0x804020);
    expect(litBy(0x804020, 0)).toBe(0);
  });
});

describe('the light over time', () => {
  const hour = (changes: Partial<Hour> = {}): Hour => ({
    minuteOfDay: 22 * 60,
    season: 'newleaf',
    nowMs: 0,
    motion: true,
    isResting: false,
    isFeast: false,
    isSpeech: false,
    ...changes,
  });
  const MORNING = 6 * 60;
  const morning = lightAt(MORNING, 'newleaf');

  it('runs through the night while the player rests', () => {
    const light = new Daylight();
    light.at(hour({ isResting: true }));
    const asleep = { minuteOfDay: MORNING, isResting: true };
    const seen = Array.from({ length: 20 }, (_, at) =>
      light.at(hour({ ...asleep, nowMs: at * 100 })),
    );
    expect(seen[0]?.dark).toBe(1);
    expect(seen.at(-1)).toEqual(morning);
    // Night first, then the sky gets brighter without ever going back.
    const darkness = seen.map(({ dark }) => dark);
    expect([...darkness].sort((a, b) => b - a)).toEqual(darkness);
    expect(darkness.filter((dark) => dark === 1).length).toBeGreaterThan(3);
    expect(new Set(seen.map(({ land }) => land)).size).toBeGreaterThan(5);
  });

  it('runs through a nap of two hours as well', () => {
    const light = new Daylight();
    const dusk = { isResting: true, minuteOfDay: 18 * 60 };
    light.at(hour(dusk));
    const later = { ...dusk, minuteOfDay: 20 * 60 };
    const seen = [16, 400, 800, 1900].map((nowMs) => light.at(hour({ ...later, nowMs })).land);
    expect(new Set(seen).size).toBe(4);
    expect(seen.at(-1)).toBe(lightAt(20 * 60, 'newleaf').land);
  });

  it('jumps without motion, outside of a rest, and after a short time', () => {
    const jump = (before: Partial<Hour>, after: Partial<Hour>): Light => {
      const light = new Daylight();
      light.at(hour(before));
      return light.at(hour({ ...before, nowMs: 16, ...after }));
    };
    const asleep = { isResting: true };
    expect(jump({ ...asleep, motion: false }, { minuteOfDay: MORNING })).toEqual(morning);
    expect(jump({}, { minuteOfDay: MORNING })).toEqual(morning);
    const dusk = { ...asleep, minuteOfDay: 19 * 60 };
    expect(jump(dusk, { minuteOfDay: 19 * 60 + 3 })).toEqual(lightAt(19 * 60 + 3, 'newleaf'));
    // Whoever wakes up before the night is over sees the real time at once.
    const light = new Daylight();
    light.at(hour(asleep));
    light.at(hour({ ...asleep, minuteOfDay: MORNING, nowMs: 100 }));
    expect(light.at(hour({ minuteOfDay: MORNING, nowMs: 200 }))).toEqual(morning);
  });

  it('falls onto the high rock while the clan waits there, and dims the rest for the words', () => {
    const noon = { minuteOfDay: 12 * 60 };
    const waiting = { ...noon, isFeast: true };
    const first = new Daylight().at(hour(waiting));
    expect(first.beams).toBeGreaterThan(0.3);
    expect(first.land).toBe(WHITE);

    const light = new Daylight();
    light.at(hour(waiting));
    const speech = { ...waiting, isSpeech: true };
    const [begun, over] = [
      light.at(hour({ ...speech, nowMs: 200 })),
      light.at(hour({ ...speech, nowMs: 2000 })),
    ];
    expect(begun.land).toBeLessThan(WHITE);
    expect(brightness(over.land)).toBeLessThan(brightness(begun.land));
    expect(brightness(over.land)).toBeGreaterThan(0.7 * 255);
    expect(over.life).toBe(WHITE);
    expect(over.beams).toBeGreaterThan(first.beams);
    // It ends as softly as it has begun.
    const leaving = light.at(hour({ ...noon, nowMs: 2300 }));
    expect(leaving.beams).toBeGreaterThan(0);
    expect(light.at(hour({ ...noon, nowMs: 4000 }))).toMatchObject({ land: WHITE, beams: 0 });
  });

  it('waits for no change without motion, and no other talk dims anything', () => {
    const noon = { minuteOfDay: 12 * 60, motion: false };
    const still = new Daylight();
    still.at(hour(noon));
    const speech = { ...noon, isFeast: true, isSpeech: true };
    const begun = still.at(hour({ ...speech, nowMs: 16 }));
    expect(begun).toEqual(still.at(hour({ ...speech, nowMs: 5000 })));
    expect(begun.beams).toBeGreaterThan(0);
    expect(still.at(hour({ ...noon, nowMs: 5016 }))).toMatchObject({ land: WHITE, beams: 0 });

    const light = new Daylight();
    light.at(hour(noon));
    const talk = light.at(hour({ minuteOfDay: 12 * 60, isSpeech: true, nowMs: 3000 }));
    expect(talk).toMatchObject({ land: WHITE, beams: 0 });
  });
});

import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { SEASONS } from '../../src/game/core/clock.ts';
import type { PreyKind, Weather } from '../../src/game/core/state.ts';
import { PREY_KINDS, WEATHERS, ZONE_IDS } from '../../src/game/core/state.ts';
import { isAbout, preyWeight } from '../../src/game/world/species.ts';

/** GDD §6.4 in words of its own, so that a slip in the rules cannot hide here. */
const isDay = (hour: number) => hour >= 6 && hour < 20;
const isEvening = (hour: number) => hour >= 16 && hour < 23;
const isTwilight = (hour: number) => (hour >= 5 && hour < 10) || isEvening(hour);
const HOURS: Record<PreyKind, (hour: number, weather: Weather) => boolean> = {
  mouse: () => true,
  shrew: () => true,
  vole: isDay,
  squirrel: isDay,
  sparrow: isDay,
  thrush: isTwilight,
  rabbit: isTwilight,
  frog: (hour, weather) => weather === 'rain' || isEvening(hour),
};
const HALVED_IN_WINTER: readonly PreyKind[] = ['rabbit', 'thrush', 'sparrow', 'frog'];

describe('which animals are about', () => {
  it.each(PREY_KINDS)('%s: only where it lives, at its hours and as often as it should', (kind) => {
    const def = content.prey.find(({ id }) => id === kind);
    if (!def) throw new Error('unknown prey');
    const wrong: string[] = [];
    for (const zone of ZONE_IDS) {
      for (const season of SEASONS) {
        for (const weather of WEATHERS) {
          for (let minuteOfDay = 0; minuteOfDay < 1440; minuteOfDay += 30) {
            const isThere =
              def.habitats.includes(zone) &&
              HOURS[kind](minuteOfDay / 60, weather) &&
              !(kind === 'frog' && weather === 'snow');
            const isRare = season === 'leafbare' && HALVED_IN_WINTER.includes(kind);
            const expected = isThere ? (kind === 'mouse' ? 2 : 1) * (isRare ? 0.5 : 1) : 0;
            const outdoors = { season, weather, minuteOfDay };
            const weight = preyWeight(def, zone, outdoors, balance.spawns);
            if (weight !== expected) wrong.push(`${zone} ${season} ${weather} ${minuteOfDay}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('changes its hours exactly with the full hour', () => {
    const about = (window: Parameters<typeof isAbout>[0], minuteOfDay: number) =>
      isAbout(window, { minuteOfDay, weather: 'clear' });
    expect([359, 360, 1199, 1200].map((minute) => about('day', minute))).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect([299, 300, 599, 600, 959, 960, 1379, 1380].map((at) => about('twilight', at))).toEqual([
      false,
      true,
      true,
      false,
      false,
      true,
      true,
      false,
    ]);
  });
});

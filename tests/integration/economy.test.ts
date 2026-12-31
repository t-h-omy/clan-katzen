import { describe, expect, it } from 'vitest';
import type { DayRecord, Policy } from '../../scripts/sim/economy.ts';
import { CONTROLS, POLICIES, runEconomy } from '../../scripts/sim/economy.ts';
import { balance } from '../../src/game/balance/config.ts';

/**
 * A part of BAL-01 for every test run. `npm run sim` covers twenty seeds. The
 * simulation itself stops on a wrong account, a second meal or an illegal state.
 */
const policy = (id: string): Policy => {
  const found = [...POLICIES, ...CONTROLS].find((entry) => entry.id === id);
  if (!found) throw new Error(`no policy ${id}`);
  return found;
};
const fedInTenDays = (days: readonly DayRecord[]) =>
  days
    .slice(9)
    .map((_, from) => days.slice(from, from + 10).reduce((sum, { fed }) => sum + fed, 0));

describe('BAL-01 food over eighty days', () => {
  it.each([...POLICIES.map(({ id }) => id), 'injuries'])('keeps every account right: %s', (id) => {
    for (const seed of [1, 2]) {
      const days = runEconomy(policy(id), seed);
      expect(days.map(({ day }) => day)).toEqual(Array.from({ length: 80 }, (_, at) => at + 1));
      days.forEach((day, index) => {
        const before = days[index - 1];
        const { opening, incoming, eaten, spoiled, closing, direct } = day;
        const received = Object.values(incoming).reduce((sum, portions) => sum + portions, 0);
        expect(opening).toBe(before?.closing ?? 20);
        expect(closing).toBe(opening + received - eaten.clan - eaten.player - spoiled.pile);
        expect(day.fed).toBe(eaten.clan + direct.clan);
        expect(day.fed + day.hungry.length).toBe(16);
        expect(closing).toBeGreaterThanOrEqual(0);
        expect(closing).toBeLessThanOrEqual(balance.food.pileCapacity);
        expect(day.granted + day.denied).toBe(2);
      });
      const crises = days.filter(({ emergency }) => emergency).map(({ day }) => day);
      for (const [index, day] of crises.entries()) {
        const last = crises[index - 1];
        if (last !== undefined) expect(day - last).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('gives the same days for the same seed and others for another', () => {
    const first = runEconomy(policy('standard'), 7, 30);
    expect(runEconomy(policy('standard'), 7, 30)).toEqual(first);
    expect(runEconomy(policy('standard'), 8, 30)).not.toEqual(first);
  });

  it('feeds everybody under a clear sky with the expected deliveries', () => {
    const days = runEconomy(policy('clearSky'), 1);
    expect(Math.min(...fedInTenDays(days))).toBe(160);
    for (const { refused, offered, incoming } of days) {
      expect(refused).toBe(0);
      expect(incoming.player).toBe(offered);
    }
    expect(days.some(({ emergency }) => emergency)).toBe(false);
  });

  it('misses a wounded hunter for one day, until the healer has treated it', () => {
    const hurt = runEconomy(policy('injuries'), 1, 20);
    const well = runEconomy(policy('standard'), 1, 20);
    const lost = hurt.map(({ incoming }, at) => (well[at]?.incoming.npc ?? 0) - incoming.npc);
    const wounded = hurt.flatMap((day) => (day.hurt === undefined ? [] : [day.day]));
    expect(wounded).toEqual([4, 8, 12, 16, 20]);
    const short = lost.flatMap((portions, at) => (portions > 0 ? [at + 1] : []));
    expect(short).toEqual([5, 9, 13, 17]);
  });

  it('recovers from three idle days with ten and eleven portions', () => {
    // GDD_REVIEW: three days cost fifteen portions, five a day would only hold that level.
    const days = runEconomy(policy('recovery'), 1, 6);
    expect(days.slice(0, 5).map(({ evening }) => evening)).toEqual([15, 10, 5, 10, 16]);
  });

  it('never lets a passive player end the clan', () => {
    const days = runEconomy(policy('passive'), 3);
    expect(days.some(({ emergency }) => emergency)).toBe(true);
    expect(days.every(({ incoming }) => incoming.player === 0)).toBe(true);
    // Shortages hit everybody in turn, so all cats keep the strength to hunt.
    expect(days.every(({ nourishment }) => !Object.values(nourishment).includes(0))).toBe(true);
    expect(Math.min(...fedInTenDays(days))).toBeGreaterThan(100);
  });
});

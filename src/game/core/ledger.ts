import type { DailyLedger, DailyReport, PreyItem, ScheduleState } from './state.ts';
import { PREY_SOURCES } from './state.ts';

export const portionsOf = (items: readonly PreyItem[]): number =>
  items.reduce((sum, { remainingPortions }) => sum + remainingPortions, 0);

type Account = Pick<DailyLedger, 'opening' | 'incoming' | 'eaten' | 'spoiled'>;

/** Everything that reached the pile on this day. */
export const incomingOf = ({ incoming }: Pick<Account, 'incoming'>): number =>
  PREY_SOURCES.reduce((sum, source) => sum + incoming[source], 0);

/** What the pile must hold by its account. Differs only if portions were lost or invented. */
export const balanceOf = (account: Account): number =>
  account.opening +
  incomingOf(account) -
  account.eaten.clan -
  account.eaten.player -
  account.spoiled.pile;

export const openLedger = (opening: number, reputation: number): DailyLedger => ({
  opening,
  incoming: { player: 0, npc: 0, companion: 0, grant: 0, event: 0 },
  eaten: { clan: 0, player: 0 },
  direct: { clan: 0, player: 0 },
  spoiled: { pile: 0, bag: 0, ground: 0 },
  refused: 0,
  reputation,
  breach: false,
  helped: 0,
});

/** Books on the account of the running day. */
export const book = (
  schedule: Readonly<ScheduleState>,
  change: (daily: DailyLedger) => Partial<DailyLedger>,
): ScheduleState => ({ ...schedule, daily: { ...schedule.daily, ...change(schedule.daily) } });

/** The finished account of a day, with the reputation and the cats fed by its end. */
export function closeLedger(
  daily: DailyLedger,
  { day, cats, fed, reputation }: { day: number; cats: number; fed: number; reputation: number },
): DailyReport {
  const { opening, incoming, eaten, direct, spoiled, refused } = daily;
  return {
    day,
    opening,
    incoming,
    eaten,
    direct,
    spoiled,
    refused,
    closing: balanceOf(daily),
    cats,
    fed,
    reputationChange: reputation - daily.reputation,
  };
}

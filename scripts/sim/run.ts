import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { balance } from '../../src/game/balance/config.ts';
import { SEASONS } from '../../src/game/core/clock.ts';
import type { DayRecord, Policy } from './economy.ts';
import { CONTROLS, POLICIES, runEconomy } from './economy.ts';

/**
 * BAL-01 for food: 20 seeds over 80 days for each of the five policies, 8,000
 * daily records, and the same for the control questions. Prints totals and
 * targets and writes every day with all meals to a file. Stops with an error if
 * portions appear, vanish or are booked twice. A missed target is a finding for
 * tuning and does not fail the run.
 * Usage: npm run sim [-- folder]
 */
const folder = process.argv[2] ?? 'test-results/sim';
const SEEDS = 20;
const DAYS = 80;
const WINDOW = 10;
/** GDD §6.7 calls this the normal stock of the pile. */
const NORMAL_STOCK = 24;

const started = performance.now();
const runs = new Map<string, DayRecord[][]>();
const lines: string[] = [];
const simulate = (policy: Policy) => {
  const bySeed = Array.from({ length: SEEDS }, (_, index) => runEconomy(policy, index + 1, DAYS));
  bySeed.forEach((days, index) => {
    for (const day of days) {
      lines.push(JSON.stringify({ policy: policy.id, seed: index + 1, ...day }));
    }
  });
  runs.set(policy.id, bySeed);
};
for (const policy of [...POLICIES, ...CONTROLS]) simulate(policy);
mkdirSync(folder, { recursive: true });
const file = join(folder, 'economy.jsonl');
writeFileSync(file, `${lines.join('\n')}\n`);

const of = (id: string) => runs.get(id) ?? [];
const total = (days: readonly DayRecord[], value: (day: DayRecord) => number) =>
  days.reduce((sum, day) => sum + value(day), 0);
const perDay = (days: readonly DayRecord[], value: (day: DayRecord) => number) =>
  (total(days, value) / days.length).toFixed(1);
const middle = (values: readonly number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const shareOf = (days: readonly DayRecord[], isMet: (day: DayRecord) => boolean) =>
  ((100 * days.filter(isMet).length) / days.length).toFixed(1);
const fedShare = (days: readonly DayRecord[]) =>
  (100 * total(days, ({ fed }) => fed)) / total(days, ({ cats }) => cats);
/** Meals in every ten days in a row that `counts` admits as a whole. */
const windows = (days: readonly DayRecord[], counts: (day: DayRecord) => boolean = () => true) =>
  days.flatMap((_, from) => {
    const part = days.slice(from, from + WINDOW);
    return part.length === WINDOW && part.every(counts) ? [total(part, ({ fed }) => fed)] : [];
  });
const table = (rows: readonly (readonly string[])[]) => {
  const widths = (rows[0] ?? []).map((_, column) =>
    Math.max(...rows.map((row) => (row[column] ?? '').length)),
  );
  for (const row of rows) {
    console.log(
      row
        .map((cell, column) =>
          column === 0 ? cell.padEnd(widths[column] ?? 0) : cell.padStart(widths[column] ?? 0),
        )
        .join('  '),
    );
  }
};

console.log(
  `${lines.length} daily records in ${((performance.now() - started) / 1000).toFixed(1)} s`,
);
console.log(`Written to ${file}\n`);

console.log('Portions per day, all seeds');
table([
  ['policy', 'offered', 'refused', 'hunters', 'emergency', 'clan', 'player', 'spoiled'],
  ...[...runs].map(([id, bySeed]) => {
    const days = bySeed.flat();
    return [
      id,
      perDay(days, ({ offered }) => offered),
      perDay(days, ({ offered, incoming }) => offered - incoming.player),
      perDay(days, ({ incoming }) => incoming.npc),
      perDay(days, ({ incoming }) => incoming.grant),
      perDay(days, ({ eaten }) => eaten.clan),
      perDay(days, ({ eaten }) => eaten.player),
      perDay(days, ({ spoiled }) => spoiled.pile + spoiled.ground),
    ];
  }),
]);

console.log('\nSupply, all seeds');
table([
  [
    'policy',
    'fed %',
    ...SEASONS.map((season) => `${season} %`),
    'worst 10 days',
    'own meals refused',
    'crises/run',
    'weak days/run',
  ],
  ...[...runs].map(([id, bySeed]) => {
    const days = bySeed.flat();
    return [
      id,
      fedShare(days).toFixed(1),
      ...SEASONS.map((season) => fedShare(days.filter((day) => day.season === season)).toFixed(1)),
      `${Math.min(...bySeed.flatMap((run) => windows(run)))}/160`,
      String(total(days, ({ denied }) => denied)),
      (total(days, ({ emergency }) => Number(emergency)) / SEEDS).toFixed(1),
      (
        days.filter(({ nourishment }) => Object.values(nourishment).includes(0)).length / SEEDS
      ).toFixed(1),
    ];
  }),
]);

const { lowStock, emergencyStock } = balance.food;
console.log('\nPile at 20:00 and hints that supplies run low, all seeds');
table([
  [
    'policy',
    'min/mid/max',
    `<= ${emergencyStock} %`,
    `< ${lowStock} %`,
    `>= ${NORMAL_STOCK} %`,
    'days with a hint %',
  ],
  ...[...runs].map(([id, bySeed]) => {
    const days = bySeed.flat();
    const evenings = days.map(({ evening }) => evening);
    return [
      id,
      `${Math.min(...evenings)}/${middle(evenings)}/${Math.max(...evenings)}`,
      shareOf(days, ({ evening }) => evening <= emergencyStock),
      shareOf(days, ({ evening }) => evening < lowStock),
      shareOf(days, ({ evening }) => evening >= NORMAL_STOCK),
      shareOf(days, ({ hints }) => hints > 0),
    ];
  }),
]);

/** Seeds that miss a target are named, never averaged away. */
const check = (name: string, id: string, isMet: (run: DayRecord[]) => boolean) => {
  const missed = of(id).flatMap((run, index) => (isMet(run) ? [] : [index + 1]));
  console.log(
    missed.length === 0
      ? `met     ${name}`
      : `MISSED  ${name} (seeds ${missed.join(', ')} of ${SEEDS})`,
  );
};
const enough = (run: DayRecord[], season?: DayRecord['season']) =>
  windows(run, (day) => season === undefined || day.season === season).every((fed) => fed >= 144);
console.log('\nTargets');
check('clear spring: 144 of 160 meals in any ten days', 'clearSky', (run) =>
  enough(run, 'newleaf'),
);
check('clear winter: 144 of 160 meals in any ten days', 'clearSky', (run) =>
  enough(run, 'leafbare'),
);
check('clear sky: nothing is ever refused by a full pile', 'clearSky', (run) =>
  run.every(({ offered, incoming, refused }) => offered === incoming.player && refused === 0),
);
check(
  'three idle days leave 5 portions, 10 and 11 bring back 16',
  'recovery',
  (run) => run[2]?.evening === 5 && (run[4]?.evening ?? 0) >= 16,
);
for (const id of ['standard', 'strong', 'absences', 'injuries', 'rainAndSnow']) {
  check(`${id}: 144 of 160 meals in any ten days`, id, (run) => enough(run));
}
check('late help: everybody eats again within ten days', 'lateHelp', (run) =>
  run.slice(50).every(({ fed, cats }) => fed === cats),
);
check('no cat is ever too weak to hunt, even without any help', 'passive', (run) =>
  run.every(({ nourishment }) => !Object.values(nourishment).includes(0)),
);

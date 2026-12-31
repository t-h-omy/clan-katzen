import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { balance } from '../../src/game/balance/config.ts';
import { content } from '../../src/game/content/index.ts';
import { ENEMY_KINDS } from '../../src/game/core/balance.ts';
import { SEASONS } from '../../src/game/core/clock.ts';
import { DIFFICULTIES, WEATHERS } from '../../src/game/core/state.ts';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const catalog = read('docs/design/CONTENT_SPECIFICATION.md');
const design = read('docs/design/GDD.md');

const row = (source: string, id: string, columns: number) => {
  for (const line of source.split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim());
    if (cells[1] === id && cells.length === columns + 2) return cells.slice(2, -1);
  }
  throw new Error(`No table row ${id}`);
};
const numbers = (text = '') =>
  text
    .replaceAll('−', '-')
    .replaceAll(',', '.')
    .match(/-?\d+(\.\d+)?/g)
    ?.map(Number) ?? [];

describe('balance matches the documents', () => {
  it.each(SEASONS)('season %s', (id) => {
    const [, spawn, portions, weights] = row(catalog, id, 5);
    const season = balance.seasons[id];
    expect([season.spawn]).toEqual(numbers(spawn));
    expect([season.afternoonPortions]).toEqual(numbers(portions));
    expect(WEATHERS.map((kind) => season.weather[kind])).toEqual(numbers(weights));
  });

  it.each(DIFFICULTIES)('profile %s', (id) => {
    const profile = balance.profiles[id];
    expect([
      profile.damage,
      profile.alert,
      profile.hunger,
      profile.npcPortions,
      profile.markerDecay,
      profile.telegraph,
      profile.dodgeImmunityMs,
    ]).toEqual(row(catalog, id, 8).flatMap(numbers));
  });

  it.each(ENEMY_KINDS)('enemy %s', (id) => {
    const [hp, damage, timing, speed] = row(catalog, id, 6);
    const enemy = balance.enemies[id];
    expect([enemy.hp]).toEqual(numbers(hp));
    expect([enemy.damage, enemy.specialDamage].filter((value) => value !== undefined)).toEqual(
      numbers(damage),
    );
    expect([enemy.windupMs / 1000, enemy.recoveryMs / 1000]).toEqual(numbers(timing));
    expect([enemy.speed]).toEqual(numbers(speed));
  });

  it.each(content.prey)('species $id', (def) => {
    const [name, portions, radius, speed, habitat = '', activity = ''] = row(design, def.id, 7);
    expect(content.texts[def.labelKey]).toBe(name);
    expect([def.portions, def.radius, def.fleeSpeed]).toEqual(
      [portions, radius, speed].flatMap(numbers),
    );
    const zones = habitat.split(', ').map((zone) => zone.replace(' (eigene Seite)', ''));
    // GDD §6.4 names the shrew as the fallback at the river as well.
    if (def.id === 'shrew') zones.push('River');
    expect([...def.habitats].sort()).toEqual(zones.map((zone) => zone.toLowerCase()).sort());
    const windows = {
      'alle Tageszeiten': 'always',
      Tag: 'day',
      'Morgen/Abend': 'twilight',
      'Regen/Abend': 'rainOrEvening',
    } as const;
    expect(def.window).toBe(windows[activity as keyof typeof windows]);
  });

  it.each(content.zones)('zone $id', ({ id, width, height, labelKey }) => {
    const [name, size] = row(design, id, 5);
    expect(content.texts[labelKey]).toBe(name);
    expect([width, height]).toEqual(numbers(size));
  });

  const { movement, needs, hunt, spawns, food, progress, borders, assists, weather } = balance;
  const { pounce, scent } = hunt;
  const de = (value: number, digits = 0) => value.toFixed(digits).replace('.', ',');
  it.each([
    `Gehen ${de(movement.walk, 1)}; Sprint ${de(movement.sprint, 1)}; Schleichen ${de(movement.crouch, 1)}; erschöpft ${de(movement.exhausted, 1)}`,
    `−${de(movement.perPiece * 100)} % Geschwindigkeit bis max −${de(movement.maxCarryPenalty * 100)} %`,
    `Kollisionsradius ${de(movement.radius, 2)}`,
    `Deadzone ${de(movement.deadzone, 2)}`,
    `Reichweite ${de(movement.interactionRange, 2)} Tiles`,
    `Sprint −${de(needs.sprintPerSecond)}/s, Dodge −${de(needs.dodgeCost)}, Angriff −${de(needs.strikeCost)}, Jagdsprung −${de(needs.pounceCost)}; Regeneration +${de(needs.staminaRegen)}/s nach ${de(needs.regenDelayMs / 1000, 1)} s`,
    `wach ${de(needs.energyAwake).replace('-', '−')}/Spielstunde, Schlaf +${de(needs.energyAsleep)}/h; Nickerchen +${de(needs.napEnergy)}`,
    `Hunger ≥${de(needs.campHpHunger)} und Energie ≥${de(needs.campHpEnergy)} passive HP +${de(needs.campHp)}`,
    `1 Portion +${de(needs.hungerPerPortion)} Hunger`,
    `alertRate = ${de(hunt.alertRate)} *`,
    `idle ${hunt.movement.idle} / crouch ${hunt.movement.crouch} / walk 1.0 / sprint ${hunt.movement.sprint}`,
    `ohne Bedingung −${de(hunt.alertDecay)}/s`,
    `Basisreichweite ${de(pounce.range, 1)} Tiles, Breite ${de(pounce.width, 1)} Tiles, ${pounce.windupMs} ms Vorbereitung, ${pounce.leapMs} ms Sprung, ${pounce.recoveryMs} ms Recovery`,
    `Zielkegel ±${pounce.coneDegrees}° sichtbare Beute leicht anvisieren (max ${pounce.correctionDegrees}° Korrektur`,
    `maximal ${scent.activeMs / 1000} s, erneute Aktivierung nach ${de(scent.cooldownMs / 1000, 1)} s Cooldown; kein Zwangsstillstand, Bewegung ×${de(movement.scent, 2)}`,
    `alle ${spawns.attemptMs / 1000} realen Simsekunden, Erfolgswahrscheinlichkeit ${de(spawns.attemptChance, 1)}`,
    `−${de(-spawns.perCatch, 3)} pro Spielerfang, −${de(-spawns.perNpcPortion, 3)} pro NPC-Beuteportion, min ${de(spawns.populationMin, 2)}`,
    `Maus Gewicht ${de(spawns.mouseWeight, 1)}`,
    `täglich 06:00 +${de(spawns.recoveryPerDay, 2)} bis max ${de(spawns.populationMax, 1)}`,
    `Haufen zu Tagesbeginn ≤${food.emergencyStock} und mindestens ${food.emergencyCats} NPCs Versorgung ≤${food.emergencyNourishment}`,
    `am Tagesende mindestens ${food.emergencyMissed} NPCs unversorgt`,
    `einmal pro ${food.emergencyEveryDays} Tage eine zusätzliche Notjagd um 09:30: +${food.emergencyPortions} Portionen`,
    `einmal pro ${food.ration.everyDays} Tage eine Notration +${food.ration.hunger} Hunger aus separater Reserve`,
    `nur HP <${food.ration.belowHp} oder Hunger <${food.ration.belowHunger}`,
    `Kapazität ${food.pileCapacity} Portionen`,
    `mit ${food.morningPortions.reduce((sum, share) => sum + share, 0)} + ${food.afternoonPortions} = 13 Portionen`,
    `kumulativ ${progress.xpLevels.join('/')}`,
    `Maximal ${progress.xpPerDay} XP`,
    `FlussClan +${borders.relations.river}, WindClan +${borders.relations.wind}, SchattenClan −${-borders.relations.shadow}`,
    `Warnrate zusätzlich ×${de(assists.hunt.alert, 2)}, Zielkorrektur ${assists.hunt.aimDegrees}°, Sprungreichweite +${de(assists.hunt.range, 2)}`,
    `Regen: Markerabbau ×${de(weather.rain.markerDecay, 1)}, Geruchsdauer ×${de(weather.rain.trail, 2)}, Beute-Respawn ×${de(weather.rain.spawn, 1)}`,
    `Schnee: Respawn ×${de(weather.snow.spawn, 2)}, Hungerdrain wach +${de(weather.snow.awakeHunger, 1)}/h, Markerabbau ×${de(weather.snow.markerDecay, 1)}`,
  ])('GDD says "%s"', (phrase) => {
    expect(design).toContain(phrase);
  });
});

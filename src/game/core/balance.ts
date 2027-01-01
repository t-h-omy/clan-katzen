import type { Season } from './clock.ts';
import type { Difficulty, Injury, Weather } from './state.ts';

export const ENEMY_KINDS = ['spar', 'trespasser', 'veteran', 'stray', 'fox', 'badger'] as const;
export type EnemyKind = (typeof ENEMY_KINDS)[number];

export interface SeasonBalance {
  spawn: number;
  afternoonPortions: number;
  weather: Record<Weather, number>;
}
export interface WeatherBalance {
  markerDecay: number;
  trail: number;
  spawn: number;
  scentRadius: number;
  morningPortions: number;
  awakeHunger: number;
}
export interface ProfileBalance {
  damage: number;
  alert: number;
  hunger: number;
  npcPortions: number;
  markerDecay: number;
  telegraph: number;
  dodgeImmunityMs: number;
}
export interface EnemyBalance {
  hp: number;
  damage: number;
  specialDamage?: number;
  windupMs: number;
  recoveryMs: number;
  speed: number;
}

/** Tiles, seconds, points per hour or milliseconds as the name says. */
export interface Balance {
  /** Rises whenever released values change. */
  version: number;
  seasons: Record<Season, SeasonBalance>;
  weather: Record<Weather, WeatherBalance> & { clearDays: number; rerollChance: number };
  profiles: Record<Difficulty, ProfileBalance>;
  assists: {
    hunt: { alert: number; aimDegrees: number; range: number };
    combat: { telegraph: number; dodgeCost: number; dodgeImmunityMs: number };
  };
  movement: {
    walk: number;
    sprint: number;
    crouch: number;
    exhausted: number;
    perPiece: number;
    maxCarryPenalty: number;
    injury: Record<Injury, number>;
    shallowWater: number;
    scent: number;
    attack: number;
    radius: number;
    deadzone: number;
    /** Pace of cats that are at home. */
    stroll: number;
    interactionRange: number;
    discoveryRange: number;
  };
  companions: {
    near: number;
    far: number;
    hurry: number;
    warpFrom: number;
    warpAfterMs: number;
    warpDistance: number;
    repathMs: number;
  };
  needs: {
    maxHp: number;
    maxStamina: number;
    staminaPerCombatLevel: number;
    startHunger: number;
    startEnergy: number;
    hungerAwake: number;
    hungerAsleep: number;
    hungerPerPortion: number;
    energyAwake: number;
    energyAsleep: number;
    napHours: number;
    napEnergy: number;
    tutorialMinHunger: number;
    vigilMinHunger: number;
    vigilMinEnergy: number;
    sprintPerSecond: number;
    dodgeCost: number;
    strikeCost: number;
    pounceCost: number;
    staminaRegen: number;
    regenDelayMs: number;
    tiredEnergy: number;
    tiredRegen: number;
    starvingHp: number;
    campHp: number;
    campHpHunger: number;
    campHpEnergy: number;
    hungerWarnings: readonly number[];
    energyWarnings: readonly number[];
    drinkMs: number;
    drinkStamina: number;
    drinkCooldownMs: number;
    sleepHp: number;
  };
  hunt: {
    alertRate: number;
    movement: { idle: number; crouch: number; walk: number; sprint: number };
    cover: number;
    wind: { toward: number; away: number; across: number };
    distance: { offset: number; min: number; max: number };
    alertDecay: number;
    thresholds: { alert: number; prepare: number; flee: number };
    checkMs: number;
    escapeDelayMs: number;
    instantFlight: number;
    maxFlightMs: number;
    alertPerLevel: number;
    /** Share of its radius in which an animal hears a sprint that it cannot see. */
    hearing: number;
    /** How an animal goes about while nothing disturbs it. */
    calm: { pace: number; forageMs: number };
    /** What a lesson makes easier: suspicion, and the distance at which its prey appears. */
    lesson: { alert: number; distance: number };
    pounce: {
      range: number;
      /** A jump without prey in sight. */
      freeRange: number;
      rangePerLevel: number;
      width: number;
      windupMs: number;
      leapMs: number;
      recoveryMs: number;
      coneDegrees: number;
      correctionDegrees: number;
    };
    scent: {
      activeMs: number;
      cooldownMs: number;
      radius: number;
      radiusPerLevel: number;
      trailMs: number;
    };
  };
  spawns: {
    firstFill: number;
    refill: number;
    refillCooldownMs: number;
    attemptMs: number;
    attemptChance: number;
    mouseWeight: number;
    /** For species that become rare in the season of bare leaves. */
    winterWeight: number;
    populationMin: number;
    populationMax: number;
    perCatch: number;
    perNpcPortion: number;
    recoveryPerDay: number;
    respawnDistance: number;
    respawnDelayMs: number;
  };
  food: {
    preySlots: number;
    herbSlots: number;
    pileCapacity: number;
    start: { mouse: number; squirrel: number };
    bands: readonly number[];
    /** One hunter each. The afternoon belongs to a single hunter. */
    morningPortions: readonly number[];
    afternoonPortions: number;
    tutorial: { morningPortions: readonly number[]; afternoonPortions: number };
    spoilDays: number;
    startNourishment: number;
    maxNourishment: number;
    /** Below this stock after the evening meal, or below this forecast, the clan asks for help. */
    lowStock: number;
    lowForecast: number;
    /** Reputation lost for eating before cats in need. */
    breachReputation: number;
    emergencyPortions: number;
    emergencyEveryDays: number;
    /** Hungry cats of the day before, or this stock with this many poorly fed cats. */
    emergencyMissed: number;
    emergencyStock: number;
    emergencyCats: number;
    emergencyNourishment: number;
    ration: { hunger: number; everyDays: number; belowHp: number; belowHunger: number };
  };
  herbs: {
    startStock: number;
    maxStock: number;
    /** The healer gathers alone only up to this stock. */
    healerStock: number;
    regrowDays: number;
    winterChance: number;
  };
  progress: {
    xpLevels: readonly number[];
    xpPerDay: number;
    xpFromCatch: number;
    xpFromSpecies: number;
    startReputation: number;
    reputationTiers: readonly number[];
    startBond: number;
    /** Those who stand closer from the first day on. */
    closeBonds: { mentor: number; leader: number; healer: number };
    bondTiers: readonly number[];
    bondPerDay: number;
    bondFromTalk: number;
    bondFromHelp: number;
    reputationFromHelp: number;
    helpPerDay: number;
  };
  borders: {
    startFreshness: number;
    decayPerHour: number;
    weak: number;
    critical: number;
    markMs: number;
    xpBelow: number;
    relations: { river: number; wind: number; shadow: number };
  };
  enemies: Record<EnemyKind, EnemyBalance>;
}

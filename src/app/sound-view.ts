import { isNight } from '../game/core/clock.ts';
import type { DomainFact } from '../game/core/commands.ts';
import type { ContentPack } from '../game/core/content.ts';
import type { Id } from '../game/core/ids.ts';
import { offsetOf } from '../game/core/ids.ts';
import type { Ambience, Cue, Music, Signal, SoundFrame, Sounding } from '../game/core/sound.ts';
import type { SceneFrame } from '../game/core/stage.ts';
import type { GameState, Vec2 } from '../game/core/state.ts';
import { waterNear } from '../game/world/grid.ts';
import type { World } from '../game/world/world.ts';
import type { Panel, PlayView, WakeReport } from '../ui/game/port.ts';

/** Menus lie in the forest. */
export const MENU_SOUND: SoundFrame = {
  music: 'forest',
  ambience: { wind: 0.8 },
  caller: 'bird',
  hush: undefined,
  cues: [],
};

const HOUR = 60;
/** The light changes slowly, and with it the voices of the forest. */
const BIRDS = { from: 5 * HOUR, to: 20 * HOUR };
const OWLS = { from: 21 * HOUR, to: 5 * HOUR };
const CRICKETS = { dusk: 19 * HOUR, dawn: 4 * HOUR, fade: 1.5 * HOUR };
/** So far somebody hears what happens, in tiles. */
const [WATER_REACH, EAR_REACH] = [8, 11];
/** Nothing closer than this is any louder. */
const CLOSE = 2;
/**
 * Little melodies come one after another, and the first ones say most. Each has so many ms
 * until the next one begins. A night passes in no time, but not between two sounds.
 */
const TUNES: readonly (readonly [tune: Signal, ms: number])[] = [
  ['evening', 1700],
  ['morning', 1200],
  ['caught', 450],
  ['done', 1200],
  ['quest', 450],
  ['met', 450],
  ['bond', 450],
  ['award', 450],
  ['warning', 450],
];
/** One of these is enough for the same moment. */
const STORY: readonly Cue[] = ['done', 'quest', 'met'];
/** A piece lands on the pile about this long after it has left. */
const GLIDE_MS = 300;

const isWithin = (minute: number, { from, to }: { from: number; to: number }) =>
  from < to ? minute >= from && minute < to : minute >= from || minute < to;
/** From 1 right here to 0 where nobody hears it any more. */
const fade = (distance: number, reach: number) =>
  Math.min(1, Math.max(0, (reach - distance) / (reach - CLOSE)));
const between = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Equal sounds at one moment are one sound, as loud as the loudest of them. */
function merged(cues: readonly Sounding[]): Sounding[] {
  const loudest = new Map<string, Sounding>();
  for (const sounding of cues) {
    const { cue, delayMs = 0, gain = 1 } = sounding;
    const key = `${cue}/${String(delayMs)}`;
    const other = loudest.get(key);
    if (gain > (other ? (other.gain ?? 1) : 0)) loudest.set(key, sounding);
  }
  return [...loudest.values()];
}
/** What the report after a rest says. Everything else from these hours is over. */
const fromRest = ({ newDay, lesson, hunger }: WakeReport): Sounding[] => [
  { cue: 'evening' },
  ...(newDay ? [{ cue: 'morning' as const }] : []),
  ...(lesson === undefined ? [] : [{ cue: 'done' as const }]),
  ...(hunger ? [{ cue: 'warning' as const }] : []),
];

export interface Heard {
  state: Readonly<GameState>;
  scene: Pick<SceneFrame, 'nowMs' | 'cats' | 'prey' | 'effects'>;
  view: Pick<PlayView, 'talk' | 'note' | 'wake'>;
  /** From the lowest to the one on top. */
  panels: readonly Panel[];
  /** The last achievement that the screen has shown, or shows right now. */
  award: Id | undefined;
  /** The clan celebrates. */
  isFestive: boolean;
  isDead: boolean;
}
export interface SoundView {
  /** Remembers what the simulation has just done until the next moment. */
  hear: (facts: readonly DomainFact[]) => void;
  /** Everything that is to be heard at this moment. */
  show: (moment: Heard) => SoundFrame;
}

/** Turns what happens and what can be seen into what can be heard. */
export function createSoundView({
  world,
  content,
}: {
  world: Pick<World, 'grids'>;
  content: Pick<ContentPack, 'npcs'>;
}): SoundView {
  const roles = new Map(content.npcs.map(({ id, role }) => [id, role]));

  let facts: DomainFact[] = [];
  let was: Heard | undefined;
  let lastEffect = 0;
  let notices = new Map<Id, number>();
  let tuneFromMs = -Infinity;
  let water: { tile: string; level: number } | undefined;

  /** Kits have high voices, and no two cats sound quite the same. */
  const voiceOf = (npc: Id) => (roles.get(npc) === 'kit' ? 1.35 : 0.9) + offsetOf(npc, 100) / 500;

  const musicOf = ({ state, view, panels, isFestive, isDead }: Heard): Music | undefined => {
    if (isDead) return undefined;
    if (isFestive) return 'ceremony';
    const isAsleep = panels.includes('rest') && view.wake?.newDay === true;
    if (isAsleep || isNight(state.minuteOfDay)) return 'night';
    return state.player.pos.zone === 'camp' ? 'camp' : 'forest';
  };
  const waterAt = ({ zone, x, y }: GameState['player']['pos']): number => {
    const tile = [zone, Math.floor(x), Math.floor(y)].join();
    if (water?.tile !== tile) {
      const nearest = waterNear(world.grids[zone], { x, y }, WATER_REACH);
      const level = nearest ? fade(between(nearest, { x, y }), WATER_REACH) ** 2 : 0;
      water = { tile, level };
    }
    return water.level;
  };
  const cricketsAt = ({ minuteOfDay, season }: GameState): number => {
    if (season === 'leafbare') return 0;
    const { dusk, dawn, fade: length } = CRICKETS;
    const sinceDusk = (minuteOfDay - dusk) / length;
    const beforeDay = (dawn + length - minuteOfDay) / length;
    return Math.min(1, Math.max(0, sinceDusk, beforeDay));
  };
  const ambienceOf = ({ state }: Heard): Partial<Record<Ambience, number>> => {
    const isCamp = state.player.pos.zone === 'camp';
    return {
      wind: isCamp ? 0.55 : 1,
      crickets: cricketsAt(state) * (isCamp ? 0.7 : 1),
      water: waterAt(state.player.pos),
    };
  };
  const callerOf = ({ state: { minuteOfDay } }: Heard): SoundFrame['caller'] => {
    if (isWithin(minuteOfDay, BIRDS)) return 'bird';
    return isWithin(minuteOfDay, OWLS) ? 'owl' : undefined;
  };
  const hushOf = ({ state, panels, isFestive }: Heard): SoundFrame['hush'] => {
    // Whoever turns the volume wants to hear it, and nothing covers a ceremony.
    if (panels.at(-1) === 'settings' || isFestive) return undefined;
    if (panels.length > 0) return 'panel';
    return state.player.gait === 'crouch' ? 'sneak' : undefined;
  };

  /** What only the facts tell. */
  const fromFacts = ({ state }: Heard): Sounding[] =>
    facts.flatMap(({ type, payload }): Sounding[] => {
      switch (type) {
        case 'questChanged':
          if (payload.status === 'active') return [{ cue: 'quest' }];
          return payload.status === 'completed' ? [{ cue: 'done' }] : [];
        case 'objectiveMet':
          return [{ cue: 'met' }];
        case 'needWarning':
        case 'supplyLow':
          return [{ cue: 'warning' }];
        case 'scentChanged':
          return [{ cue: payload.on ? 'smell' : 'smellOff' }];
        case 'consumed':
        case 'rationTaken':
          return [{ cue: 'eat' }];
        case 'fed': {
          const cat = state.npcs[payload.npc]?.pos;
          const { pos } = state.player;
          if (cat?.zone !== pos.zone) return [];
          return [{ cue: 'eat', gain: 0.6 * fade(between(cat, pos), EAR_REACH) }];
        }
        case 'preyCollected':
        case 'preyDropped':
        case 'handedOver':
        case 'preyDeposited':
          return [{ cue: 'rustle' }];
        case 'herbPicked':
        case 'herbsDelivered':
          return [{ cue: 'rustle', pitch: 1.25, gain: 0.8 }];
        case 'dayOpened':
          return [{ cue: 'morning' }];
        default:
          return [];
      }
    });

  /** What can be seen in the world. */
  const fromScene = ({ state, scene }: Heard): Sounding[] => {
    const cues: Sounding[] = [];
    const [cat, before] = [scene.cats[0], was?.scene.cats[0]];
    if (cat?.leap?.phase === 'air' && before?.leap?.phase !== 'air') cues.push({ cue: 'leap' });
    const isDrinking = ({ player }: GameState) => player.action?.kind === 'drink';
    if (isDrinking(state) && !(was && isDrinking(was.state))) cues.push({ cue: 'drink' });
    let landsMs: number | undefined;
    for (const { id, kind, startMs } of scene.effects) {
      if (id <= lastEffect) continue;
      lastEffect = id;
      const delayMs = Math.max(0, startMs - scene.nowMs);
      if (kind === 'pushed') cues.push({ cue: 'rustle', delayMs, pitch: 1.3 });
      else if (kind !== 'delivered') cues.push({ cue: kind, delayMs });
      else {
        landsMs = delayMs + GLIDE_MS;
        cues.push({ cue: 'rustle', delayMs: landsMs, gain: 0.6 });
      }
    }
    if (landsMs !== undefined) cues.push({ cue: 'purr', delayMs: landsMs + GLIDE_MS });
    const next = new Map<Id, number>();
    for (const { id, pos, notice } of scene.prey) {
      next.set(id, notice);
      // The first picture only shows what has been there before.
      if (!cat || !was || notice <= (notices.get(id) ?? 0)) continue;
      const gain = 0.35 + 0.65 * fade(between(pos, cat.pos), EAR_REACH);
      cues.push({ cue: notice === 1 ? 'noticed' : 'startled', gain });
    }
    notices = next;
    return cues;
  };

  /** What the screen shows besides the world. */
  const fromScreen = ({ view, panels, award, isDead }: Heard): Sounding[] => {
    const cues: Sounding[] = [];
    const { talk, note } = view;
    const [top, before] = [panels.at(-1), was?.panels ?? []];
    if (isDead && !was?.isDead) cues.push({ cue: 'lost' });
    if (note !== was?.view.note) {
      if (note?.kind === 'refused') cues.push({ cue: 'refused' });
      if (note?.kind === 'aim') cues.push({ cue: 'press' });
    }
    if (award !== undefined && award !== was?.award) cues.push({ cue: 'award' });
    // One that lay below comes back without a sound, and two have sounds of their own.
    const isNew = top !== before.at(-1) && panels.length >= before.length;
    if (top && isNew && top !== 'rest' && top !== 'talk') cues.push({ cue: 'open' });
    const spoke = was?.view.talk;
    if (talk?.kind === 'page' && talk !== spoke) {
      if (talk.card === 'name') cues.push({ cue: 'cheer' });
      else if (talk.speaker !== spoke?.speaker) {
        cues.push({ cue: 'mew', pitch: voiceOf(talk.speaker) });
      }
    }
    return cues;
  };

  /** Lets the tunes wait for each other. */
  const inTurn = (cues: readonly Sounding[], nowMs: number): Sounding[] => {
    const isTune = (cue: Cue) => TUNES.some(([tune]) => tune === cue);
    const inTime = cues.filter(({ cue }) => !isTune(cue));
    let story: Cue | undefined;
    for (const [tune, ms] of TUNES) {
      const sounding = cues.find(({ cue }) => cue === tune);
      if (!sounding || (story && STORY.includes(tune))) continue;
      if (STORY.includes(tune)) story = tune;
      const startMs = Math.max(nowMs + (sounding.delayMs ?? 0), tuneFromMs);
      tuneFromMs = startMs + ms;
      inTime.push({ ...sounding, delayMs: startMs - nowMs });
    }
    return inTime;
  };

  return {
    hear(news) {
      facts.push(...news);
    },
    show(moment) {
      const { wake } = moment.view;
      const rest = wake === was?.view.wake ? undefined : wake;
      // Nobody reads the report of a rest that has ended a life.
      const news = !rest ? fromFacts(moment) : moment.isDead ? [] : fromRest(rest);
      const cues = [...news, ...fromScene(moment), ...fromScreen(moment)];
      facts = [];
      was = moment;
      return {
        music: musicOf(moment),
        ambience: ambienceOf(moment),
        caller: callerOf(moment),
        hush: hushOf(moment),
        cues: inTurn(merged(cues), moment.scene.nowMs),
      };
    },
  };
}

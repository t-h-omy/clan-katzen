import type { CampLife } from '../game/ai/camp.ts';
import type { Balance } from '../game/core/balance.ts';
import { Accumulator, calendarAt } from '../game/core/clock.ts';
import type { Command, DomainFact, ModalCommand } from '../game/core/commands.ts';
import type { ContentPack } from '../game/core/content.ts';
import { HEALER_DEN, HIGH_ROCK, PILE } from '../game/core/content.ts';
import type { Id } from '../game/core/ids.ts';
import type { PauseReason } from '../game/core/leases.ts';
import { portionsOf } from '../game/core/ledger.ts';
import type { SlotId } from '../game/core/save.ts';
import type { Session } from '../game/core/session.ts';
import type { SoundFrame } from '../game/core/sound.ts';
import type { Cover, SceneFrame, SceneThing } from '../game/core/stage.ts';
import type { GameState, PreyItem, SaveReason, Vec2 } from '../game/core/state.ts';
import { ZONE_IDS } from '../game/core/state.ts';
import { canTrack } from '../game/core/tracking.ts';
import type { SaveFile, SlotStore } from '../game/persistence/slot-store.ts';
import type { Collecting } from '../game/systems/collecting.ts';
import { GATHER } from '../game/systems/collecting.ts';
import type { Drinking } from '../game/systems/drinking.ts';
import type { Food } from '../game/systems/food.ts';
import { oldestFresh } from '../game/systems/food-items.ts';
import type { MealForecast } from '../game/systems/forecast.ts';
import { BALL, createBall } from '../game/systems/ball.ts';
import type { Hunting } from '../game/systems/hunt.ts';
import type { Spot, Target } from '../game/systems/interaction.ts';
import { isInRange, nearestTo, targetsInRange } from '../game/systems/interaction.ts';
import { closedZone, isOpenZone, maxStamina } from '../game/systems/motion.ts';
import type { Resting, RestOption } from '../game/systems/rest.ts';
import { canCheckpoint, canSaveByHand } from '../game/systems/saving.ts';
import type { Scent } from '../game/systems/scent.ts';
import type { Talks } from '../game/systems/talk.ts';
import { waterNear } from '../game/world/grid.ts';
import type { World } from '../game/world/world.ts';
import type {
  Goal,
  Lead,
  News,
  Note,
  Panel,
  Play,
  PlayView,
  RefusalReason,
  RestAnswer,
  WakeReport,
} from '../ui/game/port.ts';
import { PILE_STATES, TOGGLED } from '../ui/game/port.ts';
import { createCast, facingTo, pastimeAfter } from './cast.ts';
import type { Course, Way } from './guide.ts';
import { COACH_AFTER, createGuide } from './guide.ts';
import { heapOf } from './heap.ts';
import { createHuntView } from './hunt-view.ts';
import type { HoldModes } from './input/router.ts';
import { InputRouter } from './input/router.ts';
import { newsFrom } from './news.ts';
import { createSaver } from './slots/saver.ts';
import { createSoundView, MENU_SOUND } from './sound-view.ts';
import { createTalking } from './talking.ts';
import { createWaysOut } from './ways-out.ts';

/** A press this close to something in reach uses it. */
const PRESS_REACH = 1.5;
/** A press this close to a thing out of reach means that one. A cat is as big as it looks. */
const THING_REACH = 1;
const CAT_REACH = 0.75;
/** The middle of a cat is higher than its paws. */
const BODY = 0.4;
/** Farther ones are only marked. A den or a tree is wider than the spot that counts. */
const MARK_REACH = 2.5;
/** Water lies beside the spot where a cat can drink. */
const WATER_REACH = 4;
/** A learner needs an arrow to whatever is farther away than this. */
const LEAD_REACH = 2.5;
const WARNING_MS = 1500;
const RETURN_STEPS = 1800;
const NO_WAY: Way = { way: [], via: undefined, waypoint: undefined };
/** Why the world stands still. All other panels are the player's own pause. */
const REASONS: Partial<Record<Panel, PauseReason>> = {
  map: 'map',
  bag: 'inventory',
  place: 'dialog',
  talk: 'dialog',
  coach: 'dialog',
};
const answer = (option: RestOption): RestAnswer => {
  if (!option.ok) return { ok: false, reason: option.reason };
  const { forecast, meetingDay } = option;
  return {
    ok: true,
    ...forecast,
    energy: Math.round(forecast.energy),
    missesMeeting: meetingDay !== undefined,
  };
};
/** As the HUD shows them. */
const shown = ({ hp, hunger, energy }: GameState['player']) => ({
  hp: Math.ceil(hp),
  hunger: Math.round(hunger),
  energy: Math.round(energy),
});

export interface PlayOptions extends HoldModes {
  zoom: number;
  motion: boolean;
  outline: boolean;
  /** Announces new achievements. */
  awards: boolean;
  /** At most so many points of every trail. */
  trail: number;
}
export interface PlaySetup {
  session: Session;
  store: SlotStore;
  slotId: SlotId;
  /** Revision of the loaded or created save. */
  revision: number;
  world: World;
  content: ContentPack;
  balance: Balance;
  /** The same rules that the session applies. */
  resting: Pick<Resting, 'options'>;
  food: Pick<Food, 'isAt' | 'doubts' | 'ration'>;
  collecting: Pick<Collecting, 'spots' | 'refusal'>;
  forecast: (state: Readonly<GameState>) => MealForecast;
  campLife: CampLife;
  talks: Pick<Talks, 'offer' | 'thanks' | 'speaker' | 'refusal' | 'following'>;
  hunting: Pick<Hunting, 'aim' | 'refusal'>;
  scent: Pick<Scent, 'smells' | 'isReady'>;
  drinking: Pick<Drinking, 'refusal'>;
  options: PlayOptions;
  touch: boolean;
  download: (file: SaveFile) => void;
}
/** The running game as the app sees it. */
export interface RunningPlay extends Play {
  /** Advances the game to this moment and describes what is visible. */
  frame(nowMs: number): SceneFrame;
  /** What is to be heard along with the last frame. */
  heard: () => SoundFrame;
  configure(options: PlayOptions): void;
  /** Forgets everything held. */
  dropInput: () => void;
  /** What a press on this spot of the world means now. */
  aimAt(pos: Vec2): Id | undefined;
  /** Pressed on it in the world. Uses what is in reach, jumps at prey, marks a farther place. */
  pointAt(target: Id): void;
  /** The player moves the cat right now. */
  isSteered(): boolean;
  leave: () => void;
  comeBack: () => void;
  /** The way back of the browser or the phone: out of a talk, otherwise into the pause menu. */
  back(): void;
  setTouch(on: boolean): void;
  dispose(): void;
}

/** Prey on the ground or a herb to gather. */
interface Thing extends Target {
  look: SceneThing;
}
const isThing = (target: Target): target is Thing => 'look' in target;
/** The same thing to walk to, as long as a cat stays on its tile. */
const isSameLead = (a: Lead | undefined, b: Lead | undefined) =>
  a?.zone === b?.zone &&
  a?.place === b?.place &&
  a?.npc === b?.npc &&
  a?.prey === b?.prey &&
  Math.floor(a?.pos?.x ?? 0) === Math.floor(b?.pos?.x ?? 0) &&
  Math.floor(a?.pos?.y ?? 0) === Math.floor(b?.pos?.y ?? 0);
/** Eighths of a turn from north, clockwise. */
const eighths = (x: number, y: number) => (Math.round((Math.atan2(x, -y) / Math.PI) * 4) + 8) % 8;
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

export function createPlay({
  session,
  world,
  content,
  balance,
  resting,
  food,
  collecting,
  forecast,
  campLife,
  talks,
  hunting,
  scent,
  drinking,
  ...setup
}: PlaySetup): RunningPlay {
  let { options, touch } = setup;
  let state: Readonly<GameState> = session.snapshot();
  /** One step ago. What is seen lies between the two. */
  let was = state;
  let lastMs: number | undefined;
  let seq = 0;
  let savedRevision = session.revision;
  // Old saves may have been made outside before this counter existed.
  let outsideSince =
    state.player.pos.zone === 'camp'
      ? undefined
      : (state.world.outsideSinceStep ?? state.world.activeStep);
  let saveQueued = false;
  /** A new trigger after a failed save tries again once it is safe. */
  let retryWhenSafe = false;
  let wake: WakeReport | undefined;
  /** The clan celebrates from the first moment until the last word is said. */
  let isFestive = false;
  let panels: Panel[] = [];
  let closed: Panel | undefined;
  /** Share of the screen above the words of the talk. Unknown until they are shown. */
  let room: number | undefined;
  let covers: readonly Cover[] | undefined;
  let isAway = false;
  /** Since when the player has left the cat to itself. */
  let idleSince: number | undefined;
  /** Picked by the player among everything in reach. */
  let chosen: Id | undefined;
  /** The first thing in reach that belongs to a quest. */
  let asking: Id | undefined;
  let found: string | undefined;
  let note: Note | undefined;
  /** The last thing that the cat reached for. The next step answers. */
  let asked: Id | undefined;
  let news: readonly News[] | undefined;
  let warning: PlayView['warning'];
  let warningExpires = 0;
  let frameWarnings: NonNullable<PlayView['warning']> = [];
  let goal: Goal | undefined = state.world.target;
  let lead: Lead | undefined;
  let way: Way = NO_WAY;
  /** The same way from where the cat is now. */
  let course: Course | undefined;
  let followed: Id | undefined;
  let aim: Id | undefined;
  /** The cat with whom the quest goes on, also while the arrow leads to the own mark. */
  let sought: Id | undefined;
  /** What the arrow of the quest leads to, also while the own mark leads. */
  let subject: Lead | undefined;
  let progress: PlayView['progress'];
  /** Still to be announced. Nothing has been before the naming, which may lie in this save. */
  let awards: readonly Id[] =
    options.awards && talks.speaker(state) !== undefined
      ? state.chronicle.achievements.map(({ id }) => id)
      : [];
  /** The screen shows this one now, or has shown it last. */
  let shownAward: Id | undefined;
  /** The report of a lesson holds the game until it is on disk. */
  let mustSave = false;
  /** Misses up to which the mentor has already helped, also in an earlier run of this game. */
  let coachedAt = state.tutorial.misses - (state.tutorial.misses % COACH_AFTER);
  const accumulator = new Accumulator();
  const router = new InputRouter(() => options);
  const listeners = new Set<() => void>();
  const cast = createCast(campLife, content.npcs);
  const reach = balance.movement.interactionRange;
  const guide = createGuide(world, content, balance);
  const ballOf = createBall(content);
  const wayOut = createWaysOut(content);
  const hunt = createHuntView({
    hunting,
    scent,
    ballOf,
    content,
    balance,
    held: () => router.move,
    points: () => options.trail,
  });
  const sounds = createSoundView({ world, content });
  let heard: SoundFrame | undefined;
  /** As they are on the screen. */
  let quests = state.quests;
  let { zones } = state.world;
  const places = content.pois.map(({ id, zone, x, y }): Target => {
    const isSupply = id === PILE || id === HEALER_DEN;
    return { id, kind: isSupply ? 'supply' : 'place', pos: { zone, x, y } };
  });
  const saver = createSaver({
    store: setup.store,
    session,
    slotId: setup.slotId,
    revision: setup.revision,
    onChange: () => {
      if (saver.status.kind !== 'saving') talking.catchUp();
      publish();
    },
  });

  const isOld = ({ spoilAtTick }: PreyItem) => calendarAt(spoilAtTick).day - state.day < 2;
  const heap = (): SceneThing[] => {
    const pile = places.find(({ id }) => id === PILE);
    const isHere = pile?.pos.zone === state.player.pos.zone;
    return isHere ? heapOf(state.freshKill, pile.pos, isOld) : [];
  };
  /** Everything in this zone that can be picked up. */
  const things = (): Thing[] => {
    const { zone } = state.player.pos;
    const asThing = (look: SceneThing): Thing => ({
      id: look.id,
      kind: 'collectible',
      pos: { zone, ...look.pos },
      look,
    });
    return [
      ...state.world.zones[zone].ground.map(({ item, pos }) =>
        asThing({ id: item.id, kind: item.kind, pos, isOld: isOld(item) }),
      ),
      ...collecting
        .spots(state)
        .map(({ id, herb, x, y }) => asThing({ id, kind: herb, pos: { x, y }, isOld: false })),
    ];
  };
  const canHunt = () => {
    const { zone } = state.player.pos;
    return content.zones.some(({ id, preyCap }) => id === zone && preyCap > 0);
  };
  /** Living prey. Nobody picks it up, it has to be caught. */
  const animals = (): Spot[] => state.world.zones[state.player.pos.zone].prey;
  const cats = (): Target[] =>
    Object.values(state.npcs)
      .filter(({ pos }) => pos.zone === state.player.pos.zone)
      .map(({ id, pos }) => ({ id, kind: 'npc', pos }));
  const isCat = ({ id }: Target) => state.npcs[id] !== undefined;
  const isInReach = (target: Target) => isInRange(state.player.pos, target, reach);
  /** The quest leads there, or somebody waits with a question or for a report. */
  const isAsked = (target: Target) => {
    const { id, pos } = target;
    if (subject && id === (subject.place ?? subject.npc)) return true;
    if (isCat(target)) return talks.offer(state, id)?.isDue === true;
    return isThing(target) && pos.x === subject?.pos?.x && pos.y === subject.pos.y;
  };
  const targets = () =>
    targetsInRange(
      state.player.pos,
      [...cats(), ...places, ...things()]
        .filter(isInReach)
        .map((target): Target => (isAsked(target) ? { ...target, kind: 'quest' } : target)),
      reach,
    );
  const currentTarget = (inReach = targets()) =>
    inReach.find(({ id }) => id === chosen) ?? inReach[0];
  /** A choice holds until it is out of reach or the quest brings something else into reach. */
  const keepChoice = () => {
    const inReach = targets();
    const first = inReach.find(({ kind }) => kind === 'quest')?.id;
    const isNew = first !== undefined && first !== asking;
    if (isNew || !inReach.some(({ id }) => id === chosen)) chosen = undefined;
    asking = first;
  };
  /** An open question is not a moment to keep. */
  const canKeep = () => canSaveByHand(state) && !panels.includes('talk');

  /** What the lesson asks for, as long as the player does not use it. */
  const wantedNow = (): PlayView['wanted'] => {
    if (state.tutorial.stage === 'done') return undefined;
    const practised = guide.practised(state);
    // Whoever lies low has to go on from there.
    if (practised === 'sneak' && router.isOn('sneak')) return 'move';
    if (practised === 'scent' && state.player.scent.isOn) return undefined;
    if (practised === 'interact' && currentTarget()?.kind !== 'quest') return undefined;
    if (practised === 'act' && !state.player.action && !hunt.quarry(state)) {
      // From here a jump would miss, so the ball has to come closer first.
      return ballOf(state)?.isQuarry ? 'move' : undefined;
    }
    return practised;
  };
  const buildView = (): PlayView => {
    const { player, world: known } = state;
    const inReach = targets();
    const target = currentTarget(inReach);
    const pile = portionsOf(state.freshKill);
    const { waypoint } = way;
    const [dx, dy] = course
      ? [course.next.x - player.pos.x, course.next.y - player.pos.y]
      : ([0, 0] as const);
    const { status } = saver;
    // Nothing may get ahead of the ceremony.
    const isFree = panels.length === 0 && !isAway && talks.speaker(state) === undefined;
    if (!guide.looksAlike(quests, state.quests)) quests = state.quests;
    // Prey moves in there all the time. The screen only tells where the player has been.
    if (ZONE_IDS.some((id) => zones[id].visited !== known.zones[id].visited)) zones = known.zones;
    const jumpLock = hunting.refusal(state);
    const { isOn: isSmelling } = player.scent;
    return {
      panel: panels.at(-1),
      closed,
      away: isAway && panels.length === 0,
      zone: player.pos.zone,
      x: Math.floor(player.pos.x),
      y: Math.floor(player.pos.y),
      facing: eighths(player.facing.x, player.facing.y),
      maxStamina: maxStamina(player, balance),
      prey: player.prey,
      herbs: player.herbs,
      pile,
      pileState: PILE_STATES[balance.food.bands.filter((from) => pile >= from).length] ?? 'good',
      target: target?.id,
      targets: inReach.length,
      thing: target && isThing(target) ? target.look.kind : undefined,
      place: inReach.find((one) => !isThing(one) && !isCat(one))?.id,
      blocked: closedZone(state, world, isOpenZone),
      found,
      note,
      news,
      warning,
      zones,
      discoveries: known.discoveries,
      goal,
      lead,
      via: way.via,
      way: way.way,
      waypoint,
      bearing: eighths(dx, dy),
      distance: Math.round(course?.tiles ?? 0),
      sprint: router.isOn('sprint'),
      sneak: router.isOn('sneak'),
      isSneakHeld: options.sneak === 'hold',
      known: guide.known(state),
      wanted: wantedNow(),
      quarry: hunt.quarry(state),
      jumpLock: jumpLock === 'busy' ? undefined : jumpLock,
      scent: isSmelling ? 'on' : scent.isReady(state) ? 'off' : 'rest',
      smells: hunt.smelled(state),
      wind: state.windDirection,
      settings: state.settings,
      touch,
      // One that is already on its way no longer waits.
      save: status.kind === 'pending' && saveQueued ? 'saving' : status.kind,
      problem: status.kind === 'unsaved' ? status.problem : undefined,
      canSave: canKeep(),
      isBusy: player.action !== undefined,
      wake,
      report: state.chronicle.reports.at(-1),
      talk: talking.view(),
      mustSave,
      rank: player.rank,
      quests,
      followed,
      aim,
      progress,
      isHeld: state.tutorial.clockHeld,
      achievements: state.chronicle.achievements,
      award: isFree ? awards[0] : undefined,
    };
  };
  const look = (): PlayView => {
    isStale = false;
    const next = buildView();
    if ((Object.keys(next) as (keyof PlayView)[]).some((key) => next[key] !== view[key])) {
      view = next;
    }
    return view;
  };
  const publish = () => {
    if (look() === told && !isLate) return;
    told = view;
    isLate = false;
    for (const listener of [...listeners]) listener();
  };

  /** The own mark leads, or else the quest. The way is only searched again if that changes. */
  const findLead = () => {
    followed = guide.followed(state);
    const aims = followed === undefined ? [] : guide.aimsOf(state, followed);
    const next = aims.find(({ objective }) => objective === aim) ?? aims[0];
    aim = next?.objective;
    sought = next?.cat ?? next?.lead.npc;
    subject = next?.lead;
    const wanted = goal ?? next?.lead;
    if (!isSameLead(wanted, lead)) {
      lead = wanted;
      way = (wanted && guide.wayTo(state, wanted)) ?? NO_WAY;
    }
    course = way.waypoint && guide.courseTo(state.player.pos, way.waypoint);
  };
  const refuse = (reason: RefusalReason) => {
    note = { kind: 'refused', reason };
  };
  /** Answers that something else has overtaken. */
  const forget = (...reasons: RefusalReason[]) => {
    if (note?.kind === 'refused' && reasons.includes(note.reason)) note = undefined;
  };
  /** The simulation owns the goal. */
  const followGoal = () => {
    goal = state.world.target;
    lead = undefined;
    way = NO_WAY;
    findLead();
    forget('unknownPlace', 'tooFar');
  };
  /** For the next step. False if the session does not take it. */
  const enqueue = (command: Command): boolean => {
    seq += 1;
    const { generation } = session;
    const step = state.world.activeStep;
    return session.enqueue({ generation, step, seq, command }).status === 'queued';
  };
  /** At once, for the panel on top. Undefined if it is not possible now. */
  const transact = (panel: Panel, command: ModalCommand): readonly DomainFact[] | undefined => {
    if (isAway || panels.at(-1) !== panel || session.view().dead) return undefined;
    seq += 1;
    const { generation, revision: expectedRevision } = session;
    const outcome = session.transact({ generation, lease: panel, expectedRevision, seq, command });
    if (outcome.status !== 'applied') return undefined;
    state = session.snapshot();
    was = state;
    return outcome.facts;
  };
  const setGoal = (next: Goal | undefined): boolean => {
    if (next && !(canTrack(state, next, content) && guide.wayTo(state, next))) return false;
    const command = { type: 'Track', target: next } as const;
    // The next step takes it, and only then does the marker change.
    if (panels.at(-1) !== 'map') return enqueue(command);
    if (!transact('map', command)) return false;
    followGoal();
    publish();
    return true;
  };

  const requestSave = (reason: SaveReason) => {
    if (saver.status.kind === 'unsaved') retryWhenSafe = true;
    saver.request(reason);
  };
  /** Writes the requested reasons together once the current state allows a save. */
  const flushWhenSafe = (): boolean => {
    if (saveQueued || session.view().dead) return false;
    if (saver.status.kind !== 'pending' && !retryWhenSafe) return false;
    if (!canCheckpoint(state, saver.reasons)) return false;
    // Stop frame catch-up before flush schedules its capture in a microtask.
    saveQueued = true;
    retryWhenSafe = false;
    const revision = session.revision;
    void saver.flush().then((saved) => {
      if (saved) savedRevision = revision;
      saveQueued = false;
    });
    return true;
  };

  const hear = (facts: readonly DomainFact[]) => {
    const heard = newsFrom(facts, state.player.pos.zone === 'camp');
    if (heard.length > 0) news = heard;
  };
  /** Whatever a step, a rest or a panel has done. Only the way to show warnings differs. */
  const takeFacts = (facts: readonly DomainFact[]) => {
    sounds.hear(facts);
    for (const fact of facts) {
      if (fact.type === 'placeFound') {
        found = fact.payload.place;
        forget('unknownPlace');
      }
      // GDD §18.1: after the day's tasks and states exist, outside as well once safe.
      if (fact.type === 'dayOpened' && state.player.hp > 0) requestSave('day');
      if (fact.type === 'checkpointRequested') requestSave(fact.payload.reason);
      if (fact.type === 'objectiveMet') {
        const { instanceId, objectiveId } = fact.payload;
        progress = { quest: instanceId, objective: objectiveId };
      }
      if (fact.type === 'achievementUnlocked' && options.awards) {
        awards = [...awards, fact.payload.id];
      }
      if (fact.type === 'herbPicked') note = { kind: 'herb', herb: fact.payload.kind };
      if (fact.type === 'preyCollected') {
        const { itemId, portions } = fact.payload;
        const item = state.player.prey.find(({ id }) => id === itemId);
        if (item) note = { kind: 'prey', prey: item.kind, portions };
      }
      if (fact.type === 'preyCaught') {
        const { itemId, kind, portions } = fact.payload;
        const isLying = !state.player.prey.some(({ id }) => id === itemId);
        note = { kind: 'caught', prey: kind, portions, isLying };
      }
      // Where no prey lives, a jump is for fun.
      if (fact.type === 'missed' && canHunt()) note = { kind: 'missed' };
      if (fact.type === 'drank') note = { kind: 'drank', stamina: fact.payload.stamina };
      if (fact.type === 'fed') cast.feed(fact.payload.npc, state.world.activeStep);
    }
    if (state.world.target !== goal) followGoal();
    else findLead();
  };

  /** Keeps the state right after a report before the game goes on, or lets the player try again. */
  const saveNow = () => {
    mustSave = true;
    const { revision } = session;
    void saver.flush(true).then((saved) => {
      if (!saved) return;
      savedRevision = revision;
      mustSave = false;
      retryWhenSafe = false;
      publish();
    });
  };
  const talking = createTalking({
    dialogs: content.dialogs,
    talks,
    state: () => state,
    transact: (command) => {
      const before = state;
      const facts = transact('talk', command);
      if (!facts) return undefined;
      takeFacts(facts);
      hunt.hear(facts, state, before);
      const isKept = facts.some(({ type }) => type === 'checkpointRequested');
      if (isKept && canCheckpoint(state, saver.reasons)) saveNow();
      return facts;
    },
  });
  let view = buildView();
  /** What the display has heard of. */
  let told = view;
  /** The game has moved on since the view was made. */
  let isStale = false;
  /** So have the values of the cat, and the display does not know. */
  let isLate = false;
  session.subscribe(() => {
    isLate = true;
  });

  const runStep = (): boolean => {
    if (saveQueued) return false;
    for (const command of router.commands()) enqueue(command);
    was = state;
    const { state: next, facts, advanced } = session.step();
    state = next;
    const from = was.player.pos.zone;
    if (advanced && from === 'camp' && state.player.pos.zone !== 'camp') {
      outsideSince = state.world.outsideSinceStep ?? state.world.activeStep;
    }
    if (advanced && from !== 'camp' && state.player.pos.zone === 'camp') {
      if (
        state.player.hp > 0 &&
        outsideSince !== undefined &&
        state.world.activeStep - outsideSince >= RETURN_STEPS &&
        session.revision !== savedRevision
      ) {
        requestSave('return');
      }
      outsideSince = undefined;
    }
    for (const fact of facts) {
      if (fact.type === 'needWarning')
        frameWarnings = [...frameWarnings, { ...fact.payload, eventId: fact.eventId }];
    }
    takeFacts(facts);
    hear(facts);
    hunt.hear(facts, state, was);
    // A cat that has sneaked up on the ball would crawl through the whole camp.
    if (guide.isPlaying(was) && !guide.isPlaying(state)) router.relax('sneak');
    const hasLeftWater = was.player.action?.kind === 'drink' && !state.player.action;
    if (hasLeftWater && !facts.some(({ type }) => type === 'drank')) refuse('notDrunk');
    if (from !== state.player.pos.zone) followGoal();
    keepChoice();
    if (advanced && asked !== undefined) {
      // The cat may have walked on in the same moment.
      canTake(asked);
      asked = undefined;
    }
    if (advanced && !session.view().paused && panels.length === 0 && !isAway && flushWhenSafe()) {
      return false;
    }
    return advanced;
  };

  const canSteer = () => !isAway && panels.length === 0 && !session.view().dead;
  /**
   * Before the first lesson has shown the map, a place out of reach means nothing. A mark there
   * would turn the arrow away from what the lesson asks for.
   */
  const canMark = () => guide.known(state).includes('clan');
  /** After every third miss, once the cat has landed. */
  const needsCoach = () =>
    state.tutorial.misses >= coachedAt + COACH_AFTER && !state.player.action && canSteer();
  /**
   * Until the training is over, an arrow lies beside the cat as long as the way goes on. A cat
   * in sight moves on between two steps, so the arrow follows what the screen shows.
   */
  const headingFrom = (from: Vec2, cat: Vec2 | undefined): Vec2 | undefined => {
    if (!course || !canSteer() || state.tutorial.stage === 'done') return undefined;
    const isStraight = course.next === way.waypoint;
    const { x, y } = (isStraight && cat) || course.next;
    const distance = Math.hypot(x - from.x, y - from.y);
    const isFar = (isStraight ? distance : course.tiles) > LEAD_REACH;
    return isFar && distance > 0
      ? { x: (x - from.x) / distance, y: (y - from.y) / distance }
      : undefined;
  };
  const beyondDeadzone = (vector: Vec2): Vec2 =>
    Math.hypot(vector.x, vector.y) < balance.movement.deadzone ? { x: 0, y: 0 } : vector;

  const resetFrameClock = () => {
    lastMs = undefined;
    accumulator.reset();
    was = state;
  };
  const hold = (owner: string, reason: PauseReason) => {
    session.setLease({ type: 'acquire', owner, reason });
    // The mentor comes unasked, and whoever sneaks up on prey should not stand up for it.
    if (owner === 'coach') router.halt();
    else router.clear();
    asked = undefined;
    resetFrameClock();
  };
  const letGo = (owner: string) => {
    session.setLease({ type: 'release', owner });
    resetFrameClock();
  };

  const push = (panel: Panel) => {
    panels = [...panels, panel];
    closed = undefined;
    room = undefined;
    hold(panel, REASONS[panel] ?? 'user');
  };
  const pop = (panel: Panel) => {
    panels = panels.slice(0, -1);
    closed = panels.length > 0 ? panel : undefined;
    letGo(panel);
  };
  const open = (panel: Panel) => {
    if (panels.includes(panel)) return;
    push(panel);
    publish();
  };
  /** Says why not, unless an earlier press has already taken it. */
  const canTake = (id: Id): boolean => {
    const reason = collecting.refusal(state, id);
    if (reason && reason !== 'gone') refuse(reason);
    return !reason;
  };
  /** Opens a place in reach. A thing there is taken with the next step. */
  const act = (target: Target) => {
    const { id } = target;
    chosen = id;
    if (isCat(target)) {
      push('talk');
      if (!talking.begin(id)) pop('talk');
    } else if (!isThing(target)) open('place');
    else if (canTake(id)) {
      asked = id;
      const isHerb = content.herbSpots.some((spot) => spot.id === id);
      enqueue(
        isHerb ? { type: 'Interact', target: id, verb: GATHER } : { type: 'Collect', item: id },
      );
    }
  };
  const sniff = () => {
    if (scent.isReady(state)) enqueue({ type: 'ToggleScent' });
    else refuse('noseTired');
  };
  const isDrinking = () => state.player.action?.kind === 'drink';
  /**
   * Without prey in reach it is a short free jump, unless it was meant for an animal.
   * Nobody hunts on foreign land.
   */
  const jump = (direction: Vec2, isMeant = false) => {
    const refusal = hunting.refusal(state);
    if (refusal === 'busy') {
      if (isDrinking()) note = { kind: 'drinking' };
      return;
    }
    const { isForeign, target } = hunting.aim(state, direction);
    if (refusal) refuse(refusal);
    else if (isForeign) refuse('foreign');
    else if (isMeant && target === undefined) refuse('tooFar');
    else enqueue({ type: 'AttackOrPounce', direction });
  };
  /** Undefined once it has been taken, or behind a passage. */
  const targetOf = (id: Id): Target | undefined =>
    [...cats(), ...places, ...things()].find((target) => target.id === id);
  /** The result of a report stays until it is on disk, and only there it says so. */
  const isHeldBack = () => mustSave && talking.view()?.kind === 'end';
  const close = (panel: Panel) => {
    if (panels.at(-1) !== panel) return;
    if (panel !== 'talk' || (!isHeldBack() && talking.leave())) pop(panel);
    publish();
  };
  const turnPage = () => {
    if (panels.at(-1) !== 'talk') return;
    if (talking.turn()) publish();
    else close('talk');
  };
  /** From the own mark back to the quest, then from one of its aims to the next. */
  const nextAim = () => {
    const aims = followed === undefined ? [] : guide.aimsOf(state, followed);
    const index = aims.findIndex(({ objective }) => objective === aim);
    const next = aims[goal ? index : (index + 1) % aims.length];
    if (!next) {
      refuse(followed === undefined ? 'noQuest' : 'noAim');
      return;
    }
    aim = next.objective;
    note = { kind: 'aim', lead: next.lead };
    if (goal) enqueue({ type: 'Track', target: undefined });
    else findLead();
  };
  const resume = () => {
    isAway = false;
    letGo('background');
    publish();
  };
  /** Swaps the top panel without a moment of unpaused play in between. */
  const replaceTop = (from: Panel, to: Panel) => {
    if (panels.at(-1) !== from || panels.includes(to)) return;
    panels = [...panels.slice(0, -1), to];
    hold(to, 'dialog');
    letGo(from);
  };

  const hungerLevel = (hunger: number): WakeReport['hunger'] => {
    const { hungerWarnings } = balance.needs;
    if (hunger <= Math.min(...hungerWarnings)) return 'veryHungry';
    return hunger <= Math.max(...hungerWarnings) ? 'hungry' : undefined;
  };
  const rest: Play['rest'] = (mode) => {
    const evening = state;
    const facts = transact('place', { type: 'Sleep', mode });
    if (!facts) return false;
    const [from, to] = [shown(evening.player), shown(state.player)];
    wake = {
      mode,
      day: state.day,
      minuteOfDay: state.minuteOfDay,
      changes: (['hp', 'hunger', 'energy'] as const)
        .map((stat) => ({ stat, before: from[stat], after: to[stat] }))
        .filter((change) => change.before !== change.after),
      hunger: hungerLevel(state.player.hunger),
      newDay: facts.some(({ type }) => type === 'dayOpened'),
      lesson: facts.flatMap((fact) =>
        fact.type === 'questChanged' && fact.payload.status === 'completed'
          ? [fact.payload.instanceId]
          : [],
      )[0],
    };
    // Whoever has only waited for the evening still stands at the den and can lie down now.
    if (mode === 'evening') push('rest');
    else replaceTop('place', 'rest');
    // Who has eaten in all these hours has long finished.
    takeFacts(facts.filter(({ type }) => type !== 'fed'));
    // The report of a new day tells everything, also what nobody has read yet. After a nap the
    // world does, once it moves on.
    if (wake.newDay) news = [];
    else hear(facts);
    // The report holds the game, so this captures the exact morning.
    if (wake.newDay) flushWhenSafe();
    publish();
    return true;
  };

  followGoal();
  publish();

  return {
    look: state.player.appearance,
    apprenticeName: state.player.apprenticeName,
    atlas: content,
    limits: {
      prey: balance.food.preySlots,
      herbs: balance.food.herbSlots,
      pile: balance.food.pileCapacity,
      stock: balance.herbs.maxStock,
      rationDays: balance.food.ration.everyDays,
      jumpCost: balance.needs.pounceCost,
      drink: balance.needs.drinkStamina,
    },
    view: () => (isStale ? look() : view),
    vitals: () => session.view(),
    subscribe(onChange) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },

    press(source, action) {
      if (isAway || session.view().dead) return;
      const top = panels.at(-1);
      if (top) {
        if (action === top && TOGGLED.includes(top)) close(top);
        else if (top === 'talk' && action === 'interact') turnPage();
        return;
      }
      if (!router.press(source, action)) return;
      if (action === 'pause' || action === 'map' || action === 'bag' || action === 'quests') {
        open(action);
      } else if (action === 'track') nextAim();
      else if (action === 'scent') sniff();
      else if (action === 'act') jump(router.move);
      else if (action === 'interact') {
        const target = currentTarget();
        if (target) act(target);
      } else if (action === 'cycle') {
        const inReach = targets();
        const index = inReach.findIndex(({ id }) => id === currentTarget(inReach)?.id);
        chosen = inReach[(index + 1) % inReach.length]?.id;
      }
      publish();
    },
    use(id) {
      const target = targetOf(id);
      if (!canSteer() || !target) return;
      if (isInReach(target)) act(target);
      else refuse('tooFar');
      publish();
    },
    aimAt(pos) {
      if (!canSteer()) return undefined;
      const point = { zone: state.player.pos.zone, ...pos };
      const asSeen = (target: Target): Target =>
        isCat(target) ? { ...target, pos: { ...target.pos, y: target.pos.y - BODY } } : target;
      const near = nearestTo(point, targets().map(asSeen), PRESS_REACH);
      const isOut = (target: Target) => !isInReach(target);
      // These are small. Whoever points right at one does not mean the den beside it.
      const small: Spot[] = [
        ...things().filter((thing) => isOut(thing) && isInRange(point, thing, THING_REACH)),
        ...cats()
          .filter(isOut)
          .map(asSeen)
          .filter((cat) => isInRange(point, cat, CAT_REACH)),
        ...animals().filter((animal) => isInRange(point, animal, THING_REACH)),
      ];
      const ball = ballOf(state);
      if (ball?.isQuarry && isInRange(point, ball, PRESS_REACH)) return BALL;
      const marks = canMark() ? places.filter(isOut) : [];
      const farther = nearestTo(point, [...marks, ...small], MARK_REACH);
      if (near && farther && small.includes(farther)) {
        return nearestTo(point, [near, farther], PRESS_REACH)?.id;
      }
      return (near ?? farther)?.id;
    },
    pointAt(id) {
      // From afar it brings the cat closer.
      if (id === BALL) {
        if (canSteer()) jump({ x: 0, y: 0 });
        publish();
        return;
      }
      const animal = animals().find((one) => one.id === id);
      if (animal && canSteer()) {
        const { pos } = state.player;
        const [dx, dy] = [animal.pos.x - pos.x, animal.pos.y - pos.y];
        const distance = Math.hypot(dx, dy) || 1;
        jump({ x: dx / distance, y: dy / distance }, true);
        publish();
        return;
      }
      const target = targetOf(id);
      if (!canSteer() || !target) return;
      if (isInReach(target)) act(target);
      else if (isThing(target) || isCat(target)) refuse('tooFar');
      else if (!canMark()) return;
      else if (state.world.discoveries.includes(id)) {
        // Marking the same place again changes nothing else.
        forget('unknownPlace', 'tooFar');
        setGoal({ zone: target.pos.zone, place: id });
      } else refuse('unknownPlace');
      publish();
    },
    isSteered: () => router.move.x !== 0 || router.move.y !== 0,
    grip: (source, vector) => canSteer() && router.grip(source, beyondDeadzone(vector)),
    steer: (source, vector) => canSteer() && router.steer(source, beyondDeadzone(vector)),
    release(source) {
      router.release(source);
      publish();
    },
    dropInput() {
      router.clear();
      publish();
    },
    setTouch(on) {
      touch = on;
      publish();
    },

    open,
    close,
    resume,
    leave() {
      if (isAway) return;
      isAway = true;
      hold('background', 'background');
      publish();
    },
    back() {
      // These have a way out of their own. Everything else can wait below the pause menu.
      const top = panels.at(-1);
      if (top === 'talk' || top === 'settings') close(top);
      else open('pause');
    },
    comeBack() {
      // Without a panel the player continues by choice.
      if (isAway && panels.length > 0) resume();
    },

    isOpen: (zone) => isOpenZone(state, zone),
    setGoal,
    restOptions() {
      const { place, isDayDone, plans } = resting.options(state);
      return {
        place,
        isDayDone,
        night: answer(plans.night),
        nap: answer(plans.nap),
        gathering: answer(plans.gathering),
        evening: answer(plans.evening),
      };
    },
    rest,
    hint() {
      const quarry = guide.quarry(state);
      if (!quarry?.mentor) return undefined;
      const { pos } = state.player;
      const [dx, dy] = [quarry.pos.x - pos.x, quarry.pos.y - pos.y];
      return {
        npc: quarry.mentor,
        isAgain: state.tutorial.misses >= 2 * COACH_AFTER,
        isGone: !quarry.isThere,
        bearing: eighths(dx, dy),
        distance: Math.round(Math.hypot(dx, dy)),
      };
    },
    setAids(change) {
      const panel = panels.at(-1);
      if (panel !== 'aids' && panel !== 'coach') return false;
      const command = { type: 'SetGameplay', options: { ...state.settings, ...change } } as const;
      if (!transact(panel, command)) return false;
      publish();
      return true;
    },
    isWaterFresh: () => state.world.activeStep >= state.player.drinkAtStep,
    drink() {
      if (panels.at(-1) !== 'place') return;
      pop('place');
      const refusal = drinking.refusal(state);
      if (refusal && !isDrinking()) refuse(refusal);
      else if (isDrinking() || enqueue({ type: 'Drink' })) note = { kind: 'drinking' };
      publish();
    },
    supply() {
      const { freshKill, tick, herbStock, schedule } = state;
      const needs = Object.values(schedule.needs);
      return {
        atPile: food.isAt(state, PILE),
        cats: needs.length,
        fed: needs.filter(({ meal }) => meal !== undefined).length,
        forecast: forecast(state),
        oldest: oldestFresh(freshKill, tick)?.id,
        doubts: { bag: food.doubts(state, 'bag'), pile: food.doubts(state, 'pile') },
        herbs: herbStock,
        ration: food.ration(state),
      };
    },
    handle(command) {
      const panel = panels.at(-1);
      if (panel !== 'bag' && panel !== 'place') return false;
      const before = state;
      const facts = transact(panel, command);
      if (!facts) return false;
      takeFacts(facts);
      hunt.hear(facts, state, before);
      publish();
      return true;
    },
    leaveRoom(share) {
      room = share;
    },
    keepClear(next, isWhole) {
      if (isWhole || !covers) covers = next;
    },
    turnPage,
    skipTalk() {
      if (panels.at(-1) !== 'talk') return;
      talking.skip();
      publish();
    },
    answer(option) {
      if (panels.at(-1) !== 'talk') return;
      if (talking.answer(option)) publish();
      else close('talk');
    },
    share() {
      if (panels.at(-1) !== 'talk') return;
      talking.share();
      publish();
    },
    aims: (quest) => guide.aimsOf(state, quest).map(({ objective }) => objective),
    follow(quest, objective) {
      const facts = transact('quests', { type: 'Pin', quest });
      if (!facts) return false;
      aim = objective;
      takeFacts(facts);
      publish();
      return true;
    },
    showAward(id) {
      shownAward = id;
    },
    dismissAward(id) {
      awards = awards.filter((other) => other !== id);
      publish();
    },
    async save() {
      if (mustSave) {
        saveNow();
        return;
      }
      if (!canKeep()) return;
      const { revision } = session;
      saver.request('manual');
      if (await saver.flush()) {
        savedRevision = revision;
        retryWhenSafe = false;
      }
    },
    async checkpoint() {
      const read = await setup.store.inspect(setup.slotId);
      if (read.status !== 'ready') return undefined;
      const { revision } = read;
      const { day, minuteOfDay, player, world: saved } = read.envelope.payload;
      const isOwn = revision === saver.revision;
      const lostMs = isOwn ? state.world.playedTime - saved.playedTime : undefined;
      return { revision, day, minuteOfDay, zone: player.pos.zone, lostMs };
    },
    async exportNow() {
      const result =
        saver.status.kind === 'unsaved'
          ? await saver.emergencyExport()
          : await setup.store.exportSlot(setup.slotId);
      if (!result.ok) return result.problem;
      setup.download(result.file);
      return undefined;
    },
    hasUnsaved: () => session.revision !== savedRevision,

    configure(next) {
      options = next;
      if (!options.awards) awards = [];
      publish();
    },
    frame(nowMs) {
      const elapsed = nowMs - (lastMs ?? nowMs);
      lastMs = nowMs;
      frameWarnings = [];
      const isDue = isStale || isLate;
      let changed = false;
      if (warning && nowMs >= warningExpires) {
        warning = undefined;
        changed = true;
      }
      if (!session.view().paused && accumulator.advance(elapsed, runStep) > 0) {
        if (frameWarnings.length > 0) {
          warning = [...(warning ?? []), ...frameWarnings];
          warningExpires = nowMs + WARNING_MS;
        }
        if (needsCoach()) {
          coachedAt = state.tutorial.misses;
          push('coach');
        }
        changed = true;
      }
      // The display follows with the next picture. Together both could take longer than one lasts.
      if (isDue) publish();
      else isStale = changed;
      const { player } = state;
      const { zone, x, y } = player.pos;
      const zoneDef = content.zones.find(({ id }) => id === zone);
      if (!zoneDef) throw new Error(`Missing zone ${zone}`);
      const before = was.player.pos;
      const share = before.zone === zone ? accumulator.fraction : 1;
      const { paused, dead } = session.view();
      const isStill = paused || dead;
      const target = currentTarget();
      const talk = talking.view();
      const partner = talk?.speaker;
      isFestive = talks.speaker(state) !== undefined || (isFestive && talk !== undefined);
      const rock = places.find(({ id }) => id === HIGH_ROCK);
      const isCalling = talk?.kind === 'page' && talk.card === 'name';
      const { ball, ...seen } = hunt.show({ state, was, share, isStill, partner, nowMs });
      const friends = seen.effects.flatMap(({ cat, startMs }) =>
        nowMs < startMs ? [] : (cat ?? []),
      );
      const clan = cast.show({ state, was, share, isStill, partner });
      const shownAt = (id: Id | undefined) => clan.find((cat) => cat.id === id)?.pos;
      const pos = { x: mix(before.x, x, share), y: mix(before.y, y, share) };
      const speaker = shownAt(partner);
      const water = isDrinking() ? waterNear(world.grids[zone], pos, WATER_REACH) : undefined;
      const looksAt = speaker ?? water;
      const moving = !isStill && before.zone === zone && (before.x !== x || before.y !== y);
      const isIdle = !isStill && !moving && !player.action && player.gait === 'idle';
      idleSince = isIdle ? (idleSince ?? nowMs) : undefined;
      const isResting = dead || panels.includes('rest');
      // Whoever only waits for the evening stays awake.
      const isLying = dead || (isResting && wake?.mode !== 'evening');
      const pastime = pastimeAfter(nowMs - (idleSince ?? nowMs));
      const scene: SceneFrame = {
        nowMs,
        zone: zoneDef,
        next: wayOut(player.pos),
        minuteOfDay: state.minuteOfDay,
        season: state.season,
        isResting,
        feast: isFestive && rock?.pos.zone === zone ? rock.pos : undefined,
        cats: [
          {
            id: player.id,
            look: player.appearance,
            pos,
            facing: looksAt ? facingTo(pos, looksAt) : player.facing,
            gait: player.gait,
            moving,
            rest: isLying ? 'sleep' : isResting ? 'sit' : isDrinking() ? 'eat' : pastime,
            leap: hunt.leapOf({ state, was, share }),
          },
          ...clan.map((cat) => ({
            ...cat,
            ...(friends.includes(cat.id) &&
              !cat.moving && { rest: 'greet' as const, facing: facingTo(cat.pos, pos) }),
            isSought: cat.id === sought && !partner,
            isCalling: isCalling && cat.rest !== 'sleep',
          })),
        ],
        things: [...heap(), ...things().map(({ look }) => look)],
        ...seen,
        ball: ball && { ...ball, isSought: lead?.prey === 'ball' && !partner },
        zoom: options.zoom,
        motion: options.motion,
        outline: options.outline,
        target: shownAt(target?.id) ?? target?.pos,
        waypoint: shownAt(lead?.npc) || lead?.prey === 'ball' ? undefined : way.waypoint,
        heading: headingFrom(pos, shownAt(lead?.npc)),
        isNew: guide.isNew(state),
        focus: speaker && room !== undefined ? { cats: [pos, speaker], room } : undefined,
        covers,
      };
      heard = sounds.show({
        ...{ state, scene, panels, isFestive },
        view: { talk, note, wake },
        award: shownAward,
        isDead: dead,
      });
      return scene;
    },
    heard: () => heard ?? MENU_SOUND,
    dispose() {
      saver.retire();
      session.dispose();
      listeners.clear();
    },
  };
}

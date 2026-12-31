import type { Balance } from '../game/core/balance.ts';
import { Accumulator } from '../game/core/clock.ts';
import type { DomainFact, RestMode } from '../game/core/commands.ts';
import type { ContentPack } from '../game/core/content.ts';
import type { SlotId } from '../game/core/save.ts';
import type { Session } from '../game/core/session.ts';
import type { SceneFrame } from '../game/core/stage.ts';
import type { GameState, Position, PreyItem, SaveReason, Vec2 } from '../game/core/state.ts';
import { canTrack } from '../game/core/tracking.ts';
import type { SaveFile, SlotStore } from '../game/persistence/slot-store.ts';
import type { Target } from '../game/systems/interaction.ts';
import { targetsInRange } from '../game/systems/interaction.ts';
import { blockedPortal, isOpenZone, maxStamina } from '../game/systems/motion.ts';
import type { Resting, RestOption } from '../game/systems/rest.ts';
import { canCheckpoint, canSaveByHand } from '../game/systems/saving.ts';
import { exitOf } from '../game/world/portals.ts';
import { standsAt } from '../game/world/validate-maps.ts';
import type { World } from '../game/world/world.ts';
import type { Goal, Panel, Play, PlayView, RestAnswer, WakeReport } from '../ui/game/port.ts';
import type { HoldModes } from './input/router.ts';
import { InputRouter } from './input/router.ts';
import { createSaver } from './slots/saver.ts';

/** A press this close to a place in reach opens it. */
const PRESS_REACH = 1.5;
/** Farther ones are only marked. A den or a tree is wider than the spot that counts. */
const MARK_REACH = 2.5;
const WARNING_MS = 1500;
const RETURN_STEPS = 1800;
const NO_WAY = { way: [], via: undefined, waypoint: undefined };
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
  /** The same rules that the session applies to a rest. */
  resting: Pick<Resting, 'options'>;
  options: PlayOptions;
  touch: boolean;
  download: (file: SaveFile) => void;
}
/** The running game as the app sees it. */
export interface RunningPlay extends Play {
  /** Advances the game to this moment and describes what is visible. */
  frame(nowMs: number): SceneFrame;
  configure(options: PlayOptions): void;
  /** Forgets everything held. */
  dropInput: () => void;
  /** Pressed on the world. Opens a place in reach and marks a farther one. */
  pointAt(pos: Vec2): void;
  leave: () => void;
  comeBack: () => void;
  setTouch(on: boolean): void;
  dispose(): void;
}

/** Where the next steps on the way to the goal lead. */
interface Guide extends Pick<PlayView, 'way' | 'via'> {
  waypoint: Vec2 | undefined;
}

const portionsOf = (items: readonly PreyItem[]) =>
  items.reduce((sum, item) => sum + item.remainingPortions, 0);
/** Eighths of a turn from north, clockwise. */
const eighths = (x: number, y: number) => (Math.round((Math.atan2(x, -y) / Math.PI) * 4) + 8) % 8;
const mix = (from: number, to: number, share: number) => from + (to - from) * share;

export function createPlay({
  session,
  world,
  content,
  balance,
  resting,
  ...setup
}: PlaySetup): RunningPlay {
  let { options, touch } = setup;
  let state: Readonly<GameState> = session.snapshot();
  /** Where the player stood one step ago. */
  let before: Position = state.player.pos;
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
  let panels: Panel[] = [];
  let isAway = false;
  let chosen: string | undefined;
  let found: string | undefined;
  let warning: PlayView['warning'];
  let warningExpires = 0;
  let frameWarnings: NonNullable<PlayView['warning']> = [];
  let goal: Goal | undefined = state.world.target;
  let guide: Guide = NO_WAY;
  let unknownPresses = 0;
  const accumulator = new Accumulator();
  const router = new InputRouter(() => options);
  const listeners = new Set<() => void>();
  const places = content.pois.map(({ id, zone, x, y }): Target => {
    return { id, kind: 'place', pos: { zone, x, y } };
  });
  const saver = createSaver({
    store: setup.store,
    session,
    slotId: setup.slotId,
    revision: setup.revision,
    onChange: () => {
      publish();
    },
  });

  const targets = () => targetsInRange(state.player.pos, places, balance.movement.interactionRange);
  const currentTarget = (inReach = targets()) =>
    inReach.find(({ id }) => id === chosen) ?? inReach[0];

  const buildView = (): PlayView => {
    const { player, world: known } = state;
    const inReach = targets();
    const blocked = blockedPortal(state, world);
    const { way, via, waypoint } = guide;
    const [dx, dy] = waypoint
      ? [waypoint.x - player.pos.x, waypoint.y - player.pos.y]
      : ([0, 0] as const);
    const { status } = saver;
    return {
      panel: panels.at(-1),
      away: isAway && panels.length === 0,
      zone: player.pos.zone,
      x: Math.floor(player.pos.x),
      y: Math.floor(player.pos.y),
      facing: eighths(player.facing.x, player.facing.y),
      maxStamina: maxStamina(player, balance),
      bag: player.prey.length,
      pile: portionsOf(state.freshKill),
      target: currentTarget(inReach)?.id,
      targets: inReach.length,
      blocked: blocked && world.portals.find(({ id }) => id === blocked.to)?.zone,
      unknownPresses,
      found,
      warning,
      zones: known.zones,
      discoveries: known.discoveries,
      goal,
      via,
      way,
      bearing: eighths(dx, dy),
      distance: Math.round(Math.hypot(dx, dy)),
      sprint: router.isOn('sprint'),
      sneak: router.isOn('sneak'),
      touch,
      save: status.kind,
      problem: status.kind === 'unsaved' ? status.problem : undefined,
      canSave: canSaveByHand(state),
      wake,
    };
  };
  let view = buildView();
  const publish = () => {
    const next = buildView();
    if ((Object.keys(next) as (keyof PlayView)[]).every((key) => next[key] === view[key])) return;
    view = next;
    for (const listener of [...listeners]) listener();
  };

  /** Leads to the place or to the next passage on the way. */
  const wayTo = ({ zone, place }: Goal): Guide | undefined => {
    const [best] = content.pois
      .filter((poi) => (place ? poi.id === place : poi.zone === zone))
      .flatMap((poi) =>
        standsAt(world, poi, balance.movement.interactionRange).flatMap((point) => {
          const route = world.route(state.player.pos, { zone: poi.zone, ...point });
          return route ? [{ point, route }] : [];
        }),
      )
      .sort((a, b) => a.route.tiles - b.route.tiles);
    if (!best) return undefined;
    const way = best.route.portals;
    const next = world.portals.find(({ id }) => id === way[0]);
    if (!next) return place ? { way, via: undefined, waypoint: best.point } : undefined;
    const via = world.portals.find(({ id }) => id === next.to)?.zone;
    return { way, via, waypoint: exitOf(next, world.grids[next.zone]) };
  };
  /** The simulation owns the goal. */
  const followGoal = () => {
    goal = state.world.target;
    guide = (goal && wayTo(goal)) ?? NO_WAY;
    unknownPresses = 0;
  };
  const setGoal = (next: Goal | undefined): boolean => {
    if (next && !(canTrack(state, next, content) && wayTo(next))) return false;
    seq += 1;
    const { generation } = session;
    const command = { type: 'Track', target: next } as const;
    if (panels.at(-1) !== 'map') {
      // The next step takes it, and only then does the marker change.
      const step = state.world.activeStep;
      return session.enqueue({ generation, step, seq, command }).status === 'queued';
    }
    const expectedRevision = session.revision;
    const intent = { generation, lease: 'map', expectedRevision, seq, command };
    if (session.transact(intent).status !== 'applied') return false;
    state = session.snapshot();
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

  /** The same for a step and a rest. Only the way to show warnings differs. */
  const takeFacts = (facts: readonly DomainFact[]) => {
    for (const fact of facts) {
      if (fact.type === 'placeFound') {
        found = fact.payload.place;
        unknownPresses = 0;
      }
      // GDD §18.1: after the day's tasks and states exist, outside as well once safe.
      if (fact.type === 'dayOpened' && state.player.hp > 0) requestSave('day');
    }
    if (state.world.target !== goal) followGoal();
  };

  const runStep = (): boolean => {
    if (saveQueued) return false;
    for (const command of router.commands()) {
      seq += 1;
      const { generation } = session;
      session.enqueue({ generation, step: state.world.activeStep, seq, command });
    }
    before = state.player.pos;
    const { state: next, facts, advanced } = session.step();
    state = next;
    if (advanced && before.zone === 'camp' && state.player.pos.zone !== 'camp') {
      outsideSince = state.world.outsideSinceStep ?? state.world.activeStep;
    }
    if (advanced && before.zone !== 'camp' && state.player.pos.zone === 'camp') {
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
    if (before.zone !== state.player.pos.zone) followGoal();
    if (advanced && !session.view().paused && panels.length === 0 && !isAway && flushWhenSafe()) {
      return false;
    }
    return advanced;
  };

  const canSteer = () => !isAway && panels.length === 0 && !session.view().dead;
  const beyondDeadzone = (vector: Vec2): Vec2 =>
    Math.hypot(vector.x, vector.y) < balance.movement.deadzone ? { x: 0, y: 0 } : vector;

  const resetFrameClock = () => {
    lastMs = undefined;
    accumulator.reset();
    before = state.player.pos;
  };
  const hold = (owner: string, reason: 'user' | 'map' | 'dialog' | 'background') => {
    session.setLease({ type: 'acquire', owner, reason });
    router.clear();
    resetFrameClock();
  };
  const letGo = (owner: string) => {
    session.setLease({ type: 'release', owner });
    resetFrameClock();
  };

  const open = (panel: Panel) => {
    if (panels.includes(panel)) return;
    panels = [...panels, panel];
    hold(panel, panel === 'map' ? 'map' : panel === 'place' ? 'dialog' : 'user');
    publish();
  };
  const close = (panel: Panel) => {
    if (panels.at(-1) !== panel) return;
    panels = panels.slice(0, -1);
    letGo(panel);
    publish();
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
  const rest = (mode: RestMode): boolean => {
    if (isAway || panels.at(-1) !== 'place' || session.view().dead) return false;
    const was = state;
    seq += 1;
    const outcome = session.transact({
      generation: session.generation,
      lease: 'place',
      expectedRevision: session.revision,
      seq,
      command: { type: 'Sleep', mode },
    });
    if (outcome.status !== 'applied') return false;
    state = session.snapshot();
    before = state.player.pos;
    const [from, to] = [shown(was.player), shown(state.player)];
    wake = {
      mode,
      day: state.day,
      minuteOfDay: state.minuteOfDay,
      changes: (['hp', 'hunger', 'energy'] as const)
        .map((stat) => ({ stat, before: from[stat], after: to[stat] }))
        .filter((change) => change.before !== change.after),
      hunger: hungerLevel(state.player.hunger),
      newDay: outcome.facts.some(({ type }) => type === 'dayOpened'),
    };
    replaceTop('place', 'rest');
    takeFacts(outcome.facts);
    // The report holds the game, so this captures the exact morning.
    if (wake.newDay) flushWhenSafe();
    publish();
    return true;
  };

  if (goal) {
    followGoal();
    publish();
  }

  return {
    look: state.player.appearance,
    atlas: content,
    view: () => view,
    vitals: () => session.view(),
    subscribe(onChange) {
      listeners.add(onChange);
      const stop = session.subscribe(onChange);
      return () => {
        listeners.delete(onChange);
        stop();
      };
    },

    press(source, action) {
      if (isAway || session.view().dead) return;
      const top = panels.at(-1);
      if (top) {
        if (action === 'map' && top === 'map') close(top);
        return;
      }
      if (!router.press(source, action)) return;
      if (action === 'pause' || action === 'map') open(action);
      else if (action === 'interact') {
        const target = currentTarget();
        if (target) {
          chosen = target.id;
          open('place');
        }
      } else if (action === 'cycle') {
        const inReach = targets();
        const index = inReach.findIndex(({ id }) => id === currentTarget(inReach)?.id);
        chosen = inReach[(index + 1) % inReach.length]?.id;
      }
      publish();
    },
    pointAt(pos) {
      if (!canSteer()) return;
      const { zone } = state.player.pos;
      const near = (range: number) => targetsInRange({ zone, ...pos }, places, range);
      const inReach = targets();
      const pressed = near(PRESS_REACH).find((place) => inReach.includes(place));
      if (pressed) {
        chosen = pressed.id;
        open('place');
        return;
      }
      const farther = near(MARK_REACH).find((place) => !inReach.includes(place));
      if (!farther) return;
      if (state.world.discoveries.includes(farther.id)) {
        // Marking the same place again changes nothing else.
        unknownPresses = 0;
        setGoal({ zone, place: farther.id });
      } else unknownPresses += 1;
      publish();
    },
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
    comeBack() {
      // Without a panel the player continues by choice.
      if (isAway && panels.length > 0) resume();
    },

    isOpen: (zone) => isOpenZone(state, zone),
    setGoal,
    restOptions() {
      const { place, plans } = resting.options(state);
      return {
        place,
        night: answer(plans.night),
        nap: answer(plans.nap),
        gathering: answer(plans.gathering),
      };
    },
    rest,
    async save() {
      if (!canSaveByHand(state)) return;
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
      publish();
    },
    frame(nowMs) {
      const elapsed = nowMs - (lastMs ?? nowMs);
      lastMs = nowMs;
      frameWarnings = [];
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
        changed = true;
      }
      if (changed) publish();
      const { player } = state;
      const { zone, x, y } = player.pos;
      const zoneDef = content.zones.find(({ id }) => id === zone);
      if (!zoneDef) throw new Error(`Missing zone ${zone}`);
      const share = before.zone === zone ? accumulator.fraction : 1;
      const isPaused = session.view().paused;
      return {
        nowMs,
        zone: zoneDef,
        cats: [
          {
            id: player.id,
            look: player.appearance,
            pos: { x: mix(before.x, x, share), y: mix(before.y, y, share) },
            facing: player.facing,
            gait: player.gait,
            moving: !isPaused && before.zone === zone && (before.x !== x || before.y !== y),
          },
        ],
        zoom: options.zoom,
        motion: options.motion,
        outline: options.outline,
        target: currentTarget()?.pos,
        waypoint: guide.waypoint,
      };
    },
    dispose() {
      saver.retire();
      session.dispose();
      listeners.clear();
    },
  };
}

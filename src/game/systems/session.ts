import { calendarAt, STEP_MS } from '../core/clock.ts';
import { clone } from '../core/clone.ts';
import type {
  Command,
  DomainFact,
  Envelope,
  FactDraft,
  ModalCommand,
  Outcome,
  Rejection,
  RestMode,
} from '../core/commands.ts';
import { allocateId, idSequence } from '../core/ids.ts';
import { Leases } from '../core/leases.ts';
import type { HudView, ReadonlyFrame, Session } from '../core/session.ts';
import { orderReasons } from '../core/save.ts';
import type { CheckpointState, GameState, Vec2 } from '../core/state.ts';
import type { CalendarBoundary } from '../world/calendar.ts';
import { holdOnResume } from '../world/calendar.ts';
import { canCheckpoint } from './saving.ts';

export interface HeldInput {
  move: Vec2;
  sprint: boolean;
  crouch: boolean;
}
export interface StepInput {
  held: Readonly<HeldInput>;
  /** One-shot commands of this step in sequence order. */
  commands: readonly Command[];
}
/** Rules never write to the state they receive. */
export interface Change {
  patch?: Partial<GameState>;
  facts?: FactDraft[];
}
export type Phase = (state: Readonly<GameState>, input: StepInput) => Change | undefined;
/** Time costs use the rates from before the interval, even on a weather change. */
export type NeedsPhase = (
  state: Readonly<GameState>,
  input: StepInput,
  before: Readonly<GameState>,
) => Change | undefined;
/** Mutations of one calendar boundary, the same in live play and during rest. */
export type BoundaryRule = (
  state: Readonly<GameState>,
  boundary: CalendarBoundary,
) => Change | undefined;
/** A state after facts were delivered, with a record of them for feedback. */
export interface Delivered {
  state: GameState;
  /** In order, with those they caused. Never to be delivered again. */
  facts: readonly DomainFact[];
}
/** How live play handles a boundary and facts, for a rest that crosses the calendar. */
export interface RestHandlers {
  boundary: BoundaryRule;
  /** Stamps the facts with the tick of this state and delivers them at once. */
  deliver: (state: GameState, drafts: readonly FactDraft[]) => Delivered;
}
/** Undefined means this rest is not allowed now. */
export type RestRule = (
  state: Readonly<GameState>,
  mode: RestMode,
  handlers: RestHandlers,
) => Delivered | undefined;
export type QuestRule = (state: Readonly<GameState>, fact: DomainFact) => Change | undefined;
/** Undefined means the command is not legal now. */
export type ModalRule = (state: Readonly<GameState>, command: ModalCommand) => Change | undefined;
export interface Rules {
  /** Data in use, recorded with every save. */
  versions?: Omit<CheckpointState, 'reasons'>;
  movement?: Phase;
  ai?: Phase;
  attacks?: Phase;
  interactions?: Phase;
  /** Runs after the tick has advanced. */
  clock?: Phase;
  needs?: NeedsPhase;
  cleanup?: Phase;
  quests?: QuestRule;
  modal?: ModalRule;
  /** Needed by `rest`, which crosses boundaries without live steps. */
  boundary?: BoundaryRule;
  /** A confirmed rest, applied as one transition between two steps. */
  rest?: RestRule;
}

const MAX_FACTS_PER_DRAIN = 1000;
const stillInput = (): HeldInput => ({ move: { x: 0, y: 0 }, sprint: false, crouch: false });

/** Adds ID, calendar tick and active step to each draft, in order. */
function stamp(
  state: GameState,
  drafts: readonly FactDraft[] = [],
): { state: GameState; facts: DomainFact[] } {
  if (drafts.length === 0) return { state, facts: [] };
  const world = { ...state.world };
  const facts = drafts.map((draft): DomainFact => ({
    ...draft,
    eventId: allocateId(world, 'fact'),
    tick: state.tick,
    step: world.activeStep,
  }));
  return { state: { ...state, world }, facts };
}

/**
 * Delivers each queued fact once in allocation order, including the facts it
 * causes. Every new fact joins the queue and the log.
 */
function drain(
  initial: GameState,
  queue: DomainFact[],
  quests: QuestRule | undefined,
  log: DomainFact[],
): GameState {
  let state = initial;
  let delivered = 0;
  for (let fact = queue.shift(); fact; fact = queue.shift()) {
    delivered += 1;
    if (delivered > MAX_FACTS_PER_DRAIN) throw new Error('Facts trigger each other endlessly');
    const change = quests?.(state, fact);
    if (change) {
      const stamped = stamp({ ...state, ...change.patch }, change.facts);
      state = stamped.state;
      queue.push(...stamped.facts);
      log.push(...stamped.facts);
    }
    const processedThrough = idSequence(fact.eventId) ?? state.world.processedThrough;
    state = { ...state, world: { ...state.world, processedThrough } };
  }
  return state;
}

/** At most unit length. Undefined for values that are not finite. */
function limitVector({ x, y }: Vec2): Vec2 | undefined {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  const length = Math.sqrt(x * x + y * y);
  return length > 1 ? { x: x / length, y: y / length } : { x, y };
}

export function createSession(initial: GameState, rules: Rules, generation: number): Session {
  let state = clone(initial);
  state.tutorial.clockHeld = holdOnResume(state.tick, state.tutorial);
  let revision = 0;
  let lastSeq = -1;
  let disposed = false;
  let queue: Envelope[] = [];
  let held = stillInput();
  let undelivered: DomainFact[] = [];
  let stepFacts: DomainFact[] = [];
  let operations = 0;
  /** Present while a save is being written. */
  let writing: { operation: number; before: CheckpointState } | undefined;
  const leases = new Leases();
  const listeners = new Set<() => void>();

  const isDead = () => state.player.hp <= 0;

  const buildView = (): HudView => ({
    day: state.day,
    minuteOfDay: state.minuteOfDay,
    season: state.season,
    weather: state.weather,
    name: state.player.currentName,
    hp: Math.ceil(state.player.hp),
    stamina: Math.round(state.player.stamina),
    hunger: Math.round(state.player.hunger),
    energy: Math.round(state.player.energy),
    dead: isDead(),
    paused: leases.paused,
    pauseReasons: leases.reasons(),
  });
  let view = buildView();

  const publish = () => {
    const next = buildView();
    const same = (Object.keys(next) as (keyof HudView)[]).every((key) =>
      key === 'pauseReasons'
        ? next.pauseReasons.join() === view.pauseReasons.join()
        : next[key] === view[key],
    );
    if (same) return;
    view = next;
    for (const listener of [...listeners]) listener();
  };

  const clearInput = () => {
    queue = [];
    held = stillInput();
  };

  const apply = (change: Change | undefined) => {
    if (!change) return;
    const stamped = stamp({ ...state, ...change.patch }, change.facts);
    state = stamped.state;
    undelivered.push(...stamped.facts);
    stepFacts.push(...stamped.facts);
  };

  /** Delivers every fact once in allocation order, including facts it causes. */
  const deliverFacts = () => {
    state = drain(state, undelivered, rules.quests, stepFacts);
  };

  /** Pure: works on the state it gets, which belongs to a running rest. */
  const deliver: RestHandlers['deliver'] = (current, drafts) => {
    const stamped = stamp(current, drafts);
    const facts = [...stamped.facts];
    return { state: drain(stamped.state, stamped.facts, rules.quests, facts), facts };
  };

  /** Commits a whole rest at once. Death during it stops the session as in play. */
  const rest = (mode: RestMode, seq: number): Outcome => {
    const { boundary } = rules;
    const after = boundary && rules.rest?.(state, mode, { boundary, deliver });
    if (!after) return { status: 'rejected', reason: 'illegal' };
    // ADR 0002: a rest moves the calendar forward and never the action time.
    const [was, is] = [state.world, after.state.world];
    if (
      after.state.tick <= state.tick ||
      is.activeStep !== was.activeStep ||
      is.playedTime !== was.playedTime
    )
      throw new Error('A rest must advance the calendar only');
    lastSeq = seq;
    state = after.state;
    stepFacts = [...after.facts];
    if (isDead()) clearInput();
    revision += 1;
    publish();
    return { status: 'applied', facts: stepFacts };
  };

  const takeInput = (): StepInput => {
    const { activeStep } = state.world;
    const due = queue.filter(({ step }) => step <= activeStep);
    queue = queue.filter(({ step }) => step > activeStep);
    const commands: Command[] = [];
    for (const { command } of due) {
      if (command.type === 'MoveInput') held = { ...held, move: command.vector };
      else if (command.type === 'SetSprint') held = { ...held, sprint: command.on };
      else if (command.type === 'SetCrouch') held = { ...held, crouch: command.on };
      else commands.push(command);
    }
    return { held, commands };
  };

  const advanceClock = () => {
    if (state.tutorial.clockHeld) return;
    const tick = state.tick + 1;
    state = { ...state, tick, ...calendarAt(tick) };
  };

  const runPhases = (input: StepInput) => {
    const before = state;
    apply(rules.movement?.(state, input));
    apply(rules.ai?.(state, input));
    apply(rules.attacks?.(state, input));
    if (isDead()) return;
    apply(rules.interactions?.(state, input));
    deliverFacts();
    advanceClock();
    apply(rules.clock?.(state, input));
    apply(rules.needs?.(state, input, before));
    if (isDead()) return;
    apply(rules.cleanup?.(state, input));
    deliverFacts();
  };

  /** Checks shared by both kinds of command. */
  const refuse = (from: number, seq: number): Rejection | undefined => {
    if (disposed) return 'disposed';
    if (from !== generation) return 'staleSession';
    if (!Number.isSafeInteger(seq) || seq <= lastSeq) return 'staleSequence';
    return isDead() ? 'illegal' : undefined;
  };

  return {
    generation,
    get revision() {
      return revision;
    },
    setLease(change) {
      if (disposed || !leases.apply(change)) return false;
      if (change.type === 'acquire') clearInput();
      publish();
      return true;
    },
    enqueue(input) {
      const { seq, step, command } = input;
      const answer = (status: 'queued' | Rejection) => ({ generation, seq, status });
      const refused = refuse(input.generation, seq);
      if (refused) return answer(refused);
      if (leases.paused) return answer('paused');
      if (!Number.isSafeInteger(step) || step < state.world.activeStep) return answer('staleStep');
      let checked = command;
      if (command.type === 'MoveInput') {
        const vector = limitVector(command.vector);
        if (!vector) return answer('illegal');
        checked = { type: 'MoveInput', vector };
      } else if ('direction' in command) {
        const direction = limitVector(command.direction);
        if (!direction) return answer('illegal');
        checked = { ...command, direction };
      }
      lastSeq = seq;
      queue.push({ ...input, command: checked });
      return answer('queued');
    },
    step(): ReadonlyFrame {
      if (disposed || writing || leases.paused || isDead()) {
        return { state, facts: [], advanced: false };
      }
      stepFacts = [];
      runPhases(takeInput());
      if (isDead()) {
        clearInput();
        undelivered = [];
      }
      const { world } = state;
      state = {
        ...state,
        world: {
          ...world,
          activeStep: world.activeStep + 1,
          playedTime: world.playedTime + STEP_MS,
        },
      };
      revision += 1;
      publish();
      return { state, facts: stepFacts, advanced: true };
    },
    transact({ generation: from, lease, expectedRevision, seq, command }) {
      const refused = refuse(from, seq);
      if (refused) return { status: 'rejected', reason: refused };
      if (writing) return { status: 'rejected', reason: 'saving' };
      if (leases.top !== lease) return { status: 'rejected', reason: 'notTopLease' };
      if (expectedRevision !== revision) return { status: 'rejected', reason: 'staleRevision' };
      if (command.type === 'Sleep') return rest(command.mode, seq);
      const change = rules.modal?.(state, command);
      if (!change) return { status: 'rejected', reason: 'illegal' };
      lastSeq = seq;
      stepFacts = [];
      apply(change);
      deliverFacts();
      revision += 1;
      publish();
      return { status: 'applied', facts: stepFacts };
    },
    view: () => view,
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    snapshot: () => clone(state),
    capture(reasons) {
      if (disposed) return { ok: false, reason: 'disposed' };
      if (writing) return { ok: false, reason: 'saving' };
      if (!canCheckpoint(state, reasons)) return { ok: false, reason: 'illegal' };
      operations += 1;
      const checkpoint = { ...state.checkpoint, ...rules.versions, reasons: orderReasons(reasons) };
      writing = { operation: operations, before: state.checkpoint };
      state = { ...state, checkpoint };
      return { ok: true, operation: operations, state: clone(state) };
    },
    settleWrite(receipt) {
      if (disposed || receipt.generation !== generation) return false;
      if (writing?.operation !== receipt.operation) return false;
      if (!receipt.committed) state = { ...state, checkpoint: writing.before };
      writing = undefined;
      return true;
    },
    dispose() {
      disposed = true;
      clearInput();
      listeners.clear();
    },
  };
}

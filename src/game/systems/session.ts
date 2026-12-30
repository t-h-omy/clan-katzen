import { calendarAt, STEP_MS } from '../core/clock.ts';
import { clone } from '../core/clone.ts';
import type {
  Command,
  DomainFact,
  Envelope,
  FactDraft,
  ModalCommand,
  Rejection,
} from '../core/commands.ts';
import { allocateId, idSequence } from '../core/ids.ts';
import { Leases } from '../core/leases.ts';
import type { HudView, ReadonlyFrame, Session } from '../core/session.ts';
import { orderReasons } from '../core/save.ts';
import type { CheckpointState, GameState, Vec2 } from '../core/state.ts';
import { holdOnResume } from '../world/calendar.ts';
import { canSaveVitals } from './saving.ts';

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
  quests?: (state: Readonly<GameState>, fact: DomainFact) => Change | undefined;
  /** Undefined means the command is not legal now. */
  modal?: (state: Readonly<GameState>, command: ModalCommand) => Change | undefined;
}

const MAX_FACTS_PER_DRAIN = 1000;
const stillInput = (): HeldInput => ({ move: { x: 0, y: 0 }, sprint: false, crouch: false });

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
    state = { ...state, ...change.patch };
    if (!change.facts?.length) return;
    const world = { ...state.world };
    for (const draft of change.facts) {
      const fact = {
        ...draft,
        eventId: allocateId(world, 'fact'),
        tick: state.tick,
        step: world.activeStep,
      };
      undelivered.push(fact);
      stepFacts.push(fact);
    }
    state = { ...state, world };
  };

  /** Delivers every fact once in allocation order, including facts it causes. */
  const deliverFacts = () => {
    let delivered = 0;
    for (let fact = undelivered.shift(); fact; fact = undelivered.shift()) {
      delivered += 1;
      if (delivered > MAX_FACTS_PER_DRAIN) throw new Error('Facts trigger each other endlessly');
      apply(rules.quests?.(state, fact));
      const processedThrough = idSequence(fact.eventId) ?? state.world.processedThrough;
      state = { ...state, world: { ...state.world, processedThrough } };
    }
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
      const change = rules.modal?.(state, command);
      if (!change) return { status: 'rejected', reason: 'illegal' };
      lastSeq = seq;
      stepFacts = [];
      apply(change);
      deliverFacts();
      revision += 1;
      publish();
      return { status: 'applied' };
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
      if (!canSaveVitals(state) || reasons.length === 0) return { ok: false, reason: 'illegal' };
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

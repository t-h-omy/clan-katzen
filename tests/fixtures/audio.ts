import type { Volumes } from '../../src/game/core/sound.ts';
import type { SoundKey } from '../../src/game/presentation/sound/keys.ts';
import { SOUND_KEYS } from '../../src/game/presentation/sound/keys.ts';
import { WebSound } from '../../src/game/presentation/sound/player.ts';

export const LOUD: Volumes = {
  master: 100,
  music: 100,
  effects: 100,
  ambience: 100,
  isMuted: false,
};
/** As fast as the sounds are written. Everything here lasts a fifth of a second. */
const [HERTZ, SAMPLES] = [24_000, 4800];

/** Moves like the real one, so that a jump can be told from a fade. */
class FakeParam {
  #moves: { from: number; to: number; startS: number; endS: number }[] = [];
  value = 1;
  cancelScheduledValues = () => this;
  setValueAtTime = (value: number, timeS: number) => {
    this.#moves.push({ from: value, to: value, startS: timeS, endS: timeS });
    return this;
  };
  linearRampToValueAtTime = (value: number, timeS: number) => {
    const last = this.#moves.at(-1);
    this.#moves.push({ from: last?.to ?? 0, to: value, startS: last?.endS ?? 0, endS: timeS });
    return this;
  };
  at(timeS: number): number {
    const move = this.#moves.findLast(({ startS }) => startS <= timeS);
    if (!move) return this.#moves[0]?.from ?? this.value;
    const { from, to, startS, endS } = move;
    return timeS >= endS ? to : from + ((to - from) * (timeS - startS)) / (endS - startS);
  }
}
interface Arrival {
  gain: number;
  /** To the left or to the right. */
  pan: number;
}
const NOTHING: Arrival = { gain: 0, pan: 0 };
/** Everything with the same wires as in a browser. A sound without one is not heard. */
class FakeNode {
  to: FakeNode | undefined;
  /** What it does to all that runs through it. */
  turn: (arrival: Arrival, timeS: number) => Arrival = (arrival) => arrival;
  /** How loud and from where something is heard that leaves here. */
  arrives(timeS: number): Arrival {
    return this.turn(this.to?.arrives(timeS) ?? NOTHING, timeS);
  }
  connect = <T extends FakeNode>(to: T): T => {
    this.to = to;
    return to;
  };
  disconnect = () => {
    this.to = undefined;
  };
}
class FakeGain extends FakeNode {
  gain = new FakeParam();
  override turn = ({ gain, pan }: Arrival, timeS: number) => ({
    gain: gain * this.gain.at(timeS),
    pan,
  });
}
class FakePanner extends FakeNode {
  pan = { value: 0 };
  override turn = ({ gain, pan }: Arrival) => ({ gain, pan: pan + this.pan.value });
}
class FakeBuffer {
  readonly #channels: Float32Array[];
  readonly seconds: number;
  constructor(channels: number, length: number, rate: number) {
    this.#channels = Array.from({ length: channels }, () => new Float32Array(length));
    this.seconds = length / rate;
  }
  copyToChannel = (samples: Float32Array, channel: number) => {
    this.#channels[channel]?.set(samples);
  };
  /** The sound in both ears, or nothing if they are empty or strangers to each other. */
  get key(): SoundKey | undefined {
    const [left, right] = [this.#channels[0]?.[0] ?? 0, this.#channels[1]?.[0] ?? 0];
    return left === -right ? SOUND_KEYS[left - 1] : undefined;
  }
}
class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  loop = false;
  playbackRate = { value: 1 };
  startAt: number | undefined;
  isOver = false;
  #onEnd: () => void = () => undefined;
  addEventListener = (_type: 'ended', listener: () => void) => {
    this.#onEnd = listener;
  };
  start = (at?: number) => {
    this.startAt = at;
  };
  stop = () => {
    if (this.isOver) return;
    this.isOver = true;
    this.#onEnd();
  };
  get key() {
    return this.buffer?.key;
  }
  override arrives(timeS: number) {
    return this.isOver ? NOTHING : super.arrives(timeS);
  }
}
/** What can be heard leaves here. */
class FakeEnd extends FakeNode {
  override arrives = () => ({ gain: 1, pan: 0 });
}

/** Everything that the browser would do with the sound, without a browser. */
export function fakeAudio({ refuses = false, random = (): number => 0 } = {}) {
  const ordered: SoundKey[] = [];
  const sources: FakeSource[] = [];
  const now = { s: 0 };
  const browser = {
    refuses,
    isMute: false,
    opened: 0,
    closed: 0,
    /** What the device is doing now. */
    state: undefined as AudioContextState | undefined,
    hasNoWorker: false,
    rendererFails: false,
    isFull: false,
    /** What the browser does with it by itself. */
    turn: undefined as ((state: AudioContextState) => void) | undefined,
  };
  let listeners: (() => void)[] = [];
  const openContext = () => {
    if (browser.refuses) throw new Error('no device');
    browser.opened += 1;
    listeners = [];
    const own: FakeSource[] = [];
    const context = {
      state: 'suspended' as AudioContextState,
      get currentTime() {
        return now.s;
      },
      destination: new FakeEnd(),
      createGain: () => new FakeGain(),
      createStereoPanner: () => new FakePanner(),
      createBufferSource: () => {
        const source = new FakeSource();
        sources.push(source);
        own.push(source);
        return source;
      },
      createBuffer: (channels: number, length: number, rate: number) => {
        if (browser.isFull) throw new Error('no memory');
        return new FakeBuffer(channels, length, rate);
      },
      addEventListener: (_type: 'statechange', listener: () => void) => listeners.push(listener),
      // Some browsers never answer.
      resume: () => (browser.isMute ? new Promise<void>(() => undefined) : to('running')),
      suspend: () => to('suspended'),
      close: () => {
        browser.closed += 1;
        return Promise.resolve();
      },
    };
    const to = (state: AudioContextState) => {
      context.state = state;
      browser.state = state;
      if (state === 'closed') for (const source of own) source.isOver = true;
      for (const listener of listeners) listener();
      return Promise.resolve();
    };
    browser.turn = (state) => void to(state);
    return context as unknown as AudioContext;
  };
  const openRenderer = () => {
    if (browser.hasNoWorker) throw new Error('no worker');
    return {
      render: (key: SoundKey) => {
        ordered.push(key);
        // Which sound it is can be read from what it holds.
        const own = SOUND_KEYS.indexOf(key) + 1;
        const ears = [own, -own].map((value) => new Float32Array(SAMPLES).fill(value));
        return browser.rendererFails
          ? Promise.reject(new Error('not rendered'))
          : Promise.resolve(ears);
      },
      close: () => undefined,
    };
  };
  const sound = new WebSound({ openContext, openRenderer, random });
  /** Time goes by, and what has come to its end is over. */
  const pass = (seconds: number) => {
    now.s += seconds;
    for (const source of sources) {
      const { loop, startAt = 0, buffer, playbackRate } = source;
      const endS = startAt + (buffer?.seconds ?? 0) / playbackRate.value;
      if (!loop && endS <= now.s) source.stop();
    }
  };
  /** Everything that is heard right now, or will be as soon as its time has come. */
  const heard = () =>
    sources.flatMap((source) => {
      const { key, isOver, loop, startAt = 0, playbackRate, buffer } = source;
      const { gain, pan } = source.arrives(now.s);
      if (isOver || gain === 0) return [];
      const hertz = ((buffer ? SAMPLES / buffer.seconds : 0) * playbackRate.value) / HERTZ;
      return [{ key, gain, pan, isLoop: loop, inS: Math.max(0, startAt - now.s), pitch: hertz }];
    });
  return { sound, browser, ordered, sources, now, pass, heard };
}

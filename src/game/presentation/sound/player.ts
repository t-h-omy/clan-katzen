import type {
  Bus,
  Cue,
  Footfall,
  Signal,
  SoundFrame,
  Sounding,
  SoundPlayer,
  SoundState,
  Volumes,
} from '../../core/sound.ts';
import { AMBIENCES, BUSES } from '../../core/sound.ts';
import type { SoundKey } from './keys.ts';
import { CUE_KEYS, variantsOf } from './keys.ts';
import type { Voice } from './mixer.ts';
import { busOf, CROSSFADE_S, Fader, isAudible, levelsOf, Voices } from './mixer.ts';
import type { Renderer } from './renderer.ts';
import { createRenderer } from './renderer.ts';
import { RATE } from './tape.ts';

export interface Devices {
  openContext: () => AudioContext;
  openRenderer: () => Renderer;
  /** Only for what nobody has to be able to repeat, such as the next bird. */
  random: () => number;
}
/** How fast the music steps back for a panel, and how fast everything does for another window. */
const [DUCK_S, QUICK_S] = [0.25, 0.1];
/** A browser that refuses sound may never answer. */
const PATIENCE_MS = 1500;
/** Every other paw comes down softer. */
const SOFT_PAW = 0.72;
/** Between two calls of a bird or an owl. */
const PAUSE_S = { bird: [3.5, 9], owl: [14, 26] } as const;
/** Pieces that are kept, so that the way between camp and forest renders nothing twice. */
const KEPT_PIECES = 2;

interface Loop {
  source: AudioBufferSourceNode;
  node: GainNode;
  fader: Fader;
}
interface Playing extends Voice {
  stop: () => void;
}

/** Sound of the browser. Whatever fails here fails silently, and the game goes on. */
export class WebSound implements SoundPlayer {
  readonly #devices: Devices;
  readonly #listeners = new Set<() => void>();
  readonly #buffers = new Map<SoundKey, AudioBuffer>();
  readonly #ordered = new Set<SoundKey>();
  readonly #loops = new Map<SoundKey, Loop>();
  readonly #voices = new Voices<Playing>();
  readonly #variants = new Map<Cue, number>();
  #volumes: Volumes = { master: 0, music: 0, effects: 0, ambience: 0, isMuted: true };
  #context: AudioContext | undefined;
  #buses: Record<'master' | Bus, { node: GainNode; fader: Fader }> | undefined;
  #renderer: Renderer | undefined;
  #state: SoundState = 'waiting';
  #hush: SoundFrame['hush'];
  #isAway = false;
  /** Some press has allowed the browser to play. */
  #isAllowed = false;
  /** On the clock of the context, like everything that starts. */
  #callAt: number | undefined;
  #paws = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(devices: Partial<Devices> = {}) {
    this.#devices = {
      openContext: () => new AudioContext(),
      openRenderer: createRenderer,
      random: Math.random,
      ...devices,
    };
  }

  state = (): SoundState => this.#state;
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #tell(state: SoundState): void {
    if (this.#state === state) return;
    this.#state = state;
    for (const listener of this.#listeners) listener();
  }

  /** Somebody is there and wants to hear something. */
  #isWanted(): boolean {
    return !this.#isAway && isAudible(this.#volumes);
  }

  /** The context while it can be heard. */
  #live(): AudioContext | undefined {
    const context = this.#context;
    return context?.state === 'running' && this.#isWanted() ? context : undefined;
  }

  wake(): void {
    this.#isAllowed = true;
    this.#settle();
  }

  retry(): void {
    this.#bury();
    if (this.#state === 'failed' && !this.#context) this.#state = 'waiting';
    this.wake();
  }

  setVolumes(volumes: Volumes): void {
    this.#volumes = volumes;
    this.#settle();
  }

  setAway(isAway: boolean): void {
    if (this.#isAway === isAway) return;
    this.#isAway = isAway;
    this.#settle();
  }

  /** A device that the browser has closed never plays again. */
  #bury(): void {
    if (this.#context?.state === 'closed') this.#stop();
  }

  /** Starts, silences or wakes up everything, whichever is right now. */
  #settle(): void {
    this.#bury();
    const isWanted = this.#isWanted();
    // What has failed completely only begins again if the player asks for it.
    const mayOpen = isWanted && this.#isAllowed && this.#state !== 'failed';
    const context = this.#context ?? (mayOpen ? this.#open() : undefined);
    if (!context) return;
    clearTimeout(this.#timer);
    this.#level(QUICK_S);
    if (!isWanted) {
      this.#timer = setTimeout(() => {
        context.suspend().catch(() => undefined);
      }, QUICK_S * 1500);
    } else if (context.state !== 'running') this.#resume(context);
  }

  #open(): AudioContext | undefined {
    try {
      const context = this.#devices.openContext();
      this.#context = context;
      const bus = (to: AudioNode) => {
        const node = context.createGain();
        node.connect(to);
        return { node, fader: new Fader(node.gain, 0) };
      };
      const master = bus(context.destination);
      const { node } = master;
      this.#buses = { master, music: bus(node), effects: bus(node), ambience: bus(node) };
      context.addEventListener('statechange', () => {
        if (context.state === 'running') this.#tell('on');
      });
      this.#renderer = this.#devices.openRenderer();
      for (const key of CUE_KEYS) this.#order(key);
      return context;
    } catch {
      this.#fail();
      return undefined;
    }
  }

  /** Gives everything back, so that the player can start it again. */
  #fail(): void {
    this.#stop();
    this.#tell('failed');
  }

  #resume(context: AudioContext): void {
    const check = () => {
      if (this.#isAway || this.#context !== context) return;
      this.#tell(context.state === 'running' ? 'on' : 'failed');
    };
    context.resume().then(check, check);
    this.#timer = setTimeout(check, PATIENCE_MS);
  }

  /** Asks for a sound once. Until it is there, it is simply missing. */
  #order(key: SoundKey): void {
    const [context, renderer] = [this.#context, this.#renderer];
    if (!context || !renderer || this.#buffers.has(key) || this.#ordered.has(key)) return;
    this.#ordered.add(key);
    const keep = (channels: Awaited<ReturnType<Renderer['render']>>) => {
      const [{ length } = { length: 0 }] = channels;
      if (this.#context !== context || length === 0) return;
      this.#ordered.delete(key);
      const buffer = context.createBuffer(channels.length, length, RATE);
      channels.forEach((channel, index) => {
        buffer.copyToChannel(channel, index);
      });
      this.#buffers.set(key, buffer);
    };
    renderer
      .render(key)
      .then(keep)
      .catch(() => {
        if (this.#renderer === renderer) this.#fail();
      });
  }

  show(frame: SoundFrame): void {
    this.#hush = frame.hush;
    const context = this.#live();
    if (!context) return;
    this.#level(DUCK_S);
    for (const sounding of frame.cues) this.#start(context, sounding);
    this.#loop(context, frame);
    this.#call(context, frame.caller);
  }

  step({ material, tread }: Footfall): void {
    const context = this.#live();
    if (!context) return;
    this.#paws += 1;
    this.#start(context, { cue: `${material}.${tread}`, gain: this.#paws % 2 ? 1 : SOFT_PAW });
  }

  play(cue: Signal): void {
    const context = this.#live();
    if (context) this.#start(context, { cue });
  }

  #level(seconds: number): void {
    const [context, buses] = [this.#context, this.#buses];
    if (!context || !buses) return;
    const levels = levelsOf(this.#volumes, this.#hush);
    for (const bus of BUSES) buses[bus].fader.move(levels[bus], context.currentTime, seconds);
    const master = this.#isWanted() ? levels.master : 0;
    buses.master.fader.move(master, context.currentTime, seconds);
  }

  #start(
    context: AudioContext,
    { cue, delayMs = 0, gain = 1, pitch = 1, pan = 0 }: Sounding & { pan?: number },
  ): void {
    const bus = this.#buses?.[busOf(cue)];
    const last = this.#variants.get(cue) ?? -1;
    const count = variantsOf(cue);
    // Never the same one twice in a row, if there are several.
    const jump = count > 2 ? 1 + Math.floor(this.#devices.random() * (count - 1)) : 1;
    const variant = (last + jump) % count;
    const buffer = this.#buffers.get(`cue/${cue}/${variant}`);
    if (!bus || !buffer) return;
    const startS = context.currentTime + delayMs / 1000;
    const { isHeard, evicted } = this.#voices.admit(cue, startS * 1000);
    evicted?.stop();
    if (!isHeard) return;
    this.#variants.set(cue, variant);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    const loudness = context.createGain();
    loudness.gain.value = gain;
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    source.connect(loudness).connect(panner).connect(bus.node);
    const voice: Playing = {
      cue,
      stop: () => {
        source.stop();
      },
    };
    this.#voices.add(voice);
    source.addEventListener('ended', () => {
      this.#voices.remove(voice);
      panner.disconnect();
    });
    source.start(startS);
  }

  /** Lets music and surroundings fade to what is wanted now. */
  #loop(context: AudioContext, { music, ambience }: SoundFrame): void {
    const wanted = new Map<SoundKey, number>();
    if (music && this.#volumes.music > 0) wanted.set(`music/${music}`, 1);
    for (const name of this.#volumes.ambience > 0 ? AMBIENCES : []) {
      const level = ambience[name] ?? 0;
      if (level > 0) wanted.set(`ambience/${name}`, level);
    }
    const { currentTime } = context;
    for (const [key, { source, node, fader }] of this.#loops) {
      fader.move(wanted.get(key) ?? 0, currentTime, CROSSFADE_S);
      if (fader.goal > 0 || fader.at(currentTime) > 0) continue;
      source.stop();
      node.disconnect();
      this.#loops.delete(key);
    }
    for (const [key, level] of wanted) {
      if (this.#loops.has(key)) continue;
      const buffer = this.#buffers.get(key);
      const bus = this.#buses?.[key.startsWith('music/') ? 'music' : 'ambience'];
      if (!buffer || !bus) {
        this.#order(key);
        continue;
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const node = context.createGain();
      source.connect(node).connect(bus.node);
      const fader = new Fader(node.gain, 0);
      fader.move(level, currentTime, CROSSFADE_S);
      source.start();
      this.#loops.set(key, { source, node, fader });
      this.#forget(key);
    }
  }

  /** Keeps only the newest pieces of music, because each of them takes several megabytes. */
  #forget(key: SoundKey): void {
    const buffer = this.#buffers.get(key);
    if (!buffer || !key.startsWith('music/')) return;
    // Moves it to the end, where the newest are.
    this.#buffers.delete(key);
    this.#buffers.set(key, buffer);
    const pieces = [...this.#buffers.keys()].filter((name) => name.startsWith('music/'));
    for (const old of pieces.slice(0, -KEPT_PIECES)) this.#buffers.delete(old);
  }

  /** A bird or an owl now and then, each time from somewhere else. */
  #call(context: AudioContext, caller: SoundFrame['caller']): void {
    if (!caller) {
      this.#callAt = undefined;
      return;
    }
    const { random } = this.#devices;
    const [least, most] = PAUSE_S[caller];
    this.#callAt ??= context.currentTime + least + random() * (most - least);
    if (context.currentTime < this.#callAt) return;
    this.#callAt = undefined;
    const from = { gain: 0.35 + random() * 0.65, pan: random() * 1.6 - 0.8 };
    this.#start(context, { cue: caller, ...from, pitch: 0.94 + random() * 0.12 });
  }

  #stop(): void {
    clearTimeout(this.#timer);
    this.#renderer?.close();
    this.#renderer = undefined;
    const context = this.#context;
    this.#context = undefined;
    this.#buses = undefined;
    this.#callAt = undefined;
    this.#loops.clear();
    this.#voices.clear();
    this.#ordered.clear();
    context?.close().catch(() => undefined);
  }
}

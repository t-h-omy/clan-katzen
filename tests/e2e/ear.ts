import type { Page } from '@playwright/test';
import type { SoundKey } from '../../src/game/presentation/sound/keys.ts';
import { CUE_KEYS, SOUND_KEYS } from '../../src/game/presentation/sound/keys.ts';
import { render } from '../../src/game/presentation/sound/library.ts';

interface Heard {
  isLoop: boolean;
  length: number;
  /** Values at some places. They tell every sound from all others. */
  mark: number[];
}
interface Ear {
  begun: Heard[];
  /** Devices that the page has asked for. */
  devices: number;
  /** Makes the browser refuse the next ones. */
  isBroken: boolean;
  level: () => number;
}

/** Samples of the left ear that are compared. */
const PLACES = Array.from({ length: 32 }, (_, at) => at * 97 + 400);
const LOOP_KEYS = SOUND_KEYS.filter((key) => !CUE_KEYS.includes(key));
/** What each sound should be like, made here once more. */
const known = new Map<SoundKey, Pick<Heard, 'length' | 'mark'>>();
function wantedOf(key: SoundKey) {
  const { left } = render(key);
  const wanted = { length: left.length, mark: PLACES.map((place) => left[place] ?? 0) };
  known.set(key, wanted);
  return wanted;
}
/** The name of a sound that has left the page, without the number of its variant. */
function nameOf({ isLoop, length, mark }: Heard): string {
  const found = (isLoop ? LOOP_KEYS : CUE_KEYS).find((key) => {
    const wanted = known.get(key) ?? wantedOf(key);
    const isNear = (value: number, at: number) => Math.abs(value - (mark[at] ?? 0)) < 0.001;
    return wanted.length === length && wanted.mark.every(isNear);
  });
  return found?.replace(/^cue\/|\/\d+$/g, '') ?? `unknown sound of ${String(length)} samples`;
}

/**
 * Listens to what really leaves the page, although nobody hears the test. Call it before the
 * page loads.
 */
export async function listenTo(page: Page, { isBroken = false } = {}) {
  await page.addInitScript(
    ([broken, places]) => {
      const ear: Ear = { begun: [], devices: 0, isBroken: broken, level: () => 0 };
      (window as unknown as { ear: Ear }).ear = ear;
      const Real = AudioContext;
      window.AudioContext = class extends Real {
        constructor(options?: AudioContextOptions) {
          if (ear.isBroken) throw new DOMException('no device', 'NotSupportedError');
          super(options);
          ear.devices += 1;
        }
      };
      type Connect = (this: AudioNode, to: AudioNode) => AudioNode;
      // eslint-disable-next-line @typescript-eslint/unbound-method
      const connect = AudioNode.prototype.connect as Connect;
      const listen: Connect = function (to) {
        if (!(to instanceof AudioDestinationNode)) return connect.call(this, to);
        const meter = this.context.createAnalyser();
        meter.fftSize = 4096;
        const samples = new Float32Array(meter.fftSize);
        ear.level = () => {
          if (this.context.state !== 'running') return 0;
          meter.getFloatTimeDomainData(samples);
          return Math.sqrt(samples.reduce((sum, value) => sum + value ** 2, 0) / samples.length);
        };
        connect.call(this, meter);
        return connect.call(meter, to);
      };
      AudioNode.prototype.connect = listen as typeof AudioNode.prototype.connect;
      // eslint-disable-next-line @typescript-eslint/unbound-method
      const { start } = AudioBufferSourceNode.prototype;
      AudioBufferSourceNode.prototype.start = function (...times) {
        const samples = this.buffer?.getChannelData(0) ?? new Float32Array(0);
        const mark = places.map((place) => samples[place] ?? 0);
        ear.begun.push({ isLoop: this.loop, length: samples.length, mark });
        start.apply(this, times);
      };
    },
    [isBroken, PLACES] as const,
  );
  const ask = <T>(question: (ear: Ear) => T): Promise<T> =>
    page.evaluate<T>(`(${question.toString()})(window.ear)`);
  return {
    level: () => ask((ear) => ear.level()),
    devices: () => ask((ear) => ear.devices),
    /** Names of the short sounds since the last question, in order. */
    cues: async () => {
      const begun = await ask((ear) => {
        const short = ear.begun.filter(({ isLoop }) => !isLoop);
        ear.begun = ear.begun.filter(({ isLoop }) => isLoop);
        return short;
      });
      return begun.map(nameOf);
    },
    /** Names of all pieces and surroundings that have begun so far. */
    loops: async () =>
      (await ask((ear) => ear.begun.filter(({ isLoop }) => isLoop))).map(nameOf).sort(),
    repair: () =>
      ask((ear) => {
        ear.isBroken = false;
      }),
  };
}

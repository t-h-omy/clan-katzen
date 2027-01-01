import type { SoundKey } from './keys.ts';
import { render } from './library.ts';
import type { Channels } from './tape.ts';
import { channelsOf } from './tape.ts';

/** What comes back for each key. */
export interface Rendered {
  key: SoundKey;
  channels: Channels;
}

/** Renders beside the game, so that no picture comes late for it. */
self.addEventListener('message', ({ data: key }: MessageEvent<SoundKey>) => {
  const rendered: Rendered = { key, channels: channelsOf(render(key)) };
  self.postMessage(rendered, { transfer: rendered.channels.map(({ buffer }) => buffer) });
});

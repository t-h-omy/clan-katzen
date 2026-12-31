import { startPlay } from '../../src/app/game.ts';
import type { RunningPlay } from '../../src/app/play.ts';
import type { Vec2 } from '../../src/game/core/state.ts';
import { memoryBackend } from '../../src/game/persistence/backend.ts';
import { createSlotStore } from '../../src/game/persistence/slot-store.ts';
import { sliceGame } from './game.ts';
import { codecFixture } from './saves.ts';

/** A running game with its save in slot one. Exported files are kept. */
export async function setup(state = sliceGame()) {
  const store = createSlotStore(memoryBackend(), codecFixture());
  const created = await store.create('1', 0, state, false);
  if (!created.ok) throw new Error(`fixture save failed: ${created.details.join(', ')}`);
  const files: Uint8Array[] = [];
  const play = startPlay(state, {
    store,
    slotId: '1',
    revision: created.revision,
    options: {
      zoom: 1,
      motion: true,
      outline: false,
      awards: true,
      sprint: 'hold',
      sneak: 'toggle',
    },
    touch: true,
    download: (file) => files.push(file.bytes),
  });
  return { play, state, files, store };
}
/** A press on this spot of the world that is over at once. */
export function pressAt(play: RunningPlay, pos: Vec2): void {
  const aim = play.aimAt(pos);
  if (aim !== undefined) play.pointAt(aim);
}

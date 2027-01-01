import { startPlay } from '../../src/app/game.ts';
import type { RunningPlay } from '../../src/app/play.ts';
import type { GameState, Vec2 } from '../../src/game/core/state.ts';
import { memoryBackend } from '../../src/game/persistence/backend.ts';
import { createSlotStore } from '../../src/game/persistence/slot-store.ts';
import type { Action } from '../../src/ui/bindings.ts';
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
      trail: 8,
    },
    touch: true,
    download: (file) => files.push(file.bytes),
  });
  return { play, state, files, store };
}
/** The keys for each direction of the arrow, clockwise from north. */
const KEYS: readonly (readonly Action[])[] = [
  ['up'],
  ['up', 'right'],
  ['right'],
  ['right', 'down'],
  ['down'],
  ['down', 'left'],
  ['left'],
  ['left', 'up'],
];

/** The game with a hand on its keys. A press is over at once. */
export async function begin(state?: GameState) {
  const { play, ...rest } = await setup(state);
  let ms = 0;
  const run = (steps = 1) => {
    for (let count = 0; count < steps; count += 1) play.frame((ms += 50));
  };
  const press = (action: Action) => {
    play.press(action, action);
    play.release(action);
  };
  let held: readonly Action[] = [];
  const hold = (keys: readonly Action[]) => {
    for (const key of held) if (!keys.includes(key)) play.release(key);
    for (const key of keys) if (!held.includes(key)) play.press(key, key);
    held = keys;
  };
  /** Walks as someone does who looks at nothing but the arrow. */
  const followArrow = (until: () => boolean) => {
    for (let left = 600; left > 0 && !until(); left -= 1) {
      hold(KEYS[play.view().bearing] ?? []);
      run(2);
    }
    hold([]);
    if (!until()) throw new Error('the arrow leads nowhere');
  };
  /** The picture of this moment. */
  const look = () => play.frame(ms);
  play.frame(0);
  run();
  return { play, run, look, press, hold, followArrow, ...rest };
}

/** A press on this spot of the world that is over at once. */
export function pressAt(play: RunningPlay, pos: Vec2): void {
  const aim = play.aimAt(pos);
  if (aim !== undefined) play.pointAt(aim);
}

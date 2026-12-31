import type { TextKey } from '../../game/content/de.ts';
import { text } from '../../game/content/de.ts';
import type { Id } from '../../game/core/ids.ts';
import type { Atlas } from './port.ts';

export const isCat = ({ npcs }: Atlas, id: Id): boolean => npcs.some((npc) => npc.id === id);

/** A cat of the clan as the interface names and shows it. */
export function catOf({ npcs }: Atlas, id: Id) {
  const npc = npcs.find((entry) => entry.id === id);
  if (!npc) throw new Error(`Missing cat ${id}`);
  // The content check guarantees both texts.
  return {
    look: npc.look,
    isYoung: npc.role === 'kit',
    name: text(npc.nameKey as TextKey),
    role: text(npc.roleKey as TextKey),
  };
}

import type { Balance } from '../core/balance.ts';
import type { ContentPack } from '../core/content.ts';
import type { Id } from '../core/ids.ts';
import type { GameState, NpcState, Role } from '../core/state.ts';

type Cats = Readonly<GameState['npcs']>;

/** GDD §6.7: they eat first, and nobody may eat what they still need. */
const CARED_FOR: readonly Role[] = ['kit', 'elder', 'queen'];

/** All cats of a new game, each at its nest, well fed and healthy. */
export function createCats(
  { npcs, sockets }: Pick<ContentPack, 'npcs' | 'sockets'>,
  { food }: Balance,
): GameState['npcs'] {
  return Object.fromEntries(
    npcs.map(({ id, role, clan, nest }): [Id, NpcState] => {
      const spot = sockets.find((socket) => socket.id === nest);
      if (!spot) throw new Error(`Missing nest ${nest}`);
      const cat: NpcState = {
        id,
        role,
        clan,
        pos: { zone: spot.zone, x: spot.x, y: spot.y },
        facing: { x: 0, y: 1 },
        gait: 'idle',
        nourishment: food.startNourishment,
        fedToday: false,
        hp: 100,
        injury: 'none',
        activity: 'idle',
        memories: [],
      };
      return [id, cat];
    }),
  );
}

const inOrderOfId = (a: NpcState, b: NpcState) => (a.id < b.id ? -1 : 1);

/** Cats that live from the pile. */
export const clanCats = (npcs: Cats): NpcState[] =>
  Object.values(npcs)
    .filter(({ clan }) => clan === 'thunder')
    .sort(inOrderOfId);

/** The young, the old, the queen, and every injured cat. */
export const isInNeed = ({ role, injury }: NpcState): boolean =>
  CARED_FOR.includes(role) || injury !== 'none';

/**
 * Order at a common meal. First those the clan cares for, then the injured, then
 * everyone else. In each group the worst fed come first, so that a shortage never
 * always hits the same cats. The ID settles the rest.
 */
export const mealOrder = (cats: readonly NpcState[]): NpcState[] => {
  const rank = (cat: NpcState) => (CARED_FOR.includes(cat.role) ? 0 : isInNeed(cat) ? 1 : 2);
  return [...cats].sort(
    (a, b) => rank(a) - rank(b) || (a.nourishment ?? 0) - (b.nourishment ?? 0) || inOrderOfId(a, b),
  );
};

/** Each day with a meal makes a cat stronger, each day without one weaker. */
export const afterDay = (cat: NpcState, hasEaten: boolean, { food }: Balance): NpcState => {
  const nourishment = (cat.nourishment ?? food.startNourishment) + (hasEaten ? 1 : -1);
  return { ...cat, nourishment: Math.min(food.maxNourishment, Math.max(0, nourishment)) };
};

/** Whoever has rested under the healer's care is well again at dawn. */
export const afterRest = (cat: NpcState): NpcState =>
  cat.activity === 'recovering' ? { ...cat, injury: 'none', activity: 'idle' } : cat;

/** Weak, injured and otherwise engaged cats bring nothing home. */
export const canHunt = (cat: NpcState | undefined): boolean =>
  cat !== undefined && cat.injury === 'none' && cat.nourishment !== 0 && !cat.binding;

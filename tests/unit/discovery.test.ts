import { describe, expect, it } from 'vitest';
import { createDiscovery } from '../../src/game/systems/discovery.ts';
import { createSession } from '../../src/game/systems/session.ts';
import { sliceGame } from '../fixtures/game.ts';

const places = [
  { id: 'near', zone: 'camp', x: 16, y: 10 },
  { id: 'beyond', zone: 'camp', x: 16.1, y: 10 },
  { id: 'elsewhere', zone: 'sand', x: 10, y: 10 },
] as const;

describe('discovery', () => {
  it('finds a place in range once and reports it', () => {
    const state = sliceGame();
    state.player.pos = { zone: 'camp', x: 10, y: 10 };
    const session = createSession(state, { interactions: createDiscovery(places, 6) }, 1);
    const found = () =>
      session.step().facts.flatMap((fact) => (fact.type === 'placeFound' ? [fact.payload] : []));
    expect(found()).toEqual([{ place: 'near' }]);
    expect(found()).toEqual([]);
    expect(session.snapshot().world.discoveries).toEqual(['near']);
  });
});

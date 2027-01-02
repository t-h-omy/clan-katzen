import { expect, it } from 'vitest';
import { createWaysOut } from '../../src/app/ways-out.ts';
import { content } from '../../src/game/content/index.ts';
import { seatsOf } from '../../src/game/world/portals.ts';

const behind = createWaysOut(content);

it('names the zone behind each passage to whoever stands in front of it', () => {
  expect(content.portals.length).toBeGreaterThan(10);
  for (const portal of content.portals) {
    const zone = content.zones.find(({ id }) => id === portal.zone);
    const other = content.portals.find(({ id }) => id === portal.to);
    if (!zone) throw new Error(`no zone ${portal.zone}`);
    const [seat] = seatsOf(portal, zone);
    expect(behind({ zone: portal.zone, ...seat })?.id, portal.id).toBe(other?.zone);
  }
});

it('knows an answer everywhere', () => {
  for (const { id, width, height } of content.zones) {
    expect(behind({ zone: id, x: width / 2, y: height / 2 }), id).toBeDefined();
  }
});

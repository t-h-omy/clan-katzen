import type { ActivityWindow, PreyDef } from '../core/content.ts';
import type { PreyKind, ZoneId } from '../core/state.ts';

const species = (
  id: PreyKind,
  [portions, radius, fleeSpeed]: [number, number, number],
  habitats: ZoneId[],
  window: ActivityWindow,
): PreyDef => ({ id, labelKey: `prey.${id}`, portions, radius, fleeSpeed, habitats, window });

export const prey: PreyDef[] = [
  species('mouse', [1, 4, 4.2], ['sand', 'oak', 'pine'], 'always'),
  species('vole', [1, 3.5, 4], ['oak', 'creek', 'wind'], 'day'),
  species('squirrel', [2, 5, 5.5], ['oak', 'pine'], 'day'),
  species('thrush', [2, 5.5, 5.5], ['oak', 'creek'], 'twilight'),
  species('sparrow', [1, 5, 5.5], ['sand', 'oak', 'wind'], 'day'),
  species('rabbit', [3, 6.5, 7], ['wind', 'oak'], 'twilight'),
  species('frog', [1, 3, 3.5], ['creek', 'river', 'shadow'], 'rainOrEvening'),
  // River is the fallback habitat from the catalog, so the zone is never empty.
  species('shrew', [1, 3.5, 4.5], ['pine', 'shadow', 'sand', 'river'], 'always'),
];

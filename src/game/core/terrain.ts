/** Tile layers store an index into these tables. Append only, because maps refer to positions. */
export const GROUNDS = [
  'grass',
  'meadow',
  'leaves',
  'needles',
  'sand',
  'path',
  'gravel',
  'mud',
  'den',
  'shallow',
  'deep',
] as const;
export type Ground = (typeof GROUNDS)[number];

export const DETAILS = [
  'none',
  'tree',
  'pine',
  'oak',
  'bush',
  'fern',
  'reeds',
  'gorse',
  'bramble',
  'rock',
  'cliff',
  'fence',
  'root',
  'log',
  'stump',
  'signpost',
  'thorns',
  'nest',
] as const;
export type Detail = (typeof DETAILS)[number];

export interface DetailRule {
  solid?: true;
  /** Hides a crouching cat. */
  cover?: true;
  /** Drawn above cats. */
  canopy?: true;
}

/** Seasons change the look of a tile, never these rules. */
export const DETAIL_RULES: Record<Detail, DetailRule> = {
  none: {},
  tree: { solid: true, canopy: true },
  pine: { solid: true, canopy: true },
  oak: { solid: true, canopy: true },
  bush: { cover: true },
  fern: { cover: true },
  reeds: { cover: true },
  gorse: { cover: true },
  bramble: { solid: true },
  rock: { solid: true },
  cliff: { solid: true },
  fence: { solid: true },
  root: { solid: true },
  log: { solid: true },
  stump: { solid: true },
  signpost: { solid: true },
  thorns: {},
  nest: {},
};

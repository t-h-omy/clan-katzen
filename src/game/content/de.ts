/** All player-facing German text. Keys are stable, values are plain text. */
export const de = {
  'app.title': 'Clan-Katzen',
  'app.tagline': 'Ein Leben im Wald, Tag für Tag.',
  'app.stageFailed': 'Die Grafik konnte nicht starten. Lade die Seite neu.',
  'zone.camp': 'DonnerClan-Lager',
  'zone.sand': 'Sandkuhle',
  'zone.oak': 'Eichenwald',
  'zone.creek': 'Farnbach',
  'zone.river': 'FlussClan-Grenze',
  'zone.wind': 'WindClan-Grenze',
  'zone.pine': 'Kiefernwald',
  'zone.shadow': 'SchattenClan-Grenze',
  'zone.clearing': 'Baumgeviert',
  'prey.mouse': 'Maus',
  'prey.vole': 'Wühlmaus',
  'prey.squirrel': 'Eichhörnchen',
  'prey.thrush': 'Drossel',
  'prey.sparrow': 'Spatz',
  'prey.rabbit': 'Kaninchen',
  'prey.frog': 'Frosch',
  'prey.shrew': 'Spitzmaus',
} as const;

export type TextKey = keyof typeof de;

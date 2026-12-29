/** All player-facing German text. Keys are stable, values are plain text. */
export const de = {
  'app.title': 'Clan-Katzen',
  'app.tagline': 'Ein Leben im Wald, Tag für Tag.',
  'app.stageFailed': 'Die Grafik konnte nicht starten. Lade die Seite neu.',
} as const;

export type TextKey = keyof typeof de;

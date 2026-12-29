# Das Herz des DonnerClans

Ein eigenständiges, offline spielbares Katzen-Abenteuer. Diese erste spielbare
Slice ist ein Tutorial im Wald: Lerne Eichenblick kennen, fange Frischbeute,
prüfe eine Clangrenze und bringe deine Beute zurück ins Lager.

## Losspielen

```sh
npm install
npm run dev
```

Steuere die Katze mit **WASD** oder den **Pfeiltasten** und drücke **E**, um mit
Mentorin, Beute, Grenze oder Lager zu interagieren. Auf schmalen Bildschirmen
stehen Richtungstasten zur Verfügung. Fortschritt und Erinnerungen werden
lokal in IndexedDB gespeichert; nach dem ersten Laden kann die installierbare
PWA offline gestartet werden.

## Entwicklung und Tests

```sh
npm test
npm run build
npm run test:e2e
```

Playwright benötigt Chromium. Bei Bedarf kann es mit
`npx playwright install chromium` installiert werden.

## Umfang

Das Repository enthält den Anfang eines Spiels, nicht bereits die vollständige
6–10-stündige Geschichte. Der Prototyp legt den Stack mit TypeScript, Phaser 3,
React, Vite, PWA, IndexedDB, Vitest und Playwright an. Weitere geplante
Spielsysteme sind NPC-Tagesroutinen, Clanversorgung und Verletzungen,
Jahreszeitenereignisse, Beziehungen, Versammlungen, Träume und eine
ausgearbeitete Handlung.

Alle Figuren, Texte und Grafiken dieses Prototyps sind neu erstellt. Das
Projekt ist ein inoffizielles Fanprojekt ohne kommerzielle Nutzung; eine
Veröffentlichung erfordert vorab eine Prüfung der Rechte an Warrior Cats und
den Clan-Namen. Eine eigenständige IP beziehungsweise eine Branding-Schicht
ist nicht Teil dieses ersten Prototyps.
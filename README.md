# Clan-Katzen

Ein 2D-Echtzeit-Adventure und eine Clan-Lebenssimulation für eine Person. Der erste Tag ist spielbar: von der eigenen Katze über die Ernennung und die erste Jagd bis zum zweiten Morgen, mit eigener Grafik, Musik und eigenen Geräuschen. Dort endet die Geschichte vorläufig. Was schon läuft, steht im [Fortschritt](docs/IMPLEMENTATION_STATUS.md).

**Stand** · [Masterprompt 02 – Der erste spielbare Tag](docs/planning/MASTERPROMPT_02.md) ist umgesetzt. Der [Prüfbericht](docs/planning/TEST_REPORT_02.md) nennt Belege und offene Punkte. Drei Vorgaben gelten dauerhaft: Kinder lernen das Spiel in der ersten Minute, es stürzt nicht ab, und ein Android-Handy der Mittelklasse zeigt stabil 60 Bilder je Sekunde. Zur Abnahme fehlt vor allem eine Person, die den Tag spielt, ohne die Bedienung zu kennen. Der [Planungsstand](docs/planning/STATUS.md) erklärt, wie es weitergeht.

- [GDD v1.1](docs/design/GDD.md) und [offene Produktentscheidungen](docs/design/GDD_REVIEW.md)
- [Prüfung der sechs GitHub-PRs](docs/planning/GITHUB_REVIEW.md) und [Prüfbericht zur Planung](docs/planning/REVIEW_REPORT.md)
- [Erster spielbarer Abschnitt](docs/planning/VERTICAL_SLICE.md) und [Umsetzungsplan](docs/planning/IMPLEMENTATION_PLAN.md)
- [Dokumentation](docs/README.md) und [Entwicklungsregeln](AGENTS.md)

Vorgesehen sind TypeScript, Phaser 3, React, Vite, IndexedDB, Vitest, Playwright und eine offline nutzbare PWA. Die [Architektur](docs/architecture/ARCHITECTURE.md) trennt Spielregeln, Darstellung und Bedienung.

## Lokal starten und prüfen

Benötigt Node 24.22.1 oder neuer aus der 24er-Reihe (`.nvmrc`).

```sh
npm ci
npm run dev            # Entwicklung auf http://localhost:5173/
npm run build          # Produktionsbuild nach dist/
npm run preview        # dist/ auf http://localhost:4173/
```

Auf dem eigenen Handy im selben WLAN: `npm run preview -- --host` nennt unter „Network“ die Adresse. Mit `?bildrate` am Ende der Adresse zeigt die Seite am Rand, wie gleichmäßig sie zeichnet. Nichts davon wird gespeichert oder gesendet.

```sh
npm run lint           # ESLint und Schichtgrenzen
npm run format:check
npm run typecheck      # reine Regeln, Browser, Werkzeuge
npm run validate       # Links, entfernte Adressen, Inhalte
npm test
npx playwright install --with-deps chromium firefox webkit
npm run test:e2e
node scripts/maps/review.ts   # Karten als Bilder nach test-results/maps
node scripts/assets/contact-sheets.ts   # Katzen, Landschaft, Beute und Kräuter als Bilder
node scripts/assets/sound-sheets.ts     # alle Klänge als WAV-Dateien und Bilder nach test-results/sound-sheets
npm run sim            # Versorgung des Clans, 20 Läufe × 80 Tage, nach test-results/sim
```

`BASE_PATH` bestimmt den Unterpfad, zum Beispiel `BASE_PATH=/clan-katzen/`. Setze ihn für `build` und `test:e2e` gleich. Playwright startet `dist/` immer mit einem eigenen Server und verwendet keinen laufenden, damit kein alter Build geprüft wird. Vor `test:e2e` deshalb neu bauen. Nur `strict-mode.spec.ts` und `storage-dev.spec.ts` nutzen den Entwicklungsserver.

Privates Fanprojekt. Fremde Marken und Inhalte bleiben Eigentum ihrer Rechteinhaber. [Veröffentlichung](docs/planning/DEPLOYMENT.md) erst nach Rechteklärung und ausdrücklicher Freigabe.

# Masterprompt 02 – Der erste spielbare Tag

**Auftrag für die nächste Ausführung.** Dieser Text beschreibt die Arbeit nach der Freigabe zur Umsetzung. Die Erstellung und Prüfung dieser Datei startet keine Implementierung.

Arbeite ausschließlich in `t-h-omy/clan-katzen` auf Basis von `main`. Setze die Pakete **K01 bis K12** des [Umsetzungsplans](IMPLEMENTATION_PLAN.md) in einem gemeinsamen Spiel um. Das Ziel ist der [erste spielbare Tag](VERTICAL_SLICE.md) mit einem nachweislich ladbaren Speicherpunkt am zweiten Morgen. Beende die Arbeit vor der ersten Aktion von T04 und vor K13. Committe lokal. Ohne gesonderten Auftrag bleiben Push, GitHub-PR, Merge, Veröffentlichung, Deployments und Änderungen an Repository-Einstellungen aus.

## Start und Wiederaufnahme

1. Prüfe vor Änderungen mit `git remote -v`, `git status --short --branch`, `git log -3 --oneline` und, bei Remotezugriff, `git ls-remote origin refs/heads/main` die Identität, den Basisstand und eigene oder fremde Änderungen. Erhalte bestehende Arbeit. Nutze einen eigenen lokalen Implementierungszweig vom geprüften Planungsstand, solange dieser auf GitHub noch fehlt. Beim Fortsetzen wechsle zum bereits begonnenen Zweig. Dokumentiere Abweichungen zur aktuellen Basis. Übernimm keinen offenen PR pauschal.
2. Lies [AGENTS.md](../../AGENTS.md), [Projektübersicht](../../README.md), [Dokumentationsindex](../README.md), [Status](STATUS.md), [Entscheidungen](../DECISIONS.md), [Planungsreview](REVIEW_REPORT.md) und [GitHub-Prüfung](GITHUB_REVIEW.md). Prüfe die vorhandenen Workflows erneut. Falls der Planungsstand fehlt, suche ihn zuerst in der vorhandenen Arbeitskopie und den lokalen Branches. Prüfe mit `git merge-base` die Abstammung vom dokumentierten Hauptzweig. Bei falschem Repository oder fehlenden Pflichtunterlagen stoppe vor Änderungen und melde die genaue Lücke.
3. Lies das vollständige [GDD v1.1](../design/GDD.md), [Anforderungsmatrix](../design/GDD_REVIEW.md), [Inhaltskatalog](../design/CONTENT_SPECIFICATION.md), [Architektur](../architecture/ARCHITECTURE.md), [Datenverträge](../architecture/DATA_CONTRACTS.md), [Systemregeln](../architecture/SYSTEMS.md) und die drei verlinkten Architekturentscheidungen. Prüfe [Bedienung](../ux/UI_UX_GUIDELINES.md), [Gestaltung](../art/ART_DIRECTION.md), [Assetliste](../art/ASSET_MANIFEST.md), [Testplan](../testing/TEST_PLAN.md) und [Auslieferung](DEPLOYMENT.md) vor den betroffenen Arbeiten.
4. Übernimm bereits erteilte Freigaben aus dem Auftrag und dokumentiere sie. Das GDD ist für Spielregeln maßgeblich. Technische Details im vorgegebenen Rahmen entscheidest du eigenständig und protokollierst die Gründe. Markiere vorgeschlagene Änderungen erst bei tatsächlicher Zustimmung als beschlossen. Für K09–K12 betrifft das **O2**. Falls noch offen, kläre die vorgeschlagenen Tutorialhilfen gebündelt und bearbeite parallel die unabhängigen Pakete. O1 und O3–O5 gehören zur späteren Erweiterung.
5. Gleiche bei jedem Start [Fortschritt](../IMPLEMENTATION_STATUS.md), Commitverlauf, vorhandene Tests und tatsächlichen Build ab. Beginne beim ersten offenen, freigegebenen Arbeitspaket. Bearbeite die Pakete selbstständig in Abhängigkeitsreihenfolge bis zur Abnahme. Halte nach jedem Paket Commit, Prüfergebnis, Abweichungen und nächste Arbeit fest. Verlange keine erneute Freigabe für Routinearbeit innerhalb des Auftrags.

## Lieferumfang

Die einzelnen Zeilen K01–K12 im Umsetzungsplan bestimmen Zuständigkeiten, Voraussetzungen, Prüfungen und Grenzen. Test-IDs gelten pro Paket für den dort umgesetzten Teil. So prüft K09 mit BAL-01 die Versorgung. Die Kampfbalance folgt später. Halte den übrigen Prüfumfang offen. Folgende Ergebnisse müssen im selben Build zusammenwirken.

| Paket | Ergebnis und Nachweis |
|---|---|
| K01 | Node 24, exakte kompatible Versionen, npm-Lockfile, Vite, striktes TypeScript, React und Phaser 3. Prüfe die Kandidaten aus ADR 0001 erneut. Richte App-Start, Abbau, Prüfbefehle und CI ein. Belege BUILD-01 mit sauberer Installation, Start unter beiden Basispfaden und ohne doppeltes Canvas. |
| K02 | Implementiere den reinen 20-Hz-Kern mit Befehlen, geordneten Ereignissen, stabilen IDs, vier getrennten Spielzufallsquellen und Konfiguration. Prüfe identische Wiederholungen und fehlerhafte Katalogreferenzen mit SIM-01 und CONTENT-01. |
| K03 | Drei lokale IndexedDB-Plätze mit aktueller und voriger gültiger Generation, Prüfsumme, Versionsprüfung, Migration, Export, Import und explizitem Gastmodus. Prüfe abgebrochene Schreibvorgänge, veraltete Tabs und beschädigte Daten mit SAVE-01, SAVE-02 und SAVE-04. |
| K04 | Erzeuge eigene modulare Katzenebenen, Blickrichtungen, Posen und Porträts aus gemeinsamen Quelldaten. Protokolliere Herkunft und Rechte ab dem ersten Asset. Prüfe Ebenen, Kontrast, Silhouetten und Augen mit CC-01 und ART-01. |
| K05 | Vollständige Charaktererstellung einschließlich Namensprüfung, Anrede, Schwierigkeit, getrennter Zufallsauswahl, Zurücksetzen, Entwurf und Bestätigung. Erster Speicherpunkt vor T01. Prüfe Fehlversuche, Tastatur, Touch und Rückkehr mit CC-02, CC-03, UI-01 und UI-02. |
| K06 | Lege die neun begehbaren Testkarten, 14 Portalpaare, Zonenbesitz, Kollisionsflächen, Zielpunkte und Navigationsdaten an. Belege sichere Erreichbarkeit mit MAP-02 und CONTENT-01. |
| K07 | Integriere Bewegung, Kamera, Begleitertransfer, Interaktionspriorität, HUD, Karte, Touch und Pausen. Teste alle 28 Portalrichtungen auch mit Begleitern, Hintergrundwechsel und gehaltene Eingaben mit MAP-01, UI-01 und SIM-04. Im normalen ersten Tag sind nur Lager und Sandkuhle spielbar. |
| K08 | Simuliere Tagesbeginn um 06:00, vier Jahreszeiten mit je zehn Tagen, Wetter, Bedürfnisse, Schlaf und sichere Speicheranlässe. Prüfe SIM-02, SIM-03 und SAVE-03. Verwende für tödliche Fälle einen separaten Testzustand außerhalb des geschützten Tutorials. |
| K09 | Implementiere Beutestücke, Portionen, Kräuter, Vorrat, Tagesbedarf, Versorgung, Verderb und Tagesbericht. Prüfe FOOD-01 bis FOOD-04 und BAL-01 mit 20 Seeds × 80 Tagen × fünf Szenarien. Trenne angeforderte von tatsächlich verzehrten Portionen. |
| K10 | Baue T01 mit Eschenstern, Birkenfeder, allen 16 Lagerkatzen, drei Pflichtorten, Dialog, Hilfe, Aufgabenbuch und Verfolgung. Implementiere A01 und A05. Belege einmalige Ereignisverarbeitung, Bericht und Speicherpunkt mit QUEST-01 und dem ersten Teil von QUEST-02. |
| K11 | Baue T02 und T03 mit gemeinsamer Reise, Geruch, Wind, Schleichen, Jagdsprung, wiederholbaren Versuchen, Übergabe, Mahlzeiten, Schlaf und Speicherpunkt. Prüfe HUNT-01, HUNT-02, FOOD-01 und QUEST-02 für Tag 1. Validiere für T04 die vollständige Definition und alle Referenzen. |
| K12 | Vervollständige Grafik, Animation, Klang und Rückmeldung der ersten Route. Prüfe SLICE-01, ART-01, CC-05 und SAVE-03, untersuche die tatsächlichen Bildschirmaufnahmen und beseitige Fehler. Führe eine unabhängige Spielprobe durch oder dokumentiere die ausstehende Abnahme. |

## Verbindliche Ausführung

- Die Simulation besitzt den Spielzustand. Phaser liest Bilder des Zustands, React zeigt Bedienoberflächen und sendet Befehle. Zeit, Kollision, Beute, Vorräte und Questfortschritt bleiben auch ohne Browser prüfbar. Die Uhr kann im Tutorial bei 20:00 stehen bleiben, während Bewegungen und Jagd weiterlaufen. Pausen stoppen beide Uhren.
- Verwende deutsche Texte und englische Bezeichner. Erhalte alle Regeln aus §4.1. Die Optik darf weder Kollision noch Spielzufall verändern. Ein fehlgeschlagener Schreibvorgang erhält den Entwurf und die bisherige gültige Generation. Leere Interaktionen dürfen keine Speicherstände überschreiben.
- Zeige in Lager und Sandkuhle die fertige gestalterische Qualität des ersten Tages. Prüfe Pfotenbewegung, Vorbereitungsbewegung des Sprungs, Spuren, Warnzeichen, Trefferpause nur in der Darstellung, sichtbare Abgabe, Ernennung und passende eigene Musik und Geräusche. Verwende ausschließlich eigene oder freigegebene Inhalte. Halte Materialien, Aufzeichnungen und Speicherstände lokal.
- Erhalte die automatischen Prüfungen auf GitHub (CI). Automatisiere Wiederholung, Inhaltsprüfung, Simulation und Browserwege mit den echten Systemen. Richte mit dem ersten Quellcode die Repository-Konfiguration für npm-Dependabot und JS/TS-CodeQL gemäß Auslieferungsplan ein. Prüfe, ob CodeQL bereits aktiv ist und vermeide doppelte Scans. Dokumentiere gegebenenfalls ausstehende GitHub-Einstellungen.
- Für öffentliche CI sind nur freigegebene Inhalte, Protokolle und Artefakte zulässig. Verwende für die vollständige Integration geschützter Inhalte eine autorisierte private Umgebung oder geklärte Rechte. Fehlt beides, halte diese Abnahme offen und prüfe unabhängige Teile mit eigenen Testdaten. Lasse `PUBLISH_PAGES` unberührt. Die vollständige Offline-Abnahme folgt in K27.

## Abnahme vor dem Stopp

Spiele [SLICE-01](VERTICAL_SLICE.md) aus einem leeren Platz auf dem Produktionsbuild durch. Nutze echte Eingaben für mindestens einen vollständigen Lauf ohne Testeingriffe. Für den separaten reproduzierbaren Test darf die Testumgebung den Zufallsstartwert (Seed) einmal vor Spielbeginn setzen. Keine direkten Änderungen an den zu prüfenden Zielen. Der Produktionsbuild enthält keine Debug-Schalter. Die Abnahme von K12 bleibt offen, bis eine mit der Bedienung unvertraute Person die Route selbstständig geschafft hat. Prüfe zusätzlich die folgenden Fälle.

1. Seed 41, normal, ohne Hilfen. Bestätige „ Mond pfote “ als „Mondpfote“. Besuche die drei Orte, melde dich bei der Mentorin und folge ihr zur Sandkuhle. Verfehle dreimal, prüfe die angebotene Hilfe und fange die Maus durch einen tatsächlichen Sprung. Der erste Fang gibt eine Portion und acht Jagd-XP. Lade den Fang-Speicherpunkt in einem separaten Lauf und schließe doppelte Belohnungen aus.
2. Prüfe beim Ablegen den Übergang von einer getragenen Maus auf null und den Zuwachs des Haufens um eine Portion. Im Kontrolllauf mit allen drei Jägern, ohne weitere Entnahmen und ohne Verderb ergibt sich `20 + 17 + 1 − 16 − 1 = 21`. Belege tatsächliche Abweichungen mit den Buchungen. Prüfe bereits versorgte Katzen, volle Tasche, vollen Haufen, verlorene Maus und frühe wie späte Rückkehr gemäß der Entscheidung zu O2.
3. Kehre zum Titel zurück, lade die Seite vollständig neu und setze am zweiten Tag um 06:00 fort. Vergleiche Zustand, Name, Aussehen, Vorräte, Queststatus, Erfahrungswerte und Zufallszustand vor der ersten Eingabe. T04 ist verfügbar. Der Test endet vor deren Start.
4. Wiederhole die Route mit anderer Optik und prüfe mechanisch gleiche Ergebnisse bei identischen Eingaben. Teste Chromium und Firefox sowie WebKit für mobile Risiken. Prüfe gemischte Touch- und Tastatureingaben, alle fünf Zielgrößen und alle vier UI-Skalierungen, reduzierte Bewegung, stummes Spiel, Fokusverlust und Wiederaufnahme. Dokumentiere reale Geräte getrennt von Emulation. Miss Bildrate, Simulationszeit, Speicherlatenz und Ladegröße nach Testplan.

Führe die passenden Prüfungen nach jedem Paket und die vollständige Prüfung des erreichten Umfangs am Ende aus. Stelle die folgenden Befehle ab K01 bereit und ergänze fachliche Prüfungen mit ihrem Paket. Halte in der README fest, wie Playwright die gebaute Anwendung jeweils am passenden Basispfad startet. Prüfe bei jedem Durchlauf, dass tatsächlich der gerade erzeugte Build ausgeliefert wird.

```sh
npm ci
npm run lint
npm run format:check
npm run typecheck
npm run validate
npm test
npx playwright install --with-deps chromium firefox webkit
BASE_PATH=/ npm run build
BASE_PATH=/ npm run test:e2e
BASE_PATH=/clan-katzen/ npm run build
BASE_PATH=/clan-katzen/ npm run test:e2e
git diff --check
```

Lass Architektur und Speicherintegrität, Spielregeln und Daten, Bedienung und Gestaltung sowie Qualitätssicherung unabhängig prüfen, sofern Review-Agenten verfügbar sind. Sonst kennzeichne die Eigenprüfung. Behebe Befunde, wiederhole betroffene Tests und Reviews und dokumentiere offene Risiken. Bei einem Fehler sichere den kleinsten reproduzierbaren Fall, arbeite an unabhängigen Aufgaben weiter und halte abhängige Pakete zurück. Eine nicht ausgeführte Prüfung bleibt offen.

## Ergebnisbericht

Aktualisiere README, Dokumentationsindex, Fortschritt, Entscheidungen, Status und Changelog. Lege für diese Ausführung einen eigenen Prüfbericht neben dem Bericht zu Masterprompt 01 an. Nenne je Paket Commit, Prüfbefehle, Ergebnisse und noch fehlende Nachweise. Halte den ersten reproduzierbaren Fehler und das nächste ausführbare Paket fest, falls die Abnahme blockiert ist. Trenne die Nachweise für den ersten Tag von den noch offenen Anforderungen des vollständigen Spiels.

Berichte auf Deutsch, wie sich das Spiel lokal starten und prüfen lässt, welche konkreten Wege funktionieren und welche Punkte offen sind. Nenne Zweig und Commit-IDs. Beende die Ausführung an der Abnahmegrenze von K12.

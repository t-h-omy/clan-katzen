# Übergabe für K01–K12

Bei jeder Wiederaufnahme zuerst diese Datei, dann `git status`, den letzten Commit und den [Fortschritt](../IMPLEMENTATION_STATUS.md) lesen und mit dem tatsächlichen Stand vergleichen. Abgeschlossene Pakete nicht neu beginnen.

| Punkt | Stand |
|---|---|
| Zweig | `claude/t-h-omyclan-katzen-planning-docs` |
| Basis | `main` bei `0ac6dba` |
| Letzter eigener Commit | K06, siehe `git log -1`. Davor `368b38d` K05, `8707b27` K04, `129c257` K03, `ead6ae2` K02, `4e9804c` K01, `7024344` Planungsimport |
| Abgeschlossen | Planungsimport, Freigaben, K01–K06 |
| Offen | K07–K12 |
| Unfertige Arbeit | keine |
| Prüfungen | K06 lokal grün: `lint`, `format:check`, `typecheck`, `validate`, `test` (280), `build` und `test:e2e` unter beiden Basispfaden (je 50 bestanden, einer übersprungen) |
| Fehler und Blocker | Keine Blocker. CI auf GitHub läuft erst mit einem PR. |
| Nächster Schritt | K07 Bewegung, Kamera, Übergänge, HUD und Karte |

## Bewusste Abweichungen seit K02

- `GameState` enthält erst die Felder der fertigen Pakete. Jedes Paket ergänzt seine Felder samt Prüfung in `check-state.ts`. Bis zur ersten Auslieferung bleibt die Schemaversion bei 1.
- `Session.capture(reasons)` hält die Simulation an, bis `settleWrite` den Beleg bekommt. `snapshot()` nimmt anders als in der Architektur keine Gründe. Ablehnungen sind Codes, die Texte dazu gehören in die Oberfläche.
- Annahmen ohne Vorgabe im GDD: Zielhilfe ist anfangs an, die inaktive Musterfarbe ist anfangs weiß.
- `windDirection` ist eine ganze Zahl von 0 bis 7.

## Offen aus K03

- Auslöser im Spiel (Intervall, Gefahr, Schlaf, Tod) folgen in K08. `Saver.flush` darf nur an einer sicheren Grenze laufen.
- Der Browsertest für IndexedDB läuft nur in Chromium über den Entwicklungsserver.

## Hinweise aus K04

- Abweichung vom Kunstkonzept: Die Katzen entstehen im Programm aus einem gemeinsamen räumlichen Rig statt aus gezeichneten Posenblättern. Westen wird nicht gespiegelt, dadurch bleiben Augen und Flecken auf ihrer Seite.
- Die Zelle misst 64 × 64 Pixel, damit der Schwanz beim Laufen nicht abgeschnitten wird. Der Fußpunkt liegt bei (32, 43).
- `COAT_PAIRS` legt die sichtbaren Musterfarben fest. Auswahl und Zufall in K05 müssen `isCoatVisible` beachten.
- Bei jeder sichtbaren Änderung: `RIG_REVISION` erhöhen und die Prüfsummen in [LICENSES.md](../../LICENSES.md) erneuern.
- Die Prüfblätter hat nur der erstellende Agent angesehen.

## Hinweise aus K05

- Routen liegen im Hash, damit Pages keine Umleitung braucht. Ein Neuladen verwirft Entwurf und laufendes Spiel, die Route fällt dann auf einen gültigen Bildschirm zurück.
- Zufall in der Oberfläche kommt aus einem eigenen Startwert und berührt die Zufallsströme des Spiels nicht.
- Der Bildschirm „… ist bereit“ (`Ready.tsx`) ist ein Zwischenstand. K07 ersetzt ihn durch das Spiel.
- Die Einstellungen enthalten nur Größe, Bewegung, Kontrast und Umriss. Klang und Steuerung folgen mit ihren Systemen.
- `.screen` deckt die Zeichenfläche und blendet sie per CSS aus. Der Spielbildschirm in K07 darf diese Klasse nicht verwenden.
- Der Waldhintergrund im Hauptmenü erreichte mit Softwaredarstellung nur etwa 18 Bilder pro Sekunde. Seit K05 wird die verdeckte Zeichenfläche ausgeblendet, damit sind es 61. Auf echter Hardware noch nicht gemessen.

## Hinweise aus K06

- Nach einer Kartenänderung meldet `npm run validate` die neue Prüfsumme `navHash`. Sie gehört in `src/game/content/zones.ts`.
- `node scripts/maps/review.ts` zeichnet alle Karten mit ihren Punkten nach `test-results/maps`.
- Lokale Speicherstände mit einer Katze in einer Wand werden auf den nächsten freien Punkt korrigiert. Importierte Dateien mit derselben Lage werden abgelehnt.
- `SlotRead.corrections` nennt die Korrekturen. Bisher zeigt oder protokolliert sie nichts, obwohl der Datenvertrag ein Protokoll verlangt.
- Nicht automatisch geprüft: Lesbarkeit der Wegweiser, wenn mehrere Ausgänge an derselben Seite liegen.

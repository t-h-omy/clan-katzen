# Übergabe für K01–K12

Bei jeder Wiederaufnahme zuerst diese Datei, dann `git status`, den letzten Commit und den [Fortschritt](../IMPLEMENTATION_STATUS.md) lesen und mit dem tatsächlichen Stand vergleichen. Abgeschlossene Pakete nicht neu beginnen.

| Punkt | Stand |
|---|---|
| Zweig | `claude/t-h-omyclan-katzen-planning-docs` |
| Basis | `main` bei `0ac6dba` |
| Letzter eigener Commit | K04, siehe `git log -1`. Davor `129c257` K03, `ead6ae2` K02, `4e9804c` K01, `7024344` Planungsimport |
| Abgeschlossen | Planungsimport, Freigaben, K01–K04 |
| Offen | K05–K12 |
| Unfertige Arbeit | keine |
| Prüfungen | K04 lokal grün: `lint`, `format:check`, `typecheck`, `validate`, `test`, `build`. `test:e2e` zuletzt mit K03, K04 ist noch nicht in die App eingebunden |
| Fehler und Blocker | Keine Blocker. CI auf GitHub läuft erst mit einem PR. |
| Nächster Schritt | K05 Charaktererstellung und erster Spielstand |

## Bewusste Abweichungen seit K02

- `GameState` enthält erst die Felder der fertigen Pakete. Jedes Paket ergänzt seine Felder samt Prüfung in `check-state.ts`. Bis zur ersten Auslieferung bleibt die Schemaversion bei 1.
- `Session.capture(reasons)` hält die Simulation an, bis `settleWrite` den Beleg bekommt. `snapshot()` nimmt anders als in der Architektur keine Gründe. Ablehnungen sind Codes, die Texte dazu gehören in die Oberfläche.
- Annahmen ohne Vorgabe im GDD: Zielhilfe ist anfangs an, die inaktive Musterfarbe ist anfangs weiß.
- `windDirection` ist eine ganze Zahl von 0 bis 7.

## Offen aus K03

- `Rules.versions` setzt noch niemand in `src/app`. Das gehört zum Start einer Sitzung in K05.
- Die Rückkehr zum nächsten erlaubten Punkt nach Kartenänderungen braucht die Navigation aus K06.
- Auslöser im Spiel (Intervall, Gefahr, Schlaf, Tod) folgen in K08. `Saver.flush` darf nur an einer sicheren Grenze laufen.
- Der Browsertest für IndexedDB läuft nur in Chromium über den Entwicklungsserver.

## Hinweise aus K04

- Abweichung vom Kunstkonzept: Die Katzen entstehen im Programm aus einem gemeinsamen räumlichen Rig statt aus gezeichneten Posenblättern. Westen wird nicht gespiegelt, dadurch bleiben Augen und Flecken auf ihrer Seite.
- Die Zelle misst 64 × 64 Pixel, damit der Schwanz beim Laufen nicht abgeschnitten wird. Der Fußpunkt liegt bei (32, 43).
- `COAT_PAIRS` legt die sichtbaren Musterfarben fest. Auswahl und Zufall in K05 müssen `isCoatVisible` beachten.
- `preview.ts` und `FrameCache` sind noch nicht in der App verwendet. Die Vorschau braucht in K05 eine Sichtprüfung im Browser.
- Bei jeder sichtbaren Änderung: `RIG_REVISION` erhöhen und die Prüfsummen in [LICENSES.md](../../LICENSES.md) erneuern.
- Die Prüfblätter hat nur der erstellende Agent angesehen.

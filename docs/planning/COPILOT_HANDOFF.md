# Übergabe für K01–K12

Bei jeder Wiederaufnahme zuerst diese Datei, dann `git status`, den letzten Commit und den [Fortschritt](../IMPLEMENTATION_STATUS.md) lesen und mit dem tatsächlichen Stand vergleichen. Abgeschlossene Pakete nicht neu beginnen.

| Punkt | Stand |
|---|---|
| Zweig | `claude/t-h-omyclan-katzen-planning-docs` |
| Basis | `main` bei `0ac6dba` |
| Letzter eigener Commit | K02, siehe `git log -1`. Davor `4e9804c` K01, `7024344` Planungsimport |
| Abgeschlossen | Planungsimport, Freigaben, K01, K02 |
| Offen | K03–K12 |
| Unfertige Arbeit | keine |
| Prüfungen | K02 lokal grün: `lint`, `format:check`, `typecheck`, `validate`, `test`, `build`, `test:e2e` |
| Fehler und Blocker | Keine Blocker. CI auf GitHub läuft erst mit einem PR. |
| Nächster Schritt | K03 Speicherstände: Codec, IndexedDB mit zwei Generationen, Gastmodus, Import und Export |

## Bewusste Abweichungen seit K02

- `GameState` enthält erst die Felder der fertigen Pakete. Jedes Paket ergänzt seine Felder samt Prüfung in `check-state.ts`. Bis zur ersten Auslieferung bleibt die Schemaversion bei 1.
- `Session.settleWrite` fehlt bis K03. Ablehnungen sind Codes, die Texte dazu gehören in die Oberfläche.
- Annahmen ohne Vorgabe im GDD: Zielhilfe ist anfangs an, die inaktive Musterfarbe ist anfangs weiß.

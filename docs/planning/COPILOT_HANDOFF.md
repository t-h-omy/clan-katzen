# Übergabe für K01–K12

Bei jeder Wiederaufnahme zuerst diese Datei, dann `git status`, den letzten Commit und den [Fortschritt](../IMPLEMENTATION_STATUS.md) lesen und mit dem tatsächlichen Stand vergleichen. Abgeschlossene Pakete nicht neu beginnen.

| Punkt | Stand |
|---|---|
| Zweig | `codex/k07-fortsetzung` auf GitHub, auf Basis von `claude/t-h-omyclan-katzen-planning-docs` |
| Basis | `main` bei `0ac6dba` |
| Ausgangsstand | `8231909` enthält K07-Arbeiten, die nach der bisherigen Übergabe auf K06 folgten. Davor `368b38d` K05, `8707b27` K04, `129c257` K03, `ead6ae2` K02, `4e9804c` K01, `7024344` Planungsimport. Aktuellen Commit mit `git log -1` prüfen. |
| Abgeschlossen | Planungsimport, Freigaben, K01–K06 |
| Offen | K07–K12 |
| Unfertige Arbeit | K07 bleibt in Arbeit. In K08 sind Kalender, Wetter, Bedürfnisse, Schlaf am eigenen Bau und der Tages-Speicherpunkt angebunden. Tagesbericht, Tutorialnächte aus dem Questzustand, Angaben im Todesbildschirm und die übrigen Speicheranlässe fehlen. |
| Prüfungen | Die vorigen K06-Tests waren laut Übergabe grün. Neue K07- und K08-Teilergebnisse stehen unten, zuletzt der Abschnitt „K08 Schlaf und Tages-Speicherpunkt“. |
| Fehler und Blocker | Browserdownloads für Firefox und WebKit wurden früher von der Netzwerkregel mit HTTP 403 blockiert, beide sind für K07 und K08 ungeprüft. Am 2026-12-30 bestand der vollständige Lauf mit dem installierten Chrome, frühere Läufe hatten Zeitüberschreitungen. Die Abnahme ist offen. Lokal lief am 2026-12-30 Node 24.13.1 statt der verlangten 24.22.1; die Abhängigkeiten wurden deshalb einmalig mit `npm ci --engine-strict=false` installiert. Die CI nutzt `.nvmrc`. |
| Nächster Schritt | K08 fortsetzen: Todesbildschirm mit Tag, Ort und Zeit des Speicherpunkts, verlorener Spielzeit und sanfter Überblendung. Danach die offenen K07-Browserfälle. |

## Fortsetzung nach Commit 8231909

- Korrigiert wurden Pausenzeit, Export des letzten gespeicherten Zustands, hybride Eingaben, Routenziele an unpassierbaren Objektzentren, persistente Kartenziele und der Umgang mit beschädigten aktuellen Speicherständen beim Fortsetzen. Frühere K05/K06-Erstellungsstände erhalten eng begrenzte Standardwerte. Tests decken diese Fälle teilweise ab.
- Die Oberfläche wurde für kurze Querformate angepasst. Eine unabhängige Prüfung meldete bei 640 × 360 und 150 % erreichbare Ziele. System-Chromium zeigte den Spielbildschirm bei 640 × 360. Auf echten Geräten, Firefox und WebKit fehlen Nachweise.
- Für K08 sind Kalendergrenzen, Wetter, Wind und die Abendsperre einschließlich Wiederaufnahme alter Tutorialstände umgesetzt. Hunger, Energie und Gesundheitsänderungen während aktiver Spielzeit sind angebunden. Schwellenmeldungen werden gesammelt und niedrige Werte im HUD gekennzeichnet. Ein Notexport bei Hunger 0 bleibt möglich, während ein regulärer Speicherpunkt gesperrt wird. Die Konsequenzen späterer Systeme und Schlaf sind offen. Lagerheilung muss bei der späteren Kampfintegration den Kampfzustand berücksichtigen.
- Bei Tod zeigt die Oberfläche eine Rückkehr zum letzten Speicherpunkt oder ins Hauptmenü. Die Rückkehr liest den aktiven Platz erneut; beschädigte oder ältere Stände werden in der Speicherplatzauswahl behandelt. Ein Integrationstest prüft Simulationsstopp und unveränderten Speicherstand bei Hunger sowie 100 Frames nach einem Neustart gegen einen Kontrolllauf. Der vollständige UI-Ladeweg, Rückfall auf einen früheren Stand und SAVE-03 mit RNG-Vergleich bleiben zu testen. Angaben zu Ort, Zeit und verlorener Spielzeit sowie die sanfte Überblendung fehlen noch.
- Nach mindestens 1.800 aktiven Schritten außerhalb des Lagers fordert eine sichere Rückkehr einen automatischen Speicherpunkt an; Pause und Hintergrundzeit zählen nicht. Der Austrittsschritt wird im Speicherstand festgehalten. Bei älteren Außenständen beginnt die Zählung konservativ beim Laden. Das Spiel hält am stabilen Rückkehrschritt bis zum Schreibbeleg an. Bei Fehler bleibt der alte Stand erhalten, ein späterer qualifizierter Ausflug darf erneut versuchen; Tod verwirft ausstehende Anforderungen. HUD und Pause zeigen den Speicherstatus. Bei HP unter 25 erlaubt der Save-Guard außerhalb des geschützten Tutorials derzeit nur im Lager bei Hunger ≥60 und Energie ≥35 einen Speicherpunkt; ein Test belegt dann eine Stunde Lagerheilung bei allen Wetter- und Schwierigkeitsprofilen. Das ist keine Garantie für die gesamte spätere Versorgung. Mit Kampf, laufenden Aktionen, Setpieces und weiteren Gefahren muss der Guard um deren tatsächliche Sicherheit erweitert werden. Bei T08 sind vor dem End-Snapshot die vorgeschriebenen Mindestwerte herzustellen. Quest-Speicherpunkte fehlen weiterhin; der Tages-Speicherpunkt folgt im Abschnitt „K08 Schlaf und Tages-Speicherpunkt“.
- `rest-plan.ts` und `rest-advance.ts` planen und simulieren Ruhezeiten einschließlich Versammlungswarnung, Tagesgrenzen und Todesunterbrechung. Seit dem Abschnitt „K08 Schlaf und Tages-Speicherpunkt“ sind sie mit Session und Benutzeroberfläche verbunden, noch nicht mit dem Questzustand. Vor weiterer Einbindung müssen Kampf, laufende Aktion, Setpieces und Tutorialziele autoritativ geprüft werden; die übergebene Tutorialbereitschaft muss unmittelbar aus dem aktuellen Questzustand stammen. Der Scheduler-Callback muss Ereignisse und Questfolgen an jeder Grenze mit dem jeweiligen Tick genau einmal verarbeiten. Seine zurückgegebenen Facts sind nur ein Protokoll und dürfen nicht nachträglich erneut zugestellt werden. Bei Tod muss der Rollback alle Änderungen seit dem letzten Speicherpunkt verwerfen. Ein verkürztes Nickerchen zählt nur mit seiner tatsächlichen Dauer.
- Die Unit- und Integrationstests bestanden mit `npx vitest run --maxWorkers=1 --testTimeout=20000` für 429 Tests. Lint, Format, Typprüfung und Inhaltsprüfung bestanden. Beide Produktionsbuilds waren erfolgreich. Ein früherer Lauf mit zwei Workern scheiterte am 5-Sekunden-Zeitlimit eines Kartentests. Eine Browser-Einzelprüfung für Erstellen, Neuladen und Fortsetzen bestand. Ein paralleler Chromium-Gesamtlauf überschritt Zeitlimits und wurde abgebrochen. Tests für Firefox und WebKit konnten nicht installiert werden.
- Nach Erweiterung des Save-Guards bestanden 471 Unit- und Integrationstests, Typprüfung und Lint sowie Produktionsbuilds für `/` und `/clan-katzen/`. Ein ergänzter Integrationstest bestätigt, dass ein bei kritischer Gesundheit zurückgestellter Speicherpunkt nach ausreichender Lagerheilung geschrieben wird. Die Browserabnahme bleibt offen.
- Ein weiterer Chromium-Lauf mit einem Worker erreichte mindestens elf Fälle, davon zehn erfolgreich; der Export-/Import-Fall überschritt das 90-Sekunden-Limit. Beim Neustart der Umgebung lag kein Gesamtergebnis vor. Fehlerkontext: Spielbildschirm nach Import bereits sichtbar; der vollständige Fall muss unter geeigneten Laufzeitbedingungen wiederholt werden. Nicht als bestanden werten.
- Der zuvor abgelaufene Fall „Exportieren, löschen, importieren und laden“ bestand anschließend einzeln in System-Chromium auf dem Produktionsbuild unter `/clan-katzen/` mit einem Limit von 240 Sekunden (Laufzeit 2,3 Minuten). Dies ersetzt keine vollständige Browserprüfung und belegt weder Firefox noch WebKit.
- Für K09 sind reine Hilfsfunktionen für die Übergabe ganzer Beutestücke, Verderb und den Verbrauch nach Verderbzeit, Fangzeit und numerischer ID vorbereitet. Sie sind noch nicht mit Befehlen, Benutzeroberfläche, Questfortschritt oder dem Scheduler verbunden. Der Scheduler muss Verderb bei allen Besitzern zum richtigen Zeitpunkt entfernen und buchen; abgelaufene Stücke bleiben bis dahin sichtbar und verbrauchen Platz. Verderb läuft auch im Tutorial nach GDD §6.7; die Tutorialsperre betrifft den Markierungsabbau. Die Aufrufer müssen Eigentum, eindeutige IDs, Sicherheit und Zustand autoritativ prüfen. K09 bleibt offen.
- `spoilPresentOwners` berechnet Verluste für Spielertasche, Haufen und Bodengegenstände einschließlich unbesuchter Zonen, ohne den Eingangszustand zu ändern. Ungültige Zeitwerte und doppelte Item-IDs werden abgelehnt; verschiedene Stücke mit gleicher Fangwurzel bleiben getrennt. Die getrennten Belege müssen beim 06:00-Wechsel atomar dem Vortag zugeordnet werden, bevor der neue Tag eröffnet wird. Begleiterbeutel und persistentes Tagesbuch fehlen noch; die Funktion darf vor deren Anschluss nicht als vollständiger Scheduler-Handler verwendet werden.
- `food-ledger.ts` ist ein isolierter Prototyp für die Haufenbilanz: tatsächliche Zu- und Abgänge, Verderb und abgewiesene Mengen werden getrennt geprüft; am Tagesende muss der errechnete Haufen zum tatsächlichen Bestand passen. Die vollständige Historie wird bei jedem Abschluss erneut auf Grenzen, Reihenfolge und doppelte Schlüssel geprüft. Der Prototyp ist noch nicht speicherbar oder angeschlossen: Vor Integration fehlen verlustfreie Kompaktierung, Quellenaufschlüsselung, die getrennte Buchung anderer Besitzer und die vollständige Tagesabrechnung. Das aktuelle Limit darf nicht zum stillen Verwerfen oder Blockieren normaler Spielaktionen führen. Der Prototyp akzeptiert nur ASCII-IDs bis 128 Zeichen, der vorhandene Save-Decoder aber längere und andere Zeichen; diese Verträge müssen ohne Verlust bestehender Spielstände abgestimmt werden.
- Die vollständige Unit- und Integrationssuite bestand nach der Bilanzvorbereitung mit 502 Tests (`npx vitest run --maxWorkers=1 --testTimeout=20000`). Der Prototyp allein ist keine Abnahme von K09 oder des ersten Spieltags.
- Sprint und Schleichen verwenden nun den zuletzt aktivierten Modus; nach dessen Freigabe greift ein noch aktiver anderer Modus wieder. Hold und Toggle sind durch Unit-Tests abgedeckt. Weiterhin offen sind unter anderem die vollständige hybride Pointerprüfung, Kartenmarkierung per Maus, HUD- und Screenreader-Abnahme, alle Zielgrößen und der gesamte End-to-End-Weg. Keine K07-Abnahme und kein fertiger erster Spieltag.

## K08 Schlaf und Tages-Speicherpunkt (2026-12-30)

Bedienung

- Am eigenen Bau (Schülerbau vor, Kriegerbau nach der Ernennung, GDD §14.1) bietet das Ortsfenster „Zwei Stunden ruhen“, an Versammlungstagen „Bis zur Versammlung ruhen“ und „Bis zum Morgen schlafen“, jeweils mit der Aufwachzeit. Ist die Nacht gesperrt, steht der Grund dabei: zu früh, Ausbildung oder unsicher.
- Jede Ruhe wird vorab mit denselben Regeln durchgerechnet (`createResting(...).options`). Würde die Katze dabei hungern oder sterben, steht eine Warnung über der Wahl, möglich bleibt sie. Hervorgehoben ist die erste Ruhe ohne Gefahr und ohne verpasste Versammlung. Gibt es keine oder steht sie nicht an erster Stelle, startet der Fokus auf „Schließen“. Bei langem Inhalt setzt Chrome ihn sonst auf den scrollbaren Text. Enter löst also nie sofort eine schädliche Ruhe aus.
- Der Aufwachbericht zeigt Tag und Uhrzeit, geänderte Werte, einen Hinweis nach dem Hungerwert beim Aufwachen und an einem neuen Tag den Speicherstatus. Der Hintergrund dunkelt ab, animiert nur bei voller Bewegung.

Ablauf

- Ruhe ist der Befehl `Sleep(mode)` über `transact` mit dem Lease des Ortsfensters und erwarteter Revision, angewandt als ein Übergang zwischen zwei Schritten. Sie ändert nur die Kalenderzeit, nie `activeStep` oder die Spielzeit; die Session prüft das.
- `advanceRest` hält an jeder Kalendergrenze und jeder Warnschwelle. Reihenfolge je Halt: Bedürfnisse bis zu diesem Tick, Tod, Grenzregel, am Ende der Nacht die Erholung, dann eine Zustellung mit Kalender-Facts vor Warnungen. Alle Facts tragen den Tick ihres Halts und werden genau einmal zugestellt. Die Grenzregel ist dieselbe wie im laufenden Spiel und darf Tick und Körperwerte nicht ändern.
- Tod im Schlaf beendet die Ruhe sofort, danach gilt der bekannte Rückweg zum letzten Speicherpunkt.

Tages-Speicherpunkt (Anlass `day`)

- Nach dem Schlaf wird der Morgen genau um 06:00 gesichert, solange der Bericht das Spiel hält. Beim Wechsel um 06:00 im laufenden Spiel wird auch außerhalb des Lagers gesichert, wenn die Werte sicher sind (GDD §18.1 Nr. 3), sonst bleibt der Speicherpunkt ausstehend.
- Ein Schnappschuss bedient alle angeforderten Anlässe. Rückkehr und Handspeichern verlangen das Lager, sobald ein Tageswechsel dabei ist, genügen sichere Werte. So blockiert ein früher gescheiterter Lager-Speicherpunkt den neuen Tag nicht. Nach einem Schreibfehler versucht ein neuer Anlass es erneut, sobald es sicher ist.

Nachweise

- SIM-02 (`tests/unit/rest-advance.test.ts`, `rest.test.ts`, `tests/integration/sleep.test.ts`): D9 21:00 wach gegen Schlaf bis 06:00 mit denselben neun Grenzen, Hunger −13,5 gegen −36, Nickerchen, Übergang um 05:59, Ruhe bis zur Versammlung, gesperrte Tutorialnacht, Verhungern genau zur Dämmerung.
- SIM-03: Tick 17999 → 18000 öffnet D2 außerhalb des Lagers und speichert. Hunger 0 hält den Speicherpunkt zurück, Tod verwirft ihn.
- SAVE-03 als Teilmenge: Morgen gesichert, dann Weiterspielen mit 100 Steuerbefehlen und Wetterwechsel bis zum Tod. Der Platz bleibt genau der Morgen, und der neu geladene Lauf gleicht dem ersten in jedem Schritt. Dazu Schreibfehler mit Kontingentmeldung.
- Oberfläche als statisches Markup in `tests/unit/rest-ui.test.ts`: Reihenfolge, Hervorhebung, Fokusmarke, Warnungen und Speicherstatus.
- Prüfungen: Lint mit Abhängigkeitsregeln, Format, Typen und Inhalte bestanden. Vitest bestand mit 32 Dateien und 571 Tests (`npx vitest run --maxWorkers=4`). Beide Produktionsbuilds für `/` und `/clan-katzen/` waren erfolgreich. Acht absichtlich eingebaute Fehler in Ruhe- und Speicherregeln wurden alle von den Tests gefunden.
- Browser-Tests mit dem installierten Chrome auf dem Build unter `/clan-katzen/` und dem Entwicklungsserver: 19 von 19 Fällen bestanden. Benutzt wurde eine nicht eingecheckte Konfiguration mit `channel: 'chrome'`. Firefox und WebKit liefen nicht.
- Der Fall „the whole way works with the keyboard alone“ scheiterte in 10 von 12 Wiederholungen und in einem früheren Einzellauf auch auf `c7a9282` ohne diese Änderungen. Ursache war der Test: Der Reiter bekommt den Fokus sofort, sein Inhalt folgt mit der Adresse 7 bis 74 ms später, und der Test drückte Tab in dieser Lücke. Er wartet nun auf das Namensfeld und prüft, dass Tab genau dorthin führt. Danach bestanden 12 von 12.
- Sichtprüfung im eingebauten Browser mit eingespielten Testständen: normale Nacht, Versammlungstag um 20:30 und 22:30, Nickerchen am Tag, Hungernacht mit ausstehendem Speicherpunkt, tödliche Nacht, gesperrte Ausbildungsnacht, Speicherkonflikt, dazu 375 × 812 und 667 × 375 bei 150 %. Bewertet nur vom erstellenden Agenten. Reduzierte Bewegung wurde nur im CSS geprüft, ein Screenreader nicht benutzt.
- Die Spielfläche folgt in Chrome jedem Größenwechsel (1024 × 768, 375 × 812, 812 × 375, 1280 × 720) nach spätestens 150 ms, auch in der Pause. Im simulierten Anzeigebereich des eingebauten Browsers war sie einmal stehen geblieben; in Chrome ließ sich das nicht nachstellen.
- Reviews: Zwei getrennte Review-Agenten prüften Architektur und Speichern sowie Regeln und Bedienung. Ihre 7 und 9 Befunde sind behoben oder unten als offen vermerkt. In der Nachprüfung fanden sie keine neuen Fehler in Architektur und Speichern und vier Kleinigkeiten an Texten und Vorlesen, die ebenfalls behoben sind.
- Bekannt und unverändert: Die Session nimmt `Sleep` unter jedem obersten Lease an, obwohl nur das Ortsfenster ihn sendet. Dass jede Grenze genau einmal läuft und die Ruhe nicht über ihr Ende hinausgeht, prüft `advanceRest`, nicht noch einmal die Session.

Offen

- Tagesbericht mit „Neuen Tag beginnen“ (K09). Fressen ist noch nicht möglich, der Rat „Friss vorher etwas“ greift erst dann.
- Die Versammlung selbst (K21). Bis dahin endet die Ruhe um 21:30, danach geschieht nichts Besonderes.
- Tutorialnächte T03 und T06 aus dem Questzustand (K10/K11). Bis dahin erhält `createResting` keine Bereitschaft und diese Nächte bleiben gesperrt. Ebenso Pflicht-Speicherpunkt nach T03, Story- und Szenenanlässe.
- Todesbildschirm mit Speicherpunkt, Ort, Zeit, verlorener aktiver Spielzeit und sanfter Überblendung. Schlafdarstellung (K12).
- Die Ruheprüfung muss mit Kampf, laufenden Aktionen und Setpieces erweitert werden.

## Bewusste Abweichungen seit K02

- `GameState` enthält erst die Felder der fertigen Pakete. Jedes Paket ergänzt seine Felder samt Prüfung in `check-state.ts`. Bis zur ersten Auslieferung bleibt die Schemaversion bei 1.
- `Session.capture(reasons)` hält die Simulation an, bis `settleWrite` den Beleg bekommt. `snapshot()` nimmt anders als in der Architektur keine Gründe. Ablehnungen sind Codes, die Texte dazu gehören in die Oberfläche.
- Annahmen ohne Vorgabe im GDD: Zielhilfe ist anfangs an, die inaktive Musterfarbe ist anfangs weiß.
- `windDirection` ist eine ganze Zahl von 0 bis 7.
- Ein angewandter Befehl meldet seine Facts im `Outcome` (`{ status: 'applied', facts }`). So zeigt der Aufwachbericht Warnungen und den neuen Tag, ohne Facts ein zweites Mal zuzustellen.
- Schlaf und Ruhe laufen als ein sofortiger Session-Übergang. Die Architektur verlangt einen exklusiven Übergang, den höhere Überlagerungen pausieren. Weil er atomar ist, gibt es keinen unterbrechbaren Zwischenstand; Pause und Überlagerungen wirken auf den Aufwachbericht.
- Stirbt die Katze im Schlaf genau an einer Kalendergrenze, läuft deren Regel nicht mehr. Im laufenden Spiel kommt die Uhr vor den Bedürfnissen. Der Unterschied ist folgenlos, weil dieser Stand immer verworfen wird.
- „Gespeichert“ erscheint in HUD und Pause weiterhin für eine Sekunde (GDD §18.1). Im Aufwachbericht bleibt „Der Morgen ist gespeichert.“ stehen, damit sich der Inhalt beim Lesen nicht verschiebt.
- Geschlafen wird in Interaktionsreichweite des eigenen Baus (`apprenticeDen` oder `warriorDen`), nicht an einem eigenen Schlafsockel.

## Offen aus K03

- Auslöser im Spiel: Rückkehr ins Lager (K07) sowie Schlaf und Tageswechsel (K08) sind angebunden; Tutorial-, Story- und Szenen-Speicherpunkte sowie die Angaben bei Tod folgen. `Saver.flush` darf nur an einer sicheren Grenze laufen.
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

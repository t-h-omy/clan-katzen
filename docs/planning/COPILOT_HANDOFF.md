# Übergabe für K01–K12

Bei jeder Wiederaufnahme zuerst diese Datei, dann `git status`, den letzten Commit und den [Fortschritt](../IMPLEMENTATION_STATUS.md) lesen und mit dem tatsächlichen Stand vergleichen. Abgeschlossene Pakete nicht neu beginnen.

| Punkt | Stand |
|---|---|
| Zweig | `codex/k07-fortsetzung` auf GitHub, auf Basis von `claude/t-h-omyclan-katzen-planning-docs` |
| Basis | `main` bei `0ac6dba` |
| Ausgangsstand | `8231909` enthält K07-Arbeiten, die nach der bisherigen Übergabe auf K06 folgten. Davor `368b38d` K05, `8707b27` K04, `129c257` K03, `ead6ae2` K02, `4e9804c` K01, `7024344` Planungsimport. Aktuellen Commit mit `git log -1` prüfen. |
| Abgeschlossen | Planungsimport, Freigaben, K01–K06 |
| Offen | K07–K12 |
| Unfertige Arbeit | K07 bis K10 sind umgesetzt. Es fehlt die Abnahme in WebKit, mit den festgelegten Browsern der CI, auf echten Geräten und mit Screenreader. Was in K08 noch fehlt, hängt an späteren Paketen: Tutorialnächte aus dem Questzustand (K11) und die übrigen Speicheranlässe. Bis zur Jagd in K11 füllt sich der Beutel nur durch Aufheben. Nach T01 geht das Spiel bis K11 frei weiter, höchstens bis 20:00 Uhr des ersten Tages. |
| Prüfungen | Die vorigen K06-Tests waren laut Übergabe grün. Neue Ergebnisse zu K07 bis K10 stehen unten, zuletzt der Abschnitt „K10 Ankommen im Clan“. |
| Fehler und Blocker | Browserdownloads für Firefox und WebKit wurden früher von der Netzwerkregel mit HTTP 403 blockiert. Für K07 bis K10 liefen deshalb nur das installierte Chrome und am 2026-12-31 das installierte Firefox 162. WebKit ist ungeprüft, die Abnahme offen. Lokal lief am 2026-12-30 Node 24.13.1 statt der verlangten 24.22.1; die Abhängigkeiten wurden deshalb einmalig mit `npm ci --engine-strict=false` installiert. Die CI nutzt `.nvmrc`. |
| Nächster Schritt | K11 mit lebender Beute, Jagd, Witterung und Fang, T02 und T03 sowie den vollständigen Daten zu T04. T02 muss dabei auch in Ständen aus K10 beginnen: `check-quests.ts` meldet eine fehlende Lektion als Fehler, also ergänzt `src/app/slots/quest-defaults.ts` sie beim Laden mit `openQuests` aus `src/game/systems/quests.ts`. Der Text `quests.none` im Aufgabenbuch entfällt. Neue Nachweisarten, Zählweisen und Belohnungen braucht `createQuests`, sonst bricht der Start ab. WebKit und die festgelegten Browser laufen erst mit einem Pull Request in der CI. `tests/fixtures/{den,lesson,loaded,play,walk}.ts` liefern laufende Spiele mit versorgtem Clan und an jedem Punkt der ersten Lektion, `saveOf` und `importSave` in `tests/e2e/helpers.ts` bringen einen vorbereiteten Stand in den Produktionsbuild, `tests/e2e/steering.ts` lässt die Katze laufen, findet Dinge auf dem Bildschirm und legt mehrere Finger auf. |

## Fortsetzung nach Commit 8231909

- Korrigiert wurden Pausenzeit, Export des letzten gespeicherten Zustands, hybride Eingaben, Routenziele an unpassierbaren Objektzentren, persistente Kartenziele und der Umgang mit beschädigten aktuellen Speicherständen beim Fortsetzen. Frühere K05/K06-Erstellungsstände erhalten eng begrenzte Standardwerte. Tests decken diese Fälle teilweise ab.
- Die Oberfläche wurde für kurze Querformate angepasst. Eine unabhängige Prüfung meldete bei 640 × 360 und 150 % erreichbare Ziele. System-Chromium zeigte den Spielbildschirm bei 640 × 360. Auf echten Geräten, Firefox und WebKit fehlen Nachweise.
- Für K08 sind Kalendergrenzen, Wetter, Wind und die Abendsperre einschließlich Wiederaufnahme alter Tutorialstände umgesetzt. Hunger, Energie und Gesundheitsänderungen während aktiver Spielzeit sind angebunden. Schwellenmeldungen werden gesammelt und niedrige Werte im HUD gekennzeichnet. Ein Notexport bei Hunger 0 bleibt möglich, während ein regulärer Speicherpunkt gesperrt wird. Die Konsequenzen späterer Systeme und Schlaf sind offen. Lagerheilung muss bei der späteren Kampfintegration den Kampfzustand berücksichtigen.
- Bei Tod zeigt die Oberfläche eine Rückkehr zum letzten Speicherpunkt oder ins Hauptmenü. Die Rückkehr liest den aktiven Platz erneut; beschädigte oder ältere Stände werden in der Speicherplatzauswahl behandelt. Ein Integrationstest prüft Simulationsstopp und unveränderten Speicherstand bei Hunger sowie 100 Frames nach einem Neustart gegen einen Kontrolllauf. UI-Ladeweg, RNG-Vergleich, Angaben zum Speicherpunkt und Überblendung folgten in den Abschnitten zu K08 vom 2026-12-30.
- Nach mindestens 1.800 aktiven Schritten außerhalb des Lagers fordert eine sichere Rückkehr einen automatischen Speicherpunkt an; Pause und Hintergrundzeit zählen nicht. Der Austrittsschritt wird im Speicherstand festgehalten. Bei älteren Außenständen beginnt die Zählung konservativ beim Laden. Das Spiel hält am stabilen Rückkehrschritt bis zum Schreibbeleg an. Bei Fehler bleibt der alte Stand erhalten, ein späterer qualifizierter Ausflug darf erneut versuchen; Tod verwirft ausstehende Anforderungen. HUD und Pause zeigen den Speicherstatus. Bei HP unter 25 erlaubt der Save-Guard außerhalb des geschützten Tutorials derzeit nur im Lager bei Hunger ≥60 und Energie ≥35 einen Speicherpunkt; ein Test belegt dann eine Stunde Lagerheilung bei allen Wetter- und Schwierigkeitsprofilen. Das ist keine Garantie für die gesamte spätere Versorgung. Mit Kampf, laufenden Aktionen, Setpieces und weiteren Gefahren muss der Guard um deren tatsächliche Sicherheit erweitert werden. Bei T08 sind vor dem End-Snapshot die vorgeschriebenen Mindestwerte herzustellen. Quest-Speicherpunkte fehlen weiterhin; der Tages-Speicherpunkt folgt im Abschnitt „K08 Schlaf und Tages-Speicherpunkt“.
- `rest-plan.ts` und `rest-advance.ts` planen und simulieren Ruhezeiten einschließlich Versammlungswarnung, Tagesgrenzen und Todesunterbrechung. Seit dem Abschnitt „K08 Schlaf und Tages-Speicherpunkt“ sind sie mit Session und Benutzeroberfläche verbunden, noch nicht mit dem Questzustand. Vor weiterer Einbindung müssen Kampf, laufende Aktion, Setpieces und Tutorialziele autoritativ geprüft werden; die übergebene Tutorialbereitschaft muss unmittelbar aus dem aktuellen Questzustand stammen. Der Scheduler-Callback muss Ereignisse und Questfolgen an jeder Grenze mit dem jeweiligen Tick genau einmal verarbeiten. Seine zurückgegebenen Facts sind nur ein Protokoll und dürfen nicht nachträglich erneut zugestellt werden. Bei Tod muss der Rollback alle Änderungen seit dem letzten Speicherpunkt verwerfen. Ein verkürztes Nickerchen zählt nur mit seiner tatsächlichen Dauer.
- Die Unit- und Integrationstests bestanden mit `npx vitest run --maxWorkers=1 --testTimeout=20000` für 429 Tests. Lint, Format, Typprüfung und Inhaltsprüfung bestanden. Beide Produktionsbuilds waren erfolgreich. Ein früherer Lauf mit zwei Workern scheiterte am 5-Sekunden-Zeitlimit eines Kartentests. Eine Browser-Einzelprüfung für Erstellen, Neuladen und Fortsetzen bestand. Ein paralleler Chromium-Gesamtlauf überschritt Zeitlimits und wurde abgebrochen. Tests für Firefox und WebKit konnten nicht installiert werden.
- Nach Erweiterung des Save-Guards bestanden 471 Unit- und Integrationstests, Typprüfung und Lint sowie Produktionsbuilds für `/` und `/clan-katzen/`. Ein ergänzter Integrationstest bestätigt, dass ein bei kritischer Gesundheit zurückgestellter Speicherpunkt nach ausreichender Lagerheilung geschrieben wird. Die Browserabnahme bleibt offen.
- Ein weiterer Chromium-Lauf mit einem Worker erreichte mindestens elf Fälle, davon zehn erfolgreich; der Export-/Import-Fall überschritt das 90-Sekunden-Limit. Beim Neustart der Umgebung lag kein Gesamtergebnis vor. Fehlerkontext: Spielbildschirm nach Import bereits sichtbar; der vollständige Fall muss unter geeigneten Laufzeitbedingungen wiederholt werden. Nicht als bestanden werten.
- Der zuvor abgelaufene Fall „Exportieren, löschen, importieren und laden“ bestand anschließend einzeln in System-Chromium auf dem Produktionsbuild unter `/clan-katzen/` mit einem Limit von 240 Sekunden (Laufzeit 2,3 Minuten). Dies ersetzt keine vollständige Browserprüfung und belegt weder Firefox noch WebKit.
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

- Die Versammlung selbst (K21). Bis dahin endet die Ruhe um 21:30, danach geschieht nichts Besonderes.
- Tutorialnächte T03 und T06 aus dem Questzustand (K10/K11). Bis dahin erhält `createResting` keine Bereitschaft und diese Nächte bleiben gesperrt. Ebenso Pflicht-Speicherpunkt nach T03, Story- und Szenenanlässe.
- Schlafdarstellung (K12).
- Die Ruheprüfung muss mit Kampf, laufenden Aktionen und Setpieces erweitert werden.

## K08 Todesbildschirm (2026-12-30)

- Der Bildschirm nennt Tag, Uhrzeit und Ort des letzten Speicherpunkts und die seitdem gespielte Zeit (GDD §7.2, UX-Zeile „Death“). `Play.checkpoint()` liest dafür den Platz neu. Gezählt wird aktive Spielzeit, Schlaf zählt nicht. Unter einer Minute steht „weniger als eine Minute“.
- „Letzten Speicherpunkt laden“ lädt nur den genannten Stand, verglichen über die Revision des Platzes. Hat ein anderer Tab inzwischen gespeichert, nennt der Bildschirm zuerst den neuen Stand und lädt ihn beim nächsten Druck. Statt verlorener Spielzeit steht dann „Er wurde in einem anderen Tab gespeichert“, denn diese Zeit ist unbekannt. Scheitert das Lesen, steht das da, und der nächste Druck nennt zuerst den Stand.
- Ist der aktuelle Stand nicht ladbar, sagt der Bildschirm das, und der erste Knopf heißt „Spielstände ansehen“. Dort wird wie bisher ein früherer Stand mit Datum angeboten (GDD §18). Dessen Knopf wird jetzt auch als „Früheren Stand laden“ vorgelesen, vorher nur als „Laden“.
- Welt und Anzeige blenden gemeinsam in 1,6 Sekunden aus, das Fenster folgt nach einer Sekunde. Bei reduzierter Bewegung ist alles sofort da.
- Ein schnelles zweites oder gehaltenes Enter übersprang vorher den Todesbildschirm und den Morgenbericht (gemessen). Fenster nehmen jetzt erst nach 0,4 Sekunden Tipper und Tasten an, der langsam eingeblendete Todesbildschirm nach 1,3 Sekunden. Die Dauer steht als `--settle-ms` in `src/ui/base.css`. `Panel` zählt nach der Uhr, damit angehaltene Animationen die Knöpfe nicht sperren. Gehaltenes Enter und gehaltene Leertaste drücken in keinem Fenster mehr einen Knopf. Rollbarer Inhalt behält die gehaltene Leertaste.
- Nur die beiden Knöpfe führen hinaus. `Panel` ohne `onClose` bekommt `closedby="none"` und öffnet sich erneut, falls der Browser es trotzdem schließt. Chrome tut das sonst beim dritten Escape (gemessen), auf Android voraussichtlich auch mit der Zurück-Geste (auf keinem Gerät geprüft), und das Spiel stünde ohne Fenster still. Solange die Katze tot ist, lässt das Spiel die Tasten beim Fenster, damit die Pfeiltasten langen Text rollen.
- `tests/e2e/death.spec.ts` importiert auf dem Produktionsbuild einen Stand zwei Sekunden vor dem Verhungern. Fünf Fälle: Tod, Text, Fokus, dreimal Escape, erzwungenes Schließen, Pfeiltaste, unveränderter Speicher, Rückkehr zum Speicherpunkt mit Fokus im Spiel, erneuter Tod und Hauptmenü; ein echter zweiter Tab, der den Platz ersetzt; ein beschädigter Stand mit früherem Stand; gescheitertes Lesen; tödlicher Schlaf mit schnellem zweitem und gehaltenem Enter und einem Klick im Dunkeln. `tests/e2e/rest.spec.ts` prüft eine normale Nacht bis zum gespeicherten Morgen, mit schnellem zweitem und gehaltenem Druck auf die Leertaste. `tests/unit/death-ui.test.ts` prüft die Texte, `tests/integration/sleep.test.ts` die Angaben nach einem Schlaf, nach einem Spielabschnitt, bei einem Stand aus einem anderen Tab und bei einem früheren Stand. 20 absichtlich eingebaute Fehler wurden alle erkannt.
- Prüfungen: Lint mit Abhängigkeitsregeln, Format, Typen und Inhalte bestanden. Vitest bestand mit 33 Dateien und 580 Tests. Beide Produktionsbuilds für `/` und `/clan-katzen/` waren erfolgreich. Playwright bestand mit installiertem Chrome in 25 von 25 Fällen, Produktions- und Entwicklungsserver. Firefox und WebKit liefen nicht, weil ihre Playwright-Browser lokal fehlen. Die CI prüft sie erst mit einem Pull Request.
- In Chrome gemessen: alle fünf Größen und vier Textgrößen aus dem Testplan mit dem längsten Text, ohne abgeschnittene Teile. Nur bei 640 × 360 und 150 % rollt der Text. Dazu angesehen: Verhungern im Schlaf, reduzierte Bewegung, frühe und späte Tipper, Klicks und Tasten, auch bei angehaltenen Animationen, beim Tod gehaltener Touch-Stick, Zurück im Browser, beschädigter Stand mit und ohne Vorgänger, Entwicklungsmodus mit doppeltem Aufbau. Bewertet nur vom erstellenden Agenten, kein Screenreader.
- Review durch einen getrennten Agenten für Regeln, Oberfläche und Datensicherheit in mehreren Runden, ohne schweren Befund. Seine kleinen Befunde sind behoben: ungenannter Stand aus einem anderen Tab, fehlender Test für den beschädigten Stand, erster Druck nach gescheitertem Lesen, übersprungener Bildschirm bei doppeltem Enter, Sperre bei angehaltenen Animationen, Leertaste auf der Karte. Die Zeitprüfung aus der letzten Runde las danach ein frischer Agent gegen, siehe nächster Abschnitt.

## K07 Karte und Größentest im Spiel (2026-12-31)

- Die Weltkarte war in 13 von 20 Kombinationen aus Bildschirm- und Textgröße unsichtbar, auch auf dem Handy bei 100 % (gemessen). `.panel-content` ließ den selbst rollenden Kasten auf 0 Pixel schrumpfen. Jetzt behalten die Zeilen ihre Höhe, und das Fenster rollt. Auf niedrigen Bildschirmen bleibt unter der Karte die Legende sichtbar.
- Die Karte öffnet jetzt beim Standort der Katze. Vorher lief das Zentrieren, bevor das Fenster offen war, und die Karte stand immer oben links. `Panel` öffnet deshalb in `useLayoutEffect`.
- Die Karte bleibt mindestens 120 Pixel hoch. Bei 1280 × 720 und 300 % Browserzoom ist die Katze damit noch zu sehen (gemessen).
- Kein Fenster nimmt in den ersten 0,4 Sekunden Tipper, Klicks, Enter oder Leertaste an. Vorher begann ein Doppelklick auf den Bau sofort die Nacht (gemessen), ein doppeltes Enter auf dem Hinweis ebenso. Der Morgen hätte dann den Speicherpunkt ersetzt. Escape und die Kartentaste wirken weiter sofort.
- Nennt der Todesbildschirm nach einem Druck den Stand aus einem anderen Tab, zählt der nächste Druck auch erst nach 0,4 Sekunden.
- Das Pausenmenü beginnt auch auf niedrigen Bildschirmen bei „Fortsetzen“ und gibt den Fokus nach einem Besuch der Einstellungen an das Spiel zurück.
- Im HUD bekommt ein langer Name eine eigene Zeile, bevor er mitten im Wort umbricht. Das Wettersymbol steht auf der Höhe der Uhrzeit.
- `tests/e2e/panels.spec.ts` prüft UI-02 für HUD, Karte, Ortsfenster, Pausenmenü und Touch-Bedienung in allen fünf Größen und vier Textgrößen mit dem längsten erlaubten Namen. Nichts darf abgeschnitten sein oder sich überlappen, jeder Knopf muss erreichbar und groß genug sein (44 Pixel, im HUD 56), und auf der Karte muss die Katze zu sehen sein. Zwei weitere Fälle prüfen den Doppelklick und das doppelte Enter am Bau sowie den Fokus im Pausenmenü. Zwölf absichtlich eingebaute Fehler wurden alle erkannt, ebenso erneut die 20 aus dem vorigen Abschnitt. Die Prüfregeln stehen in `tests/e2e/helpers.ts` und gelten auch für den Startbereich.
- Review: Ein frischer Agent las die Zeitprüfung aus dem vorigen Abschnitt und diese Änderung, nur im Code. Er fand nichts Schweres. Seine sechs Punkte sind behoben und von ihm nachgeprüft: Doppelklick am Bau, Fokus nach den Einstellungen, früher Druck auf einen neu genannten Stand, Mindesthöhe der Karte, unsicherer Tipp im Größentest, zu lockere Größenregeln.
- Sein Hinweis auf langsame CI-Rechner ist ebenfalls umgesetzt. Die Tests warten auf die gezeichnete Welt, und `pressEarly` in `tests/e2e/helpers.ts` verlängert die Wartezeit für den frühen Druck auf das Zehnfache. Diese Fälle bestehen auch, wenn jeder Browserschritt künstlich 450 ms länger dauert.
- Prüfungen: Lint mit Abhängigkeitsregeln, Format, Typen und Inhalte bestanden. Vitest bestand mit 33 Dateien und 580 Tests. Beide Produktionsbuilds für `/` und `/clan-katzen/` waren erfolgreich. Playwright bestand mit installiertem Chrome in 32 von 32 Fällen, Produktions- und Entwicklungsserver. Firefox, WebKit, echte Geräte und ein Screenreader wurden nicht geprüft.
- HUD, Karte, Ortsfenster, Pausenmenü und Touch-Bedienung wurden in allen Größen bei 100 % und 150 % als Bilder angesehen, nur vom erstellenden Agenten.

## K07 Eingaben und Pausen im Browser (2026-12-31)

Regel in `src/app/input/presses.ts`

- Ein Druck gehört zu dem Bildschirm, auf dem er begonnen hat: zu einem Fenster, einem Menü oder dem laufenden Spiel. Ist beim Loslassen etwas anderes offen, bewirkt er nichts. Im laufenden Spiel muss er auch auf demselben Knopf enden, weil dort Knöpfe unter dem Finger auftauchen und sich verschieben.
- Hat ein Druck den Bildschirm gewechselt oder seinen eigenen Knopf entfernt, zählt ein zweiter innerhalb von 0,4 Sekunden und 40 Pixeln nicht. Nach einem Wechsel bewirkt auch ein gehaltener oder doppelter Druck auf Enter oder Leertaste nichts. Sonst zählt jeder Druck. Der Stick ist ausgenommen, weil man ihn gleich nach dem Schließen eines Fensters braucht.
- Browser geben nur einem Finger, der allein aufliegt, einen Klick. Bei mehreren Fingern erzeugt das Spiel ihn selbst, wenn der Finger höchstens eine Sekunde an seiner Stelle lag und dort noch derselbe Knopf ist.

Behobene Fehler, jeweils vorher im Browser gemessen

- Ein Daumen, der auf „Schleichen“ lag, drückte beim Loslassen einen Knopf des Fensters, das sich darunter geöffnet hatte.
- Ein Doppelklick änderte Einstellungen, öffnete nach dem Schließen der Karte den Bau und übersprang beim Erstellen der Katze einen Schritt, vorwärts wie rückwärts. In zwei Bildschirmgrößen begann er das Spiel ohne Übersicht und hätte dabei einen alten Stand ersetzt. Auf „Fortsetzen“ öffnete er im Spiel den Bau oder die Karte.
- Gehaltenes oder doppeltes Enter öffnete ein eben geschlossenes Fenster wieder.
- Escape in den Einstellungen schloss auch das Pausenmenü, und das Spiel lief sofort weiter. Jetzt führt jeder Druck nur einen Schritt zurück.
- Lagen zwei Finger auf, wirkten nur noch Stick, Sprint, Schleichen und Handeln. Karte, Pause, Hinweis und Orte in der Welt ließen sich nicht antippen.
- Tipper auf Orte in der Welt kamen nie an, weil Phaser sie verschluckte. Dessen eigene Eingabe ist jetzt aus.
- Nach dem Drehen des Geräts steuerte der aufliegende Finger in eine falsche Richtung. Jetzt braucht der Stick einen neuen Druck, auch von einem anderen Finger.
- Ein Rechtsklick bei gehaltenem W öffnete das Browsermenü, und die Katze lief weiter.
- Der erste Tipp nach der Maus ging verloren, weil die Touch-Bedienung erschien und den Knopf unter dem Finger wegschob.
- Die Touch-Knöpfe überhörten Klicks, die ohne Finger kommen, aber wie ein Mausklick gezählt sind. Manche Vorlesehilfen sollen so drücken, geprüft ist es nur mit nachgeahmten Klicks.
- An den Pausenzeiten war nichts zu beheben. In einem wirklich verdeckten Chrome-Tab war nach zwei Minuten alles unverändert.

Nachweise

- `tests/e2e/input.spec.ts` prüft UI-01 in 23 Fällen: gehaltene Tasten über Karte und Pause hinweg, gehaltenes und doppeltes Enter, Doppelklick und Doppeltipp, Rechtsklick, geänderte Tasten samt Tausch und Neuladen, Tipper auf Hinweis und Welt, Knöpfe, die unter dem Finger auftauchen, und Klicks ohne Finger. Mit mehreren Fingern dazu Stick, Sprint und Aktion zugleich, abgebrochene, rutschende und ruhende Finger, Tasten und Stick im Wechsel und das Drehen des Geräts. Mehrere Finger gibt es nur in Chromium, über dessen Entwicklerschnittstelle.
- `tests/e2e/pause.spec.ts` prüft SIM-04 in zwei Fällen: zwei verborgene Minuten unter Pause und Einstellungen mit gehaltenem W, verglichen über den ganzen Speicherstand, und das verdeckte Spiel ohne Fenster. `tests/integration/play.test.ts` prüft dasselbe schrittgenau.
- `tests/e2e/creator.spec.ts` prüft den Doppelklick auf „Weiter“ und „Zurück“ in allen Schritten. Die übrigen Fälle warten jetzt zwischen zwei Drücken an derselben Stelle wie ein Mensch.
- 44 absichtlich eingebaute Fehler wurden alle bemerkt, 40 von den Browserfällen und 4 von Vitest, dazu erneut alle 32 aus den vorigen Abschnitten.
- Playwrights eigene Uhr (`page.clock`) taugt für das Spiel nicht. Sie erzwingt 60 Bilder je Sekunde, die sich bei langsamem Zeichnen ohne Ende stauen. Stattdessen gibt es in `tests/e2e/steering.ts` `atOnce` für mehrere Drücke im selben Augenblick und `timeJumps` für eine Zeit, die vorspringt.
- Das Zeitlimit ist jetzt für jeden Browserfall 90 Sekunden. Bisher waren es 30, für drei Fälle schon 90. Das Spiel läuft nur, während es zeichnet, und mit reiner Softwaregrafik brauchte der längste Fall bis zu 22 Sekunden.
- Das installierte Firefox lässt sich ohne Download fernsteuern: `firefox.launch({ channel: 'moz-firefox' })` nutzt WebDriver BiDi. Auf diesem Weg tut `tap` nichts, React überhört `fill`, und eine Seite hinter einem anderen Tab gilt als verborgen. Ein Hilfsskript, das nicht im Repository liegt, gleicht das aus und legt auch mehrere Finger auf. In Firefox 162 bestanden damit 54 von 55 Fällen. Der letzte wartet auf den Klick nach einem langen Druck, den nur Chrome schickt. Ohne diese eine Zeile besteht auch er.
- Review: Zwei getrennte Agenten lasen die Änderung, nur im Code. Der erste blieb hängen und wurde beendet. Sein Hinweis, dass auch der erste von mehreren Fingern seinen Klick verliert, ist umgesetzt. Der zweite meldete acht Punkte und in drei Nachprüfungen je einen weiteren. Alle sind behoben oder unten als Grenze genannt. Die letzte Korrektur folgt seinem Vorschlag und wurde nicht noch einmal gelesen.
- Prüfungen: Lint mit Abhängigkeitsregeln, Format, Typen und Inhalte bestanden. Vitest bestand mit 33 Dateien und 582 Tests. Beide Produktionsbuilds für `/` und `/clan-katzen/` waren erfolgreich. Playwright bestand mit installiertem Chrome in 58 von 58 Fällen, Produktions- und Entwicklungsserver. Eingaben, Pausen, Tod, Schlaf und Erstellen bestanden auch mit reiner Softwaregrafik. WebKit, die festgelegten Browser der CI, echte Geräte und ein Screenreader wurden nicht geprüft.

Bekannte Grenzen

- „Sprinten“ steht anfangs auf „Halten“, und ein Klick ohne Finger kann nichts halten. Mit Tastatur oder Screenreader wirkt der Touch-Knopf erst, wenn in den Einstellungen „Umschalten“ gewählt ist.
- Ein Klick ohne Finger kann einmal verloren gehen: innerhalb einer Sekunde nach einem Wischen, oder auf einem Touch-Knopf, den davor ein Finger lange gehalten hat. Der nächste zählt.
- „Weiter“ oder „Zurück“ zweimal an derselben Stelle innerhalb von 0,4 Sekunden zählt einmal.
- Firefox öffnet sein Menü bei Umschalt und Rechtsklick immer.
- Nach dem Drehen bleibt der Knopf des Sticks ausgelenkt, bis der alte Finger sich bewegt oder loslässt. Die Katze steht dabei.
- Auf echten Geräten und mit Screenreader ungeprüft: der selbst erzeugte Klick und die Klicks ohne Finger.

## K07 Ziele mit der Maus markieren (2026-12-31)

Verhalten nach GDD §5.1

- Ein Klick oder Tipp auf einen Ort in Reichweite öffnet ihn wie bisher, bis 1,5 Felder neben dem Ort. Sonst wird der nächste entdeckte Ort dieses Gebiets zum Ziel, der höchstens 2,5 Felder vom Zeiger entfernt liegt. Der größere Abstand ist nötig, weil Baue und Bäume breiter gezeichnet sind. Die Katze läuft nie von selbst los.
- Es gibt weiter nur ein Ziel. Ein neues ersetzt das alte. Dasselbe noch einmal zu wählen ändert nichts, damit ein Doppelklick es nicht wieder löscht. Beendet wird es am Zielfeld im HUD, in der Liste oder durch die Ankunft.
- Einen unbekannten Ort markiert ein Klick nicht. Das HUD sagt dann drei Sekunden lang „Unbekannter Ort. Geh näher heran.“ Ein neues Ziel, eine Entdeckung oder ein anderes Gebiet beendet diese Meldung.
- Ein Rechtsklick setzt nur auf dem Kartenbild ein Ziel: den nächsten entdeckten Ort bis 16 Pixel neben dem Zeiger (bei 100 % Textgröße), sonst das Gebiet. In der Welt und mit der Menütaste setzt er nichts. Die Antwort steht direkt unter der Karte, auch die Ablehnung: unbekannt, gesperrt, kein Ort oder schon dort. Vor der ersten Antwort steht dort ein Hinweis auf den Rechtsklick, bei Touch-Bedienung nicht.
- Ein Ring auf der Karte zeigt das Ziel, bei einem Gebiet am Eingang. Bei dem Ort, an dem die Katze steht, zeigt die Liste „Du bist hier“ statt eines Knopfs.

Entscheidungen

- Freie Stellen lassen sich nicht markieren. Datenvertrag und Speicherstand kennen als Ziel nur entdeckte Orte und bekannte Gebiete, und das GDD nennt nichts anderes.
- Linksklick und Tipp auf das Kartenbild setzen nichts. Im Lager liegen die Punkte nur etwa 7 Pixel auseinander, für Finger und Tastatur ist die Liste da.
- `Track` gilt jetzt auch in einem laufenden Schritt. Es zählt der letzte Befehl des Schritts. Ein unzulässiger ändert nichts, ebenso einer auf einen Ort, der schon in Reichweite ist.
- Ein Rechtsklick zählt nach derselben Regel wie jeder Druck nur auf dem Bildschirm, auf dem er begonnen hat. Unter Windows kommt er erst beim Loslassen und hätte sonst eine Karte getroffen, die inzwischen offen ist.

Dabei gefundene und behobene Fehler

- Von den meisten Feldern fremden Gebiets fand die Wegsuche kein Ziel (gemessen: Fluss 106 von 176, Wind 157 von 228, Schatten 255 von 352 Feldern). Jede Markierung wäre dort abgelehnt worden. Wer auf fremdem Gebiet steht, darf es jetzt auf dem Weg durchqueren, von außen führt weiter kein Weg hindurch.
- Bei 800 × 600 und großer Schrift ragte das ✕ aus dem Zielfeld. Mit einer breiten Schrift wie Verdana zerfiel der Text in einzelne Silben, und eine zweite Meldung schob die Touch-Knöpfe aus dem Bild. Die Uhrzeit hat jetzt eine eigene Zeile, das Zielfeld steht darunter zwischen Status und kleiner Karte, und Meldungen verschieben die Bedienung nie. Das ist für die CI wichtig, weil Linux oft eine solche Schrift verwendet.
- Bei 360 × 640 verdeckte der Hinweis zum Querformat das Zielfeld und Meldungen. Er liegt jetzt im Raster der Anzeige direkt über dem Handeln-Hinweis. Auf noch kleineren Bildschirmen lässt er sich scrollen, statt die Bedienung aus dem Bild zu schieben (gemessen bei 320 × 568 und 360 × 560 mit Verdana und 150 %).
- Ein Doppelklick auf einen Ort am oberen Rand setzte das Ziel und beendete es gleich wieder, weil das Zielfeld unter dem Zeiger erschien. Der zweite Druck zählt jetzt allgemein nicht, wenn an der Stelle des ersten inzwischen etwas anderes liegt.

Nachweise

- `tests/e2e/marking.spec.ts` prüft in acht Fällen Klick, Doppelklick, Rechtsklick und Tipp in der Welt, Speichern und Neuladen, unbekannte Orte, die Reihenfolge von Fund und Antwort, die Karte bei 125 % Textgröße mit jeder Antwort, gesperrte Gebiete und den Rechtsklick, der in der Welt beginnt. `tests/integration/tracking.test.ts` und `tests/integration/play.test.ts` prüfen die Regeln schrittgenau, `tests/unit/world.test.ts` die Wege aus fremdem Gebiet.
- Die Größenprüfung in `tests/e2e/panels.spec.ts` läuft jetzt mit dem längsten Ziel und der neuen Meldung und prüft, dass weder eine beliebig lange Meldung noch der Hinweis zum Querformat die Bedienung verschiebt.
- Gegenproben: Die Tests bemerkten 56 von 57 absichtlich eingebauten Fehlern in Eingabe und Darstellung, 22 von 24 in den Regeln und alle 32 aus früheren Abschnitten. Unbemerkt blieben drei: Der Umbruch im Zielfeld ist nur eine zusätzliche Absicherung, die Größenprüfung besteht auch ohne ihn. Die Regel „schon in Reichweite“ ist doppelt abgesichert. „Kein Weg“ kommt auf den heutigen Karten nicht vor.
- Ein getrennter Review-Agent prüfte Regeln, Eingabe, Darstellung und Barrierefreiheit. Seine sechs Befunde und drei kleinere Reste sind behoben. Für jeden behobenen Fehler im Spiel gibt es einen Test, der ohne die Korrektur scheitert.
- Am 2026-12-31 bestanden 600 Unit- und Integrationstests, Typprüfung, Lint, Format, Inhaltsprüfung und beide Produktionsbuilds. In Chrome bestanden alle 66 Browserfälle. Mit reinem Software-Rendering bestanden Eingabe, Markierung und Größen in 38 von 38 Fällen, noch ohne die letzten beiden kleinen Korrekturen. In Firefox 162 bestehen dieselben Dateien bis auf einen Fall, der auf einen Klick nach langem Druck wartet, den nur Chrome sendet. Nicht geprüft sind WebKit, die Browser der CI, echte Geräte und Screenreader.

Bekannte Grenzen

- Bei 360 × 640 und 150 % Textgröße bleibt neben Zielfeld und Querformat-Hinweis kein Platz für eine Meldung. Der Hinweis verdeckt sie, bis man ihn schließt.
- Bei 1024 × 500 und 150 % Textgröße verdeckt die Statusanzeige den Steuerknüppel, weil dort noch das große Layout gilt. Das war schon vor dieser Änderung so.
- Ein Doppelklick auf „Route anzeigen“ in der Kartenliste setzt die Route und beendet sie gleich wieder, weil beide Male derselbe Knopf gemeint ist. Auch das war schon so.
- `importSave` in den Browsertests wartet nach der Dateiauswahl eine halbe Sekunde. Sonst gilt der nächste Klick auf dieselbe Stelle als zweite Hälfte eines Doppelklicks. Ein Mensch kann in dieser Zeit keine Datei wählen.
- Ein Ziel geht verloren, wenn im selben Augenblick (bis 50 Millisekunden nach dem Klick) ein Fenster aufgeht. Der Klick muss dann wiederholt werden.
- Ein langer Druck auf die Karte löst auf Android ebenfalls das Kontextmenü aus und müsste das Ziel setzen. Geprüft ist das nicht.
- Die Regel für Orte ohne Weg („Dorthin führt kein Weg.“) ist mit den heutigen Karten nicht auslösbar, weil jeder Ort erreichbar ist.

## K09 Fressen, Haufen und Versorgung (2026-12-31)

Regeln, im Spiel und in der Simulation dieselben (`src/app/rules.ts`)

- Ein Tag läuft an den Grenzen aus GDD §3 und den Systemregeln ab. 06:00: Alles Alte verdirbt überall zugleich, der alte Tag wird abgeschlossen, Verletzte und Wild erholen sich, Kräuter wachsen nach, jede Katze hat wieder Bedarf, die Jäger des Tages stehen fest. 08:00 und 15:00 gehen sie los, 09:00 und 16:00 kommen sie zurück, 09:30 bei Bedarf die Notjagd. 12:00 fressen die fünf Schutzbedürftigen und die Verletzten, 18:00 alle übrigen. 16:00 sammelt und behandelt die Heilerin.
- Jede Portion wird genau einmal gebucht (`src/game/core/ledger.ts`). Der Haufen muss immer gleich Anfang plus Zugänge minus Fressen minus Verderb sein, jede Katze frisst höchstens einmal am Tag, und jeder Bericht führt zum Anfang des nächsten Tages. `check-state.ts` prüft das bei jedem Laden und Speichern.
- Gewöhnliche Jagden bringen 7 und 6 Portionen, im Training 9 und 8, verändert durch Regen, Jahreszeit und Schwierigkeit. Sie bestehen nur aus Tieren, die im Jagdgebiet des Tages leben und gerade unterwegs sind. Was nicht mehr auf den Haufen passt, entsteht nie.
- Vor einer eigenen Mahlzeit warnt das Spiel, wenn Schutzbedürftige leer ausgingen oder wenn die Katze satt ist. Bestätigt sie trotzdem, kostet das einmal am Tag 3 Ruf, in T03 nichts.
- Die Notration bei der Heilerin gibt es alle drei Tage, wenn Beutel und Haufen leer sind und Gesundheit unter 25 oder Hunger unter 10 liegt.
- Abgelegte Beute liegt immer auf begehbarem Boden in Reichweite, nie in einer Wand oder unter einem Busch.
- Frühere Spielstände der Schemaversion 1 ohne Versorgung bekommen beim Laden einen passenden Anfang (`src/app/slots/supply-defaults.ts`). Die Originalbytes bleiben unverändert, halb ausgefüllte Stände werden abgelehnt.

Bedienung

- „Beutel“ im HUD oder die Taste I: Beute mit Alter und Portionen, Kräuter, Fressen, Ablegen und im Lager Abgeben. I schließt ihn wieder, solange keine Rückfrage offen ist. Gespeicherte Tastenbelegungen behalten jede eigene Wahl.
- Am Haufen: Bestand, heute Versorgte, Ausblick auf die nächste Mahlzeit, „Alles ablegen“, einzelne Stücke, Fressen. Bei fast vollem Haufen steht dort, wie viele Portionen noch passen und welches Stück zu groß ist. Beim Bau der Heilerin: Vorrat, „Kräuter abgeben“, Notration.
- Das Ergebnis einer Aktion und der Grund, warum die wichtigste Aktion gerade nicht geht, stehen in getrennten Zeilen. Dieselbe Meldung zweimal hintereinander gilt als zwei Meldungen, auch für Screenreader.
- Der Haufen liegt sichtbar in der Welt und wächst mit den Portionen. Abgelegte Beute und reife Kräuter liegen als Bilder da und lassen sich mit E, einem Klick oder einem Tipp nehmen. Beute am letzten Tag ist blass.
- Ein Druck gilt dem, was beim Drücken dort lag (`src/ui/aim.ts`). Läuft die Katze vor dem Loslassen weiter, bekommt sie trotzdem das Gemeinte oder die Antwort „Zu weit entfernt.“ Ein Doppelklick nimmt ein Stück und öffnet nichts, ein gehaltenes Enter drückt einmal. Verschwindet der Knopf mit seiner Aktion, hat wieder das Spiel den Fokus.
- Am Morgen zeigt der Bericht den vergangenen Tag, dann „Neuen Tag beginnen“. Derselbe Bericht steht im Pausenmenü. Im Lager melden kurze Hinweise, was die Jäger bringen und wenn der Vorrat knapp wird. Verdeckt ein Fenster sie, warten sie.
- Auf kleinen Bildschirmen nehmen Fenster fast die ganze Fläche ein. Die wichtigste Aktion steht immer sichtbar unten.

Entscheidungen

- Innerhalb einer Gruppe frisst zuerst, wer am schlechtesten versorgt ist, erst danach entscheidet die ID. Die Systemregeln nannten nur die ID. Damit hungerten in jeder Knappheit dieselben Katzen, und ohne Hilfe des Spielers wurden nur 34 % statt 79 % der Mahlzeiten gedeckt. Begründung und Zahlen stehen im [Entscheidungsregister](../DECISIONS.md), umkehren lässt sich das in `mealOrder`.
- Jagdgebiet und Vorrang stehen nicht im Spielstand, sie folgen aus Tag, Rolle und Verletzung. Weitere kleine Festlegungen stehen ebenfalls im Register.
- Die Rückfrage kommt vor jeder einzelnen Portion. GDD §6.7 verlangt eine einmalige Warnung je Mahlzeit, und jedes Fressen gilt hier als Mahlzeit.
- Die Heilerin behandelt eine Katze am Tag, auch wenn sie selbst verletzt oder unterwegs ist. Nur das Sammeln fällt dann aus.
- Eine Notjagd des nächsten Morgens steht nicht im Ausblick, weil sie erst am Morgen feststeht.
- Der abgetrennte Prototyp `food-ledger.ts` ist samt Test entfernt. Die Buchführung im Spielstand ersetzt ihn, ohne wachsende Historie.

BAL-01 für die Versorgung (`npm run sim`, 20 Seeds × 80 Tage, zehn Spielweisen, 16.000 Tage, 6 bis 10 Sekunden)

| Spielweise | Versorgt | Schlechteste zehn Tage | Haufen um 20:00 (min/Mitte/max) | Tage mit Hinweis auf knappen Vorrat | Eigene Mahlzeiten versagt |
|---|---|---|---|---|---|
| Nichts abgeben | 79,4 % | 109 von 160 | 0 / 0 / 15 | 98,8 % | 1.379 |
| Erwartete Menge (5/3/6/8) | 100 % | 160 | 0 / 11 / 20 | 70,1 % | 0 |
| Zehn mehr am Tag | 100 % | 160 | 26 / 28 / 28 | 0 % | 0 |
| Jeden dritten Tag fehlt ein Jäger | 96,2 % | 143 | 0 / 0 / 20 | 94,4 % | 606 |
| Nur Regen und Schnee | 100 % | 160 | 0 / 0 / 20 | 92,5 % | 780 |
| Jeden Tag zehn | 100 % | 160 | 22 / 26 / 28 | 0 % | 0 |
| Immer klares Wetter | 100 % | 160 | 18 / 18 / 20 | 0 % | 0 |
| Drei Tage nichts, dann 10 und 11 | 97,8 % | 146 | 0 / 10 / 22 | 67,5 % | 320 |
| Regelmäßig verletzte Katzen | 97,4 % | 151 | 0 / 0 / 20 | 92,1 % | 550 |
| Hilfe erst nach 40 Tagen | 90,2 % | 109 | 0 / 0 / 15 | 98,8 % | 796 |

- Kein Lauf hat einen Buchungsfehler, einen negativen Bestand oder eine zu schwache Katze. Drei Tage ohne Jagd lassen 5 Portionen übrig, zwei Jagdtage bringen den Haufen zurück auf 16.
- Fehlt jeden dritten Tag ein Jäger, erreicht Seed 9 in seinen schlechtesten zehn Tagen 143 statt 144 Mahlzeiten. Das GDD nimmt belegte Abwesenheiten vom Ziel aus, deshalb ist nichts nachgestellt.
- **Befund zur Balance, nichts geändert:** Mit der erwarteten Menge wird jede Katze satt, der Haufen erreicht um 20:00 aber nie den Normalwert 24 aus GDD §6.7, und an 70 % der Tage meldet das Spiel einen knappen Vorrat. Ursache ist der Regen, denn bei klarem Wetter kommt der Hinweis nie. Ob das so gewollt ist, muss der Auftraggeber entscheiden, sobald die Jagd aus K11 echte Mengen liefert.
- Mit zehn Portionen mehr am Tag verderben 9,7 Portionen, und 4,9 passen nicht auf den Haufen.
- Grenzmarker, Ereignisse und Kämpfe der Prüfung BAL-01 folgen mit ihren Paketen.

Nachweise

- Am 2026-12-31 bestanden 835 Unit- und Integrationstests, Typprüfung, Lint mit Abhängigkeitsregeln, Format, Inhaltsprüfung und beide Produktionsbuilds. `npm run sim` lief mit 16.000 Tagen ohne Buchungsfehler.
- In Chrome bestanden alle 99 Browserfälle auf dem Produktionsbuild und dem Entwicklungsserver. In Firefox 162 bestanden 93 von 94 Fällen für den Produktionsbuild, der letzte wartet auf den Klick nach einem langen Druck, den nur Chrome schickt. Mit reinem Software-Rendering bestanden Essen, Zielen, Markieren, Größen und Eingabe in 71 von 71 Fällen, mit der breiten Schrift Verdana Essen, Größen und Ruhe in 32 von 32 Fällen.
- Zwei getrennte Review-Agenten prüften Regeln und Bedienung nur lesend. Der Regel-Review spielte rund 99.500 Zufallsschritte, 117 Vergleiche zwischen Schlafen und Wachen und 7.500 mit vertauschter Reihenfolge und rechnete 14.400 Tagesberichte nach. Gefunden und behoben sind: abgelegte Beute in Hindernissen, danach ließ sich der Notexport nicht einlesen; ein Ausblick am Abend, der die Änderungen am Morgen vergaß; ein Clanfehler in einer bearbeiteten Datei, der erst spätere Speicherpunkte scheitern ließ; toter Code.
- Der Bedien-Review sah sich die Fenster in fünf Größen und vier Textgrößen an, maß Kontraste ab 8,9 : 1 und 0,10 ms je Bild mit 64 Stücken. Gefunden und behoben sind: Drücke, die etwas anderes trafen als beim Drücken gemeint, Knöpfe am fast vollen Haufen, die nur scheitern konnten, die Beuteltaste während einer Rückfrage, ein verlorener Tastaturfokus, eine Meldung, die den Sperrgrund verdeckte, falsche Einzahl und wiederholte Meldungen, die kein Screenreader vorlas.
- Beide Reviews zeigten Änderungen am Programm, die kein Test bemerkte. Jetzt schlagen bei allen 118 absichtlich eingebauten Regel- und Ablauffehlern und bei 14 Bedienfehlern Tests an, an der jeweils passenden Stelle.
- Die gesamte Oberfläche hat nur der erstellende Agent und ein Review-Agent angesehen, keine Person.

Bekannte Grenzen

- Bis zur Jagd in K11 füllt sich der Beutel nur durch Aufheben. In einem neuen Spiel gibt es deshalb noch keine eigene Beute. Die garantierte Maus für hungrige Katzen gehört ebenfalls zur Jagd.
- Im Tagesbericht fehlen noch Freundschaften, Aufgaben und Grenzmarker, sie kommen mit ihren Paketen.
- Bei 640 × 360 und 150 % Textgröße verdecken drei Touch-Knöpfe die untersten 6 Pixel der Morgenmeldung, der Text bleibt lesbar.
- Verschwindet der Handeln-Hinweis, während ein Finger darauf liegt, geschieht beim Loslassen nichts.
- Nicht geprüft sind WebKit, die Browser der CI, echte Geräte und Screenreader.

## K10 Ankommen im Clan (2026-12-31)

Aufgaben und Belohnungen

- T01 läuft vollständig: vier Sekunden laufen, Ernennung durch Eschenstern, Haufen, Heilerbau und Schülerbau in beliebiger Reihenfolge, Bericht bei Birkenfeder, Speicherpunkt. Die Lektion steht als Daten in `src/game/content/quests.ts`, die Regeln dazu in `src/game/systems/quests.ts`.
- Aufgaben bewegen sich nur durch gemeldete Ereignisse, und jedes zählt für jede Aufgabe genau einmal, auch nach dem Laden. Der Bericht beendet alles in einem Zug: Stand der Aufgabe, Freigabe der Mentorin, nächste Lektion, Belohnung und Speicherpunkt.
- Braucht eine Aufgabe einen Nachweis, eine Zählweise oder eine Belohnung, die noch niemand gebaut hat, bricht der Start des Spiels ab und nicht erst die Lektion.
- Das erste Gespräch des Tages mit einer Katze bringt 1 Freundschaft, eine Portion aus dem eigenen Beutel 4, höchstens 8 am Tag. Die ersten zwei Portionen eines Tages bringen dazu je 1 Ruf.
- A05 „Wächter des Waldes“ kommt schon am ersten Tag, weil die Marken frisch beginnen (siehe [GDD-Prüfung](../design/GDD_REVIEW.md)). A01 „Die erste Spur“ wartet auf die Jagd aus K11, seine Regel ist da und getestet.
- `check-state.ts` prüft Aufgaben, Freundschaft, Erinnerungen und Erfolge bei jedem Laden und Speichern. Stände aus K05 bis K09 bekommen beim Laden die Lektion ihres Ausbildungsstands (`src/app/slots/quest-defaults.ts`), halb ausgefüllte werden abgelehnt.

Leben im Lager

- Alle sechzehn Katzen haben ein eigenes Aussehen, einen Platz am Tag und ein Nest. Sie gehen abends schlafen, stehen morgens auf, putzen sich, fressen nach einer Mahlzeit, sehen den Spieler an und gehen einander aus dem Weg. Wer steht, macht Platz. Wer geht, geht um andere herum und lässt sich von niemandem aufhalten. Die Jäger des Tages verlassen das Lager sichtbar durch den Durchgang zu ihrem Jagdgebiet und kommen vor ihrem Ertrag zurück. Solange die Ernennung aussteht, sitzt der Clan am Hochstein. Nach einer Nacht oder einem Nickerchen ist jede Katze dort, wo die Uhrzeit sie hinführt.
- Wo eine Katze steht, entscheidet nichts. Mahlzeiten, Jagden und Haufen werden wie in K09 gebucht.
- Birkenfeder wartet während T01 zu jeder Stunde an ihrem Platz beim Haufen.

Gespräche

- 110 Dialogknoten mit 114 Seiten: 6 für T01, 104 für den Alltag, je Katze 5 bis 8. Sie hängen von Tageszeit, Wetter, Vorrat, Zustand des Spielers, Erinnerungen und Erfolgen ab. Eine Wunde oder Hunger des Spielers geht dabei vor allem, was dem Clan fehlt. Im jetzigen Spiel sind 71 Knoten zu hören, die übrigen brauchen spätere Tage, Jagd oder Grenzgänge und damit K11 und mehr. Die volle Bibliothek aus dem Inhaltsverzeichnis gehört zu K16.
- Vier Beispielzeilen aus GDD §14.3 setzen Grenzgang, Feder, Rettung oder gemeinsames Training voraus. Sie kommen mit K14 und K16.
- Ein Gespräch zählt mit seiner letzten Seite. Wer es vorher mit Esc verlässt, ändert nichts.

Bedienung

- E, die Leertaste oder ein Druck auf „Weiter“ blättert. E beantwortet nie eine Frage. Nach jeder neuen Seite zählt 0,4 Sekunden lang kein weiterer Druck, egal ob mit Taste, Maus oder Finger, und keiner, der auf der Seite davor begonnen hat. „Überspringen“ führt bis zur Frage oder zur letzten Seite.
- Während eines Gesprächs rückt die Kamera beide Katzen in die Mitte des Platzes, den das Fenster übrig lässt. Meldungen treten so lange zurück, auf kleinen Bildschirmen auch Werte, Vorrat und Knöpfe.
- Tasten und Maus blenden die Knöpfe für Finger aus und zeigen wieder Tastenhinweise, die nächste Berührung holt sie zurück. Esc ändert daran nichts, und unter einem Finger verschwindet nichts. Der Zurück-Knopf des Browsers beendet ein Gespräch und öffnet sonst die Pause. Wer ein Fenster schließt, das über einem anderen lag, findet den Fokus auf dem Knopf, der es geöffnet hat.
- Oben steht, was als Nächstes zu tun ist, mit den belegten Tasten oder der Berührung, dem Fortschritt und einem Pfeil. Die Anzeige lässt sich dauerhaft einklappen und wird schmal, solange ein eigenes Ziel führt. F nimmt zuerst das eigene Ziel weg und wechselt dann durch die offenen Ziele der Aufgabe.
- Über der gesuchten Katze schwebt ein Dreieck, die Minikarte und die Weltkarte zeigen denselben Ort.
- J oder ein Tipp auf die Anzeige öffnet das Aufgabenbuch mit erledigten und offenen Zielen, abgeschlossenen Aufgaben und Erfolgen. Hilfe mit neun Themen gibt es in der Pause und im Aufgabenbuch.
- Nach dem Bericht wartet das Spiel, bis der Stand auf der Platte ist. Schlägt das fehl, bietet es „Erneut versuchen“, „Notexport“ und den Weg ins Hauptmenü an.
- Neuigkeiten des Clans erscheinen nacheinander, jede fünf Sekunden lang. Wo nur eine Meldung Platz hat, steht das Speichersymbol vor ihr, damit keine zweite Zeile auf die Knöpfe rutscht.
- Meldungen über Erfolge kommen einzeln, warten auf geschlossene Fenster, andere Meldungen und auf die Ernennung, auch wenn das Spiel vorher verlassen wurde, und lassen sich in den Einstellungen abschalten.

Entscheidungen

- Die Antwort an Eschenstern zählt schon, während die vier Sekunden Laufen noch fehlen. Der Weg zum Hochstein dauert weniger lang. Das und die kleineren Festlegungen stehen mit Begründung im [Entscheidungsregister](../DECISIONS.md).

Nachweise

- Am 2026-12-31 bestanden 1141 Unit- und Integrationstests, Typprüfung, Lint mit Abhängigkeitsregeln, Format, Inhaltsprüfung und beide Produktionsbuilds. `npm run sim` lief mit 16.000 Tagen ohne Buchungsfehler und mit denselben Zahlen wie in K09.
- In Chrome bestanden alle 120 Browserfälle auf dem Produktionsbuild und dem Entwicklungsserver. In Firefox 162 bestanden 116 von 117 Fällen für den Produktionsbuild, der letzte wartet auf den Klick nach einem langen Druck, den nur Chrome schickt. Mit reinem Software-Rendering bestanden alle 117 Fälle, mit der breiten Schrift Verdana alle 67 aus fünf Testdateien.
- Zwei getrennte Review-Agenten prüften Regeln und Bedienung nur lesend. Der Regel-Review spielte 72 ganze Lektionen mit 13.755 Neuladungen, in denen alles genau einmal zählte, öffnete 71 echte Stände aus K05 bis K09 und fast 34.000 veränderte und ging 936.000 Schritte durch das Lager, ohne eine Katze in einer Wand. Gefunden und behoben sind: Katzen, die minutenlang aneinander auf der Stelle traten; gespeicherte Blickrichtungen, die den eigenen Stand unlesbar machten; zwei Aufgaben mit derselben Katze; Besuche, die außer der Reihe zählten; lückenhafte Prüfungen von Aufgaben und Freundschaft; Katzen, die nach einer Nacht noch dort standen, wo sie abends waren; Sätze, die nicht zur Lage passten.
- Der Bedien-Review sah 680 Bildschirme in fünf Größen von 85 bis 150 % und spielte die Lektion nur mit Tasten und nur mit Fingern. Gefunden und behoben sind: Katzen, die während ihres Gesprächs verdeckt waren; zwei schnelle Drücke verschiedener Art, die eine Seite übersprangen oder eine Frage beantworteten; Drücke, die auf einer Seite begannen und auf der nächsten wirkten; ein Klick auf den Text, nach dem Enter nichts mehr tat; der Zurück-Knopf des Browsers; Knöpfe für Finger, die nach einer Berührung nie mehr verschwanden; „Gib mir noch einen Moment.“ genau dort, wo eben noch „Weiter“ war; ein verlorener Tastaturfokus; eine verlorene Erfolgsmeldung; uneinheitliche Namen für Karte und Aufgabenbuch.
- Beide Reviews zeigten Änderungen am Programm, die kein Test bemerkte. Jetzt schlagen bei allen 183 absichtlich eingebauten Regel- und Ablauffehlern und bei 28 Bedienfehlern im Browser Tests an. Zwei weitere Bedienfehler blieben ohne Wirkung, weil dort eine zweite Sicherung greift.
- Der Lauf mit Software-Rendering zeigte nach den Reviews noch einen Fehler: Am Morgen lag bei 640 × 360 und 150 % Schrift die Meldung zum neuen Tag auf den Knöpfen, solange darüber „Gespeichert“ stand. Nach der Korrektur wurden 324 Verbindungen von Aufgabe, eigenem Ziel, Speichermeldung und anderen Meldungen in sechs Größen, drei Schriftgrößen und zwei Schriften gemessen, keine liegt auf einem Knopf.
- Die Korrekturen nach den Reviews hat der erstellende Agent selbst geprüft, mit den Skripten der Reviews, neuen Tests und Bildern. Ein zweites Review gab es nicht.
- Die Skriptzeit je Bild liegt im Lager bei 0,78 bis 0,89 ms statt 0,57 bis 0,65 ms in K09, beide Male bei rund 128 Bildern je Sekunde (1280 × 720, Chrome auf dem Entwicklungsrechner). Mit sechsmal verlangsamtem Prozessor sind es bei 640 × 360 4,7 bis 5,9 ms und 112 bis 128 Bilder je Sekunde. Dabei fiel auf, dass die ersten vier Sekunden Laufen die ganze Anzeige 20-mal je Sekunde neu zeichneten. Ihr Balken bewegt sich jetzt in 20 Stufen.
- Die gesamte Oberfläche haben nur der erstellende Agent und ein Review-Agent angesehen, keine Person.

Bekannte Grenzen

- Nach T01 geht es bis K11 nicht weiter. Lager und Sandkuhle stehen offen, um 20:00 Uhr des ersten Tages hält die Uhr mit „Deine Ausbildung wartet auf dich.“, und das Aufgabenbuch sagt, dass die nächste Lektion noch fehlt.
- Eine Portion geben kann man erst, wenn man Beute hat. In einem neuen Spiel gibt es sie bis zur Jagd aus K11 nicht.
- Die Zeremonie hat noch keinen Ton, das Lager nachts kein eigenes Licht, und die eigene Katze putzt sich noch nicht (K12).
- Während eines Gesprächs rückt die Kamera weiter als drei Felder vom Spieler ab. Die Regel für unsichtbar entstehende Beute gilt dann nicht, das Spiel steht in dieser Zeit still.
- Reicht der Platz für die gewählte Textgröße nicht, lässt die Aufgabenanzeige zuerst ihren Titel und dann die hinteren Zeilen weg, beides steht im Aufgabenbuch. Bei 360 × 640 und 150 % Schrift verdeckt sie ausgeklappt die obere Hälfte der eigenen Katze, am oberen Rand einer Zone die ganze. Eingeklappt ist die Katze frei, mit der üblichen Schrift auch immer bei 125 % und auf größeren Telefonen (gemessen bei 390 × 844 und 414 × 896).
- Bei 960 × 540, 150 % Schrift und einem Namen, der zwei Zeilen braucht, reicht die Wertetafel 23 Pixel weit unter den Steuerknüppel. Diese Größe gehört nicht zu den geprüften.
- Bei 640 × 360 und 150 % Schrift reicht das Fenster mit dem neuen Namen fast bis zum oberen Rand und verdeckt beide Katzen. Auf allen anderen Seiten und Größen sind sie zu sehen.
- Eine Richtungstaste, die vor dem nächsten Schritt der Simulation (alle 50 ms) wieder oben ist, bewegt die Katze nicht. Das gilt seit K07 und gehört zum Feinschliff in K12.
- Nicht geprüft sind WebKit, die Browser der CI, echte Geräte und Screenreader.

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
- Fenster überhören Drücke in den ersten 0,4 Sekunden (`--settle-ms` in `src/ui/base.css`), wie schon die Rückfragen in `src/ui/parts.tsx`. Die UX-Regeln nennen nur den umgekehrten Fall, dass der Klick zum Schließen nicht in die Welt gelangt.
- Ein Druck wirkt nur dort, wo er begonnen hat, und die zweite Hälfte eines Doppeldrucks erreicht keinen neuen Bildschirm. GDD und UX-Regeln verlangten nur, dass keine Aktion hinter ein Fenster gelangt. Die genauere Regel steht jetzt in den UX-Regeln und der Architektur, Einzelheiten im Abschnitt „K07 Eingaben und Pausen im Browser“.
- Innerhalb einer Versorgungsgruppe frisst zuerst die am schlechtesten versorgte Katze, die Systemregeln nannten nur die ID. Jagdgebiet und Vorrang der Jäger stehen nicht im Spielstand, sie folgen aus Tag, Rolle und Verletzung. Die im Datenvertrag genannten `rateRemainders` gibt es nicht, weil keine Rate einen Rest übrig lässt.
- Der Haufen ist als wachsendes Bild in der Welt zu sehen, das GDD verlangt nur Zahl und Fenster. Die wichtigste Aktion eines Fensters steht in seiner Fußzeile, auf kleinen Bildschirmen nehmen Fenster fast die ganze Fläche ein.
- Gespeicherte Tastenbelegungen aus früheren Ständen bekommen für neue Aktionen eine freie Taste, jede eigene Wahl bleibt.
- Die Ernennung in T01 zählt schon während der vier Sekunden Laufen, alle anderen Schritte bleiben in der Reihenfolge des Inhaltsverzeichnisses. Ein Gespräch zählt mit seiner letzten Seite, E blättert nur und beantwortet nie eine Frage. Begründungen stehen im [Entscheidungsregister](../DECISIONS.md).
- Während eines Gesprächs darf die Kamera weiter als drei Felder vom Spieler abrücken, damit beide Katzen zu sehen sind.
- Wo eine Katze gerade steht, entscheidet nichts. Mahlzeiten, Jagden und Haufen richten sich weiter nach der Uhr.

## Offen aus K03

- Auslöser im Spiel: Rückkehr ins Lager (K07) sowie Schlaf und Tageswechsel (K08) sind angebunden; Tutorial-, Story- und Szenen-Speicherpunkte folgen. `Saver.flush` darf nur an einer sicheren Grenze laufen.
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

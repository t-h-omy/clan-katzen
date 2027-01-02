# Übergabe für K01–K12

Bei jeder Wiederaufnahme zuerst diese Datei, dann `git status`, den letzten Commit und den [Fortschritt](../IMPLEMENTATION_STATUS.md) lesen und mit dem tatsächlichen Stand vergleichen. Abgeschlossene Pakete nicht neu beginnen.

| Punkt | Stand |
|---|---|
| Zweig | `codex/k07-fortsetzung` auf GitHub, auf Basis von `claude/t-h-omyclan-katzen-planning-docs` |
| Basis | `main` bei `0ac6dba` |
| Ausgangsstand | `8231909` enthält K07-Arbeiten, die nach der bisherigen Übergabe auf K06 folgten. Davor `368b38d` K05, `8707b27` K04, `129c257` K03, `ead6ae2` K02, `4e9804c` K01, `7024344` Planungsimport. Aktuellen Commit mit `git log -1` prüfen. |
| Abgeschlossen | Planungsimport, Freigaben, K01–K06. K07–K12 sind umgesetzt, geprüft und warten auf ihre Abnahme. |
| Offen | Eine Person, die die Bedienung nicht kennt, spielt den ersten Tag. Jemand hört sich Musik und Geräusche an. WebKit mit dem Spiel selbst, die festgelegten Browser der CI, echte Geräte und ein Screenreader fehlen. Worauf zu achten ist, steht im [Prüfbericht](TEST_REPORT_02.md). |
| Unfertige Arbeit | Keine angefangene. Die Durchsicht von K01–K12 auf die drei Vorgaben des Auftraggebers vom 2027-01-02 ist abgeschlossen, Stand und Grenzen stehen im letzten Abschnitt. Aus K08 fehlen noch die Speicheranlässe, die an späteren Paketen hängen. Nach T03 geht das Spiel bis K18 frei weiter, höchstens bis 20:00 Uhr des zweiten Tages. Außer der Maus der Lektion lebt bis K13 keine Beute in den Gebieten. |
| Prüfungen | Überblick mit Messwerten und Reviews im [Prüfbericht](TEST_REPORT_02.md). Einzelheiten zu jedem Paket stehen unten, die der Durchsicht vom 2027-01-02 im letzten Abschnitt. |
| Fehler und Blocker | Browserdownloads für Firefox und WebKit wurden früher von der Netzwerkregel mit HTTP 403 blockiert. Für K07 bis K12 liefen deshalb nur das installierte Chrome und seit dem 2026-12-31 das installierte Firefox 162. WebKit ist ungeprüft. Die Abnahme hält nur die Spielprobe durch eine Person auf, ein Fehler, der sie verhindert, ist nicht bekannt. Lokal läuft Node 24.13.1 statt der verlangten 24.22.1; die Abhängigkeiten wurden deshalb am 2026-12-30 mit `npm ci --engine-strict=false` installiert. Die CI nutzt `.nvmrc`. |
| Nächster Schritt | **Der Auftrag endet hier, an der Abnahmegrenze von K12.** Als Nächstes: Spielprobe und Hörprobe durch Personen, auch auf einem eigenen Handy mit `?bildrate`, ein Lauf der CI mit allen drei Browsern (er beginnt mit einem Pull Request), dann die Entscheidungen zu Schleichen und Vorrat. K13 „Freie Beute“ beginnt erst mit einem neuen Auftrag und braucht die Entscheidungen O1 und O3 bis O5 ([Planungsstand](STATUS.md)). Werkzeug dafür: `tests/fixtures/{day,den,hunt,lesson,loaded,play,walk}.ts` liefern laufende Spiele mit versorgtem Clan und an jedem Punkt der drei Lektionen, `saveOf` und `importSave` in `tests/e2e/helpers.ts` bringen einen vorbereiteten Stand in den Produktionsbuild, `tests/e2e/steering.ts` lässt die Katze laufen, findet Dinge auf dem Bildschirm und legt mehrere Finger auf, `tests/e2e/ear.ts` erkennt jeden Klang, der die Seite verlässt. |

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
- SAVE-03 als Teilmenge, seit K12 vollständig für den ersten Tag in `tests/integration/acceptance.test.ts`: Morgen gesichert, dann Weiterspielen mit 100 Steuerbefehlen und Wetterwechsel bis zum Tod. Der Platz bleibt genau der Morgen, und der neu geladene Lauf gleicht dem ersten in jedem Schritt. Dazu Schreibfehler mit Kontingentmeldung.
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

- Bis K11 endete die Ausbildung nach T01, und in einem neuen Spiel gab es keine Beute, die man einer Katze geben konnte. Beides ist mit K11 erledigt.
- Während eines Gesprächs rückt die Kamera weiter als drei Felder vom Spieler ab. Die Regel für unsichtbar entstehende Beute gilt dann nicht, das Spiel steht in dieser Zeit still.
- Reicht der Platz für die gewählte Textgröße nicht, lässt die Aufgabenanzeige zuerst ihren Titel und dann die hinteren Zeilen weg, beides steht im Aufgabenbuch.
- Nicht geprüft sind WebKit, die Browser der CI, echte Geräte und Screenreader.

## K11 Die erste Jagd und der erste ganze Tag (2027-01-01)

Beute

- In der Sandkuhle lebt jetzt die Maus der Lektion. Sie geht ihre Runde, sucht Futter, horcht auf, erschrickt und flieht in das nächste Versteck, das sie vor der Katze erreicht. Wie schnell sie misstrauisch wird, folgt allein aus GDD §6.2: Bewegung, Deckung, Wind, Abstand, Jagdfähigkeit, Schwierigkeit, Jagd-Hilfe und dem leichteren Faktor der Lektion. Zufall gibt es dabei nicht.
- Entkommt sie, kommt nach 1,5 Sekunden die nächste, mindestens fünf Felder entfernt, sofern am Anfang oder Ende ihrer Runde so viel Platz ist. Das geht so lange, wie die Lektion eine Maus braucht, auch bei angehaltener Uhr um 20:00. In T03 kommt keine weitere, solange ein eigener Fang im Beutel ist oder irgendwo liegt.
- Die Regeln gelten für alle acht Arten. In den Gebieten leben sie erst mit K13.

Jagd

- Ein Sprung kostet 10 Ausdauer: 120 ms ducken, 180 ms in der Luft, 300 ms landen. Er reicht 2,5 Felder weit, ohne Beute vor der Nase 1,5. Steht Beute im Kegel von 35°, dreht er sich um bis zu 15° zu ihr, mit Jagd-Hilfe um 25° und reicht ein Viertelfeld weiter. Die Zielhilfe lässt sich abschalten. Getroffen ist, was der Körper erreicht, bevor eine Wand kommt. Vögel, die schon abgehoben haben, sind nicht mehr zu fangen. Die 1,5 Felder für den freien Sprung nennt kein Planungsdokument, sie stehen in `src/game/balance/config.ts`.
- Die Maus verschwindet, das Beutestück entsteht und die Erfahrung kommt (5 für den Fang, 3 für eine neue Art), beim ersten Mal auch der Erfolg A01 „Die erste Spur“, alles im selben Schritt. Ist der Beutel voll, liegt der Fang dort, wo er gelungen ist. Auf fremdem Land wird nicht gejagt.
- Mit Q wittert die Katze bis zu 8 Sekunden lang, danach ruht die Nase 1,5 Sekunden. Sie zeigt die drei nächsten Quellen als Richtung, bis fünf Felder Entfernung auch ihren Platz, und die Spur der letzten zwölf Sekunden. Runde Punkte sind Beute, Blätter reife Kräuter.
- Zwei ruhige Sekunden am Wasser geben einmal in der Minute 10 Ausdauer, am Teich im Lager und am Bachübergang. Die Katze dreht sich dabei zum Wasser. Wer vorher weitergeht, hat nicht getrunken.

Lektionen

- T02 führt mit Birkenfeder in die Sandkuhle: wittern, zwei Sekunden schleichen, eine Maus fangen, berichten. Wittern zählt, sobald die Nase etwas findet. Der Pfeil der Aufgabe führt zur Maus, bis sie fünf Felder nah ist. Nach drei Fehlversuchen kommt Birkenfeder von selbst, zeigt Richtung und Entfernung und bietet die Jagd-Hilfe an, nach je drei weiteren wieder. Von da an führt der Pfeil bis zur Maus. Fangen muss die Katze selbst.
- T03 führt zurück ins Lager: Beute abgeben, einer Katze mit Vorrang vom Haufen anbieten, selbst fressen, davon erzählen, schlafen. Was davon schon früher geschehen ist, zählt. Hat die gefragte Katze schon gefressen, dankt sie, und der Haufen bleibt, wie er ist. Ist die Maus gefressen, verdorben oder weg, kommt eine neue, und der Pfeil führt dorthin oder zu dem Fang, der noch irgendwo liegt. Ist der Haufen leer und noch etwas im Beutel, führt er zuerst zum Haufen.
- Ist der Tag geschafft, bietet der Schülerbau „Bis zum Abend warten“ und ab 20:00 Uhr die Nacht. Tag 2 beginnt um 06:00 Uhr mit dem Bericht des ersten Tages. Er nennt auch die geschaffte und die nächste Lektion.
- Gespeichert wird beim ersten Fang, auch wenn er vor seinem Schritt gelingt, nach T02 und am Morgen.
- Eine Begleiterin wartet dort, wo die Katze sie zurücklässt. Aus einem Gebiet, das noch verschlossen ist, kommt sie ins Lager, sonst könnte niemand sie holen.
- T04 „Das Kriegergesetz“ steht vollständig in den Daten: Schritte, Nachweise, Gespräche, die Katze vom WindClan und die Begegnung mit ihren vier Antworten. Die Inhaltsprüfung verfolgt jede Referenz. Beginnen kann es erst mit den Regeln aus K14 und K18, das Aufgabenbuch nennt es unter „Als Nächstes“ und sagt das dazu.
- Stände aus K05 bis K10 öffnen sich weiter und bekommen T02, wenn T01 erledigt ist (`src/app/slots/hunt-defaults.ts`).

Bedienung

- Der helle Bogen und der Ring erscheinen nur, wenn ein Sprung jetzt etwas fangen würde. Der Hinweis nennt Taste und Preis, bei Berührung leuchtet die Pfote auf und zeigt den Preis. Geht es nicht, steht der Grund dabei.
- Leertaste springt nur, solange die Welt den Fokus hat. Nach einem Klick oder Tipp in der Anzeige gehört er wieder der Welt, nach Tab dem Knopf. Solange die Katze läuft, führt Tab nicht zu den Knöpfen, und jede Spieltaste außer Umschalt holt den Fokus zurück.
- Ein Klick oder Tipp auf ein Tier springt in seine Richtung. Ist es zu weit weg, sagt das Spiel es und niemand springt.
- Das Fenster der Mentorin kommt ungefragt. Es nimmt deshalb erst nach 1,2 Sekunden etwas an, sonst 0,4, und wer schleicht, schleicht danach weiter.
- Für Finger gibt es sechs Knöpfe: Nase, Sprint, Schleichen, Ziel wechseln, Pfote, Handeln. Wo der Platz nicht für drei nebeneinander reicht, stehen sie zu zweit.
- Ein Ausrufezeichen heißt, dass die Beute aufmerkt, zwei heißen, dass sie gleich flieht. Der Wind steht als Pfeil beim Wetter und zieht als Streifen durch die Luft, wo gejagt werden kann.
- Beim Fang stehen die Bilder 60 ms still, Blätter fliegen, und die Meldung nennt Fang und Portionen. Daneben staubt es kurz. Mit reduzierter Bewegung entfallen Stillstand und Flattern, alle Hinweise bleiben.
- In der Pause gibt es „Spielhilfen“ mit Jagd-Hilfe und Zielhilfe, sie gehören zum Spielstand. Alle Schalter im Spiel zeigen jetzt auch ausgeschaltet ihr leeres Kästchen. Wie dicht Duftspuren gezeichnet werden, steht in den Einstellungen des Geräts. Die Hilfe hat drei neue Themen: Wittern und Wind, Schleichen, Springen und Fangen.
- Mit dem neuen Tag verfallen Meldungen, die am Abend niemand mehr gelesen hat. Der Bericht sagt alles.
- Auf Bildschirmen, deren kürzere Seite höchstens 480 Pixel misst, läuft die Katze 40 Pixel unter der Mitte, damit die Aufgabe keine Beute verdeckt.

Entscheidungen

- Die Festlegungen zu T02 bis T04, Jagd, Nase und Bedienung stehen mit Begründung im [Entscheidungsregister](../DECISIONS.md).

Nachweise

- Am 2027-01-01 bestanden 1442 Unit- und Integrationstests, Typprüfung, Lint mit Abhängigkeitsregeln, Format, Inhaltsprüfung und beide Produktionsbuilds. `npm run sim` lief mit 16.000 Tagen ohne Buchungsfehler und mit denselben Zahlen wie in K09 und K10.
- In Chrome bestanden alle 203 Browserfälle auf dem Produktionsbuild und dem Entwicklungsserver. In Firefox 162 waren es 199 von 200 für den Produktionsbuild. Der letzte wartet auf den Klick nach einem langen Druck, den nur Chrome schickt. Mit reiner Software-Darstellung, wie sie in der CI zu erwarten ist, bestanden alle 200 bei voll ausgelastetem Rechner. In früheren Läufen waren dort vier Tests gescheitert, weil sie zu kurz warteten oder zu spät drückten. Sie warten jetzt auf das gezeichnete Bild, und jede Erwartung hat 15 statt 5 Sekunden Zeit (`playwright.config.ts`). Mit Verdana, so breit wie die üblichen Schriften auf Linux, bestanden alle 149 Fälle zu Lektion, Jagd, Versorgung, Ruhe, Fenstern und Katzeneditor. Dabei fielen vorher drei enge Stellen auf den kleinsten Bildschirmen mit 150 % Schrift auf, an denen die Aufgabe unter anderen Anzeigen lag. Sie sind behoben.
- Der ganze erste Tag wurde im Produktionsbuild in Chrome von der neuen Katze bis zum zweiten Morgen gespielt, mit zwei verschiedenen Katzen, einmal nur mit Tasten, einmal gemischt mit Fingern und reduzierter Bewegung: drei Gebiete, Bericht, Weg in die Sandkuhle, drei Fehlversuche, angebotene Hilfe, echter Fang. Beide Male gab er eine Portion und 8 Jagderfahrung. Der Haufen stand danach auf 21, wie im Kontrolllauf 20 + 17 + 1 − 16 − 1. Nach vollständigem Neuladen war der zweite Morgen derselbe. In Firefox lief der Tag nur in Abschnitten, über die Browsertests zu T01, T02 und T03.
- Zwei getrennte Review-Agenten prüften Regeln und Bedienung nur lesend. Der Regel-Review spielte 372 Zufallsläufe mit rund 8.900 Handlungen und 92 Läufe, die nur dem Pfeil folgen, alle bis zum Ende. Er speicherte und lud an 189 Stellen des Tages ohne abweichende Zukunft, rechnete rund 122.000 Warnwerte und 2.500 Sprünge mit eigenen Modellen nach und öffnete 41.504 veränderte Stände und 45 echte aus K07 bis K10. Gefunden und behoben sind: eine Mentorin, die in einem Stand aus K10 hinter einem verschlossenen Durchgang festsaß und die Lektion für immer aufhielt; Sprünge gegen Wände, von denen etwa jeder dritte um Haaresbreite an einer unerlaubten Stelle endete; ein Fang vor seinem Schritt, der keinen Speicherpunkt bekam; Wasser, das es nur am Teich gab.
- Der Bedien-Review spielte beide Lektionen nur mit Tasten bei 1280 × 720 und nur mit Fingern bei 640 × 360, ohne Absturz und ohne Fehler in der Konsole. Gefunden und behoben sind: ein Druck auf Tab, nach dem die Leertaste mitten in der Jagd die Karte öffnete; eine Jagd, in der nichts zeigte, wo die Maus ist, obwohl sie im Hochformat meist außerhalb des Bildes war; ein Rat in der Hilfe, der die Maus erst recht verscheuchte; das Fenster der Mentorin, das der nächste Sprungversuch ungelesen schloss und das kein zweites Mal kam; ein Häkchen, das nichts einschaltete; eine geduckte Katze, die nach dem Fenster aufrecht stand; Meldungen von gestern am zweiten Morgen; ein Ende von T03, das niemand erwähnte; eine Witterung, die ohne Geruch zählte; zwei gleiche Stufen der Spurendichte; Drücke auf die Maus ohne Antwort; lange Meldungen über der eigenen Katze; Staub, den man auf Sand nicht sah.
- Ein dritter Agent las nur die Korrekturen nach diesen beiden Reviews, rund 420 Zeilen, und fand vier Fehler und zwei falsche Sätze in den Unterlagen. Umschalt+Tab ging nicht mehr rückwärts durch die Knöpfe. War „Ziel wechseln“ auf eine andere Taste gelegt, führte Tab mitten im Lauf doch zu einem Knopf. Ein weiter Sprung, der eine Ecke nur streift, endete in 39 von 1,3 Millionen Fällen um Haaresbreite im Fels, von wo kein Sprung mehr wegführte. Und mit leerem Haufen und Beute im Beutel führte der Pfeil in T03 zu einer Katze, der man nichts anbieten konnte. Alle sind behoben und haben Tests, die den alten Stand bemerken. Danach endete von 11,2 Millionen Sprüngen keiner mehr im Fels. Bei den letzten Läufen kam noch eine Lücke dazu: Wer im selben Moment trank und loslief, bekam keine Meldung, dass es nicht geklappt hat. Auch sie ist geschlossen. Diese letzten Änderungen hat nur der erstellende Agent geprüft.
- In Regeln, Anzeige und Prüfungen wurden 373 Fehler eingebaut, einer nach dem anderen, und jedes Mal liefen die Unit- und Integrationstests. 368 fallen auf, zehn davon erst durch Tests, die danach entstanden. Die übrigen fünf ändern am Spiel nichts Merkliches, etwa die Reihenfolge zweier Schritte, die nichts voneinander lesen. Von 48 Fehlern in Fenstern, Tastatur und Bild bemerken die Browsertests 45 und ein Test der Kamera einen, zwei haben keine sichtbare Wirkung.
- Der Absturz „Frame is not in use“ steckte schon im Commit zu K10: Nach einem Gebietswechsel blieb das Bild stehen, wenn eine Katze dort nie in der Nähe gewesen war. Er fiel erst auf, als die Browsertests jeden Fehler der Seite als Fehlschlag werteten. Das tun sie jetzt alle.
- Mit Software-Darstellung bei 1280 × 720 zeichnet K11 so viele Bilder je Sekunde wie K10: 13 bis 14 im Lager, 17 in der Sandkuhle, mit Maus 16 bis 18, mit Geruchssinn 13 bis 15. Mit Grafikkarte kostet ein Bild im Lager 0,7 bis 0,9 ms Skriptzeit, in K10 waren es 0,7 bis 0,8, und in der Jagd mit Maus und Geruchssinn 0,9 bis 1,2 ms. Mit sechsfach gebremster CPU bei 640 × 360 sind es 5,6 bis 7,1 ms im Lager, in K10 5,6 bis 6,1, und 6,5 bis 8,0 ms in der Jagd, bei mindestens 98 Bildern je Sekunde. Nach 80 Wechseln zwischen Lager und Sandkuhle ist der Speicher von 10,7 auf 12,6 MB gewachsen, fast alles davon in den ersten zehn.
- **Befund zur Balance, nichts geändert:** Mit den Startwerten aus GDD §6.2 kommt die Katze auf freiem Sand auch im Gehen und im Sprint an jede der acht Arten bis auf Sprungweite heran, ohne sie zu erschrecken. Schleichen, Wind und Deckung helfen, nötig sind sie nie. Der Warnwert bei 2,5 Feldern Abstand, geradewegs auf ein ruhendes Tier zu, ohne den leichteren Faktor der Lektion (aufmerksam ab 40, Flucht ab 80):

  | Tier, Wind | Schleichen | Gehen | Sprint |
  |---|---|---|---|
  | Maus, Wind quer | 3 | 8 | 13 |
  | Maus, Wind zu ihr | 5 | 11 | 19 |
  | Kaninchen, Wind quer | 11 | 22 | 35 |
  | Kaninchen, Wind zu ihm | 16 | 33 | 53 |

  Der Warnwert wächst je Sekunde, und vom Rand der Wahrnehmung bis zur Sprungweite vergeht bei einer Maus keine halbe Sekunde. Mit etwa 180 statt 34 Punkten je Sekunde wäre eine Maus für Gehende gerade noch zu fangen, ein Kaninchen nur noch schleichend und gegen den Wind. Die Zahlen gehören dem Auftraggeber, die Entscheidung passt zur Spielprobe in K12 oder zur freien Beute in K13.
- Die gesamte Oberfläche haben nur der erstellende Agent und ein Review-Agent angesehen, keine Person. Ob neue Spieler die erste Maus in drei Versuchen und 30 Sekunden fangen (GDD §17), ist deshalb nur mit dem Skript gemessen, das den Hinweisen folgt: ein Sprung in 5 und 7 Sekunden, nachdem die Mentorin geholfen hat.

Bekannte Grenzen

- Nach T03 geht es bis K18 nicht weiter. Lager und Sandkuhle stehen offen, um 20:00 Uhr des zweiten Tages hält die Uhr, und das Aufgabenbuch sagt, dass die Lektion T04 noch fehlt.
- Außer der Maus der Lektion lebt noch keine Beute in den Gebieten (K13). Nach T03 gibt es deshalb nichts mehr zu jagen.
- Bei 800 × 600 und 150 % Schrift verdeckt die Wertetafel Beute im Westen, bis sie etwa sechs Felder nah ist. Der Pfeil der Aufgabe zeigt trotzdem hin.
- Bei 640 × 360 und bei 320 × 568 mit 150 % Schrift endet der Hinweis der Aufgabe manchmal nach zwei oder drei Zeilen, in 9 von 540 geprüften Fällen. Das Aufgabenbuch zeigt ihn ganz, und Screenreader lesen ihn ganz vor.
- Das kleinste vorgesehene Format ist 360 × 640. Auf 320 Pixel breiten Bildschirmen ragt die Anzeige bei 150 % Schrift rechts über den Rand.
- Steht die Katze mitten auf der Runde der Maus, sind beide Enden näher als fünf Felder. Dann erscheint sie in 3,0 bis 4,9 Feldern Entfernung.
- Nicht geprüft sind WebKit, die Browser der CI, echte Geräte und Screenreader.

## K12 Klang, Licht und Bewegung des ersten Tages (2027-01-02)

Klang

- Vier Musikstücke (Lager, Wald, Nacht, Ernennung), drei Umgebungen (Wind, Grillen, Wasser) und 72 kurze Geräusche entstehen aus Noten und Instrumenten, die im Programm stehen (`src/game/presentation/sound`). Ein Worker der Seite rechnet sie aus, sobald das Spiel sie braucht. Es gibt keine Klangdateien und keine fremden Vorlagen.
- Die App macht aus dem, was im Spiel geschieht, Töne (`src/app/sound-view.ts`), das Mischpult spielt sie nur. Ein geladener Stand wiederholt deshalb nichts. Höchstens 16 Geräusche klingen zugleich, zuerst weichen Rufe aus dem Wald, dann Schritte, zuletzt Warnungen. Musik wechselt in 1,5 Sekunden. Unter einem Fenster werden Musik und Umgebung leiser, außer in den Einstellungen und vor der Ernennung, beim Schleichen nur die Musik. Kleine Melodien warten aufeinander. Von einer Rast ist nur zu hören, was ihr Bericht sagt, und ein Erfolg klingt, wenn seine Meldung erscheint.
- Der Ton beginnt mit dem ersten Druck und hält an, solange das Fenster nicht den Fokus hat. Spielt der Browser keinen, sagen das die Pause ganz oben und die Einstellungen bei „Klang“, beide mit „Ton noch einmal starten“.
- In den Einstellungen stehen unter „Klang“ „Stumm“ und vier Regler: Gesamt, Musik, Geräusche, Umgebung. Sie wirken sofort und gehören zum Gerät. Zu jedem Ton gibt es etwas zu sehen.

Licht und Bewegung

- Von 18 bis 20 Uhr wird es golden, rot und blau, von 5 bis 7 Uhr wieder hell (GDD §3.3), im Winter abends anderthalb Stunden früher. Boden, Dinge und Katzen bekommen je eine eigene Farbe, Katzen bleiben am hellsten. Nachts zieht das Mondlicht eine feine helle Linie über Ohren, Rücken und Schwanz der eigenen Katze, sonst wäre schwarzes Fell kaum zu finden. In warmen Nächten leuchten Glühwürmchen. Bis zur Ernennung fallen Licht und Blätter auf den Hochstein.
- Wer schläft, sieht seine Katze liegen und die Nacht vorüberziehen. Erst danach lässt sich der Bericht lesen und schließen. Wer nur auf den Abend wartet, bleibt sitzen.
- Ein Fang staucht und streckt die Katze, die Beute liegt kurz vor ihren Pfoten, dann nimmt sie sie auf. Nach einem Fehlsprung rutscht sie ein wenig. Pfoten wirbeln Staub auf, biegen Gras und ziehen Ringe im Wasser. Neue Freunde grüßen sich mit erhobenem Schwanz und einem Zeichen. Nach acht Sekunden ohne Druck setzt sich die eigene Katze, putzt sich und dreht die Ohren. Eine tote Katze liegt.
- Mit reduzierter Bewegung bleiben alle Hinweise, alles Übrige steht still oder fällt weg.

Bedienung

- Auch der kürzeste Tastendruck bewegt die Katze um einen Schritt.
- Wohin der Pfeil der Aufgabe führt, das bietet der Knopf zuerst an, ob Ort, Katze oder Beute am Boden (GDD §5.3). Vorher bot er am Haufen oft ein Gespräch mit der Mentorin an, statt die Beute abzugeben. Eine Auswahl mit Tab gilt, bis das Ziel außer Reichweite ist oder die Aufgabe etwas Neues in Reichweite bringt. Bisher blieb sie für immer gemerkt.
- Ab 360 × 640 im Hochformat und ab 640 Pixeln Breite im Querformat verdeckt nichts, was auf dem Bildschirm stehen bleibt, mehr die eigene Katze: weder Werte, Aufgabe, Uhr und Ziel noch Steuerknüppel, Knöpfe und der Hinweis zum Querformat. Die Kamera weicht zur Seite, nach unten oder nach oben aus. Dafür gehen Boden und Wald rund um jedes Gebiet weiter, und offene Wege führen dort weiter. Hinter dem Menü bleibt die Welt stehen, auch auf dem Rückweg aus den Einstellungen.
- Die Aufgabe richtet sich nach der Größe des Bildschirms und nicht mehr nach den Knöpfen, die gerade darunter stehen. Was zu tun ist und wie weit es noch ist, steht auf jedem geprüften Bildschirm da. Auf kleinen nimmt „Deine Ausbildung wartet auf dich“ den Platz des Hinweises nur fünf Sekunden ein, danach zeigt ein Pausenzeichen an der Uhr, dass sie steht.
- Fenster, die unten weitergehen, laufen dort weich aus. Wer über einen Regler scrollt, verstellt ihn nicht, und ein Regler klingt erst, wenn er ruht und niemand ihn mehr hält. Beim Gestalten der Katze verschwindet nichts mehr hinter ihrem Bild, was den Fokus hat.
- Auf niedrigen Bildschirmen steht der neue Name neben dem Titel, damit beide Katzen zu sehen bleiben. Große Schrift verzichtet auf wenig hohen Bildschirmen auf das eigene Bild neben den Werten.
- Lehnt das Spiel einen Namen ab, steht der Grund direkt unter dem Feld und rückt ins Bild. Auf einem Handy blieb er vorher unter dem Rand.
- Tab läuft in jedem Fenster im Kreis, mit Umschalt rückwärts. Vorher führte er aus dem Fenster hinaus, und in Firefox ließ sich mit Tasten allein nicht fressen.
- Hinter den Seiten des Menüs wird nichts mehr gezeichnet. Ohne Grafikkarte stauten sich dort unsichtbare Bilder, und nach zehn Sekunden in den Einstellungen stand alles 45 Sekunden still, auch ein danach geladenes Spiel. Jetzt sind es 0,2 Sekunden.
- Solange das Bild lädt, steht „Der Wald wird geladen …“ da und das Spiel wartet. Bleibt es aus, sagt das Spiel auch das.
- Die Wege zwischen den Gebieten rechnet das Spiel beim Laden aus (`world.prepare`), und die Suche braucht nur noch halb so lang. Vorher stand das Bild einmal mitten im Spiel, sobald zum ersten Mal ein Weg in ein anderes Gebiet gefragt war: hier etwa 60 ms, auf einem sechsfach gebremsten Prozessor 448 ms. Das Laden dauert dafür hier 0,03 und dort 0,3 Sekunden länger. Jeder Weg ist derselbe wie vorher.

Entscheidungen

- Klang aus dem Programm, Licht ohne Filter und die kleineren Festlegungen stehen mit Begründung im [Entscheidungsregister](../DECISIONS.md).

Nachweise

- Am 1. und 2. Januar 2027 bestanden 1702 Unit- und Integrationstests, Typprüfung, Lint mit Abhängigkeitsregeln, Format, Inhaltsprüfung und beide Produktionsbuilds. `npm run sim` lief mit 16.000 Tagen ohne Buchungsfehler und mit denselben Zahlen wie in K09 bis K11.
- Die Browsertests bestanden in Chrome unter beiden Adressen (je 240 von 240), in Chrome ohne Grafikkarte (237 von 237) und mit breiter Schrift (165 von 165). Im installierten Firefox 162 waren es 235 von 237, die zwei übrigen gelten nur für Chromium.
- Der ganze erste Tag läuft jetzt als Browsertest (`tests/e2e/slice.spec.ts`), in Chrome und Firefox, vom leeren Platz bis zum erneut geladenen zweiten Morgen: nur mit Tasten, mit Tasten und Fingern bei 800 × 600, 150 % Schrift und reduzierter Bewegung, nur mit zwei Daumen bei 360 × 640. Ohne jeden Testeingriff lief der Tag außerdem in Chrome in 96 und in Firefox in 101 Sekunden, ohne Fehler in der Konsole und mit je einem Sprung bis zur ersten Maus.
- Vier getrennte Review-Agenten prüften Aufbau und Speichern, Regeln und Daten, Spielprobe und Gestaltung, Tests und Qualität, fünf weitere nacheinander die Korrekturen. Umfang und Befunde stehen im [Prüfbericht](TEST_REPORT_02.md). Die letzten beiden fanden keinen Fehler im Spiel mehr, nur Lücken in Tests und CI und ungenaue Kommentare. Der erstellende Agent hat sie behoben und selbst geprüft.
- Von 439 absichtlich eingebauten Fehlern bemerken die Tests 437. Einer schaltet nur eine zusätzliche Sicherung ab, einer spielt die Lagermusik etwas schneller.
- Ein voller Durchlauf in Chrome hatte zuvor 16 Fehlschläge. Keiner kam vom Spiel. Acht Tests vertrugen keinen voll ausgelasteten Rechner, fünf fanden einen Satz doppelt, weil er für Screenreader ein zweites Mal in der Seite steht, und drei suchten am Ende des Tages nach dem falschen Knopf. Alle sind berichtigt.
- Die Abschlussläufe fanden noch drei echte Fehler. Zwei stehen oben: der Knopf am Haufen und die unsichtbaren Bilder hinter dem Menü. Den zweiten zeigten nur die Läufe ohne Grafikkarte: Nach einem Besuch der Einstellungen standen dort Tests minutenlang still. Der dritte: Mit breiter Schrift lag der Hinweis zum Querformat bei 360 × 640 und 150 % über der Katze, auf noch kleineren Bildschirmen auch mit der üblichen. Jetzt treten Aufgabe und eigenes Ziel dort zurück, bis der Hinweis beantwortet ist. In 3.720 geprüften Anordnungen der Anzeige ist die Katze damit in keiner mehr verdeckt.
- Beim Ansehen der Bilder fielen zwei Kleinigkeiten auf, beide behoben und mit Test: Auf Handys sah der zuletzt angetippte Knopf weiter hervorgehoben aus. Und in Fenstern, die man mit den Pfeiltasten rollt, verschwand ein Teil des Fokusrahmens.
- Die CI zeichnet Browsertests nicht mehr auf. Sie darf die Aufzeichnungen nicht hochladen, und sie kosteten mehr Zeit als viele der Tests selbst. Lokal bleiben sie, außer bei `display.spec.ts` mit seinen Hunderten Bildschirmgrößen.
- Messwerte zu Bildrate, Rechenzeit, Speichern, Ladezeit und Speicherbedarf stehen im [Prüfbericht](TEST_REPORT_02.md).

Bekannte Grenzen

- **Die Klänge hat noch niemand gehört.** Der erstellende Agent und die Review-Agenten können nur messen: Lautstärke, Spitzen, Übergänge am Ende einer Schleife, Tonhöhen. Ob Musik und Geräusche gefallen, nerven oder zu laut sind, muss eine Person sagen. `node scripts/assets/sound-sheets.ts <Ordner>` schreibt jede Datei als WAV.
- Die gesamte Oberfläche haben nur Agenten angesehen. Ob neue Spieler ohne Hilfe bis zum zweiten Morgen kommen, ist offen.
- Nicht geprüft sind WebKit mit dem Spiel selbst, die festgelegten Browser der CI, der neue Ablauf der CI mit je zwei Aufträgen für jeden Browser, echte Telefone und Tablets sowie Screenreader. Rechner ohne Tonausgabe, wie es CI-Rechner sein können, könnten einen Teil von `tests/e2e/sound.spec.ts` scheitern lassen.
- WebKit lässt Knöpfe bei Tab aus, wenn das Betriebssystem so eingestellt ist. `creator.spec.ts` berücksichtigt das, der Tagestest nur mit Tasten und zwei Fälle in `hunt.spec.ts` noch nicht.
- Im Winter wird es ab 16:30 dunkel und ist ab 18:30 Nacht, Sonnensymbol, Vögel und Lagermusik bleiben aber bis 20:00 Uhr. Der erste Winter beginnt an Tag 31.
- Sehr kurze Tastendrücke: Vor dem ersten gezeichneten Bild wirkt einer erst einen Schritt später. Fällt er in ein automatisches Speichern, wirkt er danach. Direkt nach der Pause während eines Speicherns von Hand geht er verloren.
- Meldungen, die nach wenigen Sekunden verschwinden, dürfen die eigene Katze kurz verdecken. Die Kamera weicht nur dem aus, was stehen bleibt. Auf kleineren Bildschirmen als den geforderten bleibt ein Fall: Im Querformat unter 640 Pixeln Breite (568 × 320, 600 × 481) kann die Aufgabe bei 150 % Schrift über der Katze liegen.
- Mit eigenem Ziel gleitet das Bild in sehr niedrigen Fenstern (640 × 320 und 640 × 340, 150 % Schrift) einmal um bis zu 5,5 Felder zur Seite, wenn die Entfernung von zehn auf neun Felder fällt. Der Text braucht dann eine Zeile weniger. Das betrifft 3 von 7.776 geprüften Einstellungen.
- Bei 800 × 600 und 150 % Schrift verdecken die Werte Beute im Westen, bis sie etwa sechs Felder nah ist. Der Pfeil der Aufgabe zeigt trotzdem hin.
- Ein Gebietswechsel dauert auf einem sechsfach gebremsten Prozessor 0,6 bis 0,9 Sekunden. So lange steht das alte Bild, dann blendet das neue weich ein. Auf diesem Rechner sind es etwa 0,1 Sekunden.
- Vibration und Textgeschwindigkeit aus GDD §15.5 gibt es nicht. Texte erscheinen sofort ganz, und Vibration wäre freiwillig.
- Nach T03 endet die Geschichte bis K18. Außer der Maus der Lektion lebt bis K13 keine Beute in den Gebieten.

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
- In T02 und T03 zählt manches schon vor seinem Schritt: der Fang seit Beginn von T02, Abgabe, Angebot und eigene Mahlzeit seit Beginn von T03. Die Schritte selbst bleiben in der Reihenfolge des Inhaltsverzeichnisses.
- Das GDD nennt für den Sprung eine Breite von 0,7 Feldern, aber keine Größe für die Beute. Getroffen ist ein Tier, wenn seine Mitte in diesem Streifen liegt.
- Schwierigkeit, Jagd-Hilfe und der leichtere Faktor der Lektion werden miteinander multipliziert. Das GDD lässt den Faktor der Lektion offen.
- T04 liegt mit allen Verweisen in den Daten, ist aber mit `isAhead` gekennzeichnet und kann erst mit den Regeln aus K14 und K18 beginnen.
- Klänge entstehen im Programm statt aus Dateien, und das Licht färbt Boden, Dinge und Katzen einzeln statt mit einem Filter über dem Bild. Gründe stehen im [Entscheidungsregister](../DECISIONS.md).

## Offen aus K03

- Auslöser im Spiel: Rückkehr ins Lager (K07) sowie Schlaf und Tageswechsel (K08) sind angebunden; die Speicherpunkte der Lektionen T01 bis T03 folgten in K10 und K11, Story- und Szenen-Speicherpunkte fehlen noch. `Saver.flush` darf nur an einer sicheren Grenze laufen.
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
- Die Einstellungen enthielten anfangs nur Größe, Bewegung, Kontrast und Umriss. Steuerung kam mit K07, Klang mit K12.
- `.screen` deckt die Zeichenfläche und blendet sie per CSS aus. Der Spielbildschirm in K07 darf diese Klasse nicht verwenden.
- Der Waldhintergrund im Hauptmenü erreichte mit Softwaredarstellung nur etwa 18 Bilder pro Sekunde. Seit K05 wird die verdeckte Zeichenfläche ausgeblendet, damit sind es 61. Auf echter Hardware noch nicht gemessen. Gezeichnet wurde trotzdem weiter, und die Bilder stauten sich. Seit K12 ruht auch das Zeichnen.

## Hinweise aus K06

- Nach einer Kartenänderung meldet `npm run validate` die neue Prüfsumme `navHash`. Sie gehört in `src/game/content/zones.ts`.
- `node scripts/maps/review.ts` zeichnet alle Karten mit ihren Punkten nach `test-results/maps`.
- Lokale Speicherstände mit einer Katze in einer Wand werden auf den nächsten freien Punkt korrigiert. Importierte Dateien mit derselben Lage werden abgelehnt.
- `SlotRead.corrections` nennt die Korrekturen. Bisher zeigt oder protokolliert sie nichts, obwohl der Datenvertrag ein Protokoll verlangt.
- Nicht automatisch geprüft: Lesbarkeit der Wegweiser, wenn mehrere Ausgänge an derselben Seite liegen.

## Durchsicht von K01–K12 auf Kinder, Abstürze und 60 Bilder (ab 2027-01-02)

Auftrag vom 2027-01-02: Während der Auftraggeber O1 und O3 bis O5 entscheidet, wird das Bestehende geprüft. Drei Vorgaben gelten ab jetzt dauerhaft: Kinder lernen das Spiel in der ersten Minute, es stürzt nicht ab, und ein Mittelklasse-Android hält stabil 60 Bilder je Sekunde. K13 beginnt damit nicht.

Sicherheitsnetz (fertig)

- Ein Fehler in Regeln, Bild oder Ton lässt keine eingefrorene oder leere Seite mehr zurück. `App.tsx` fängt jeden Bildaufruf ab: Scheitern die Regeln, endet das Spiel mit der Seite „Hoppla, gestolpert!“, die den letzten Speicherpunkt lädt oder ins Menü führt. Scheitert das Bild 90-mal hintereinander, bietet die Seite das Neuladen an. Scheitert der Ton, läuft das Spiel stumm weiter. `Boundary` in `src/ui/start/Stumble.tsx` fängt Fehler der Oberfläche.
- `src/game/presentation/stage.ts` hält die Bildschleife auch nach einem Fehler am Leben. Vorher blieb sie beim ersten stehen.
- Speichern geht auch ohne `crypto.subtle` und `crypto.randomUUID`, also über eine unverschlüsselte Adresse im Heimnetz (`sha256.ts`, `randomId`). Ein unerwarteter Fehler beim Schreiben blockiert spätere Speicherpunkte nicht mehr (`saver.ts`).
- `tests/e2e/stumble.spec.ts` macht Regeln, Bild, Ton und Anzeige mitten im Spiel absichtlich kaputt und prüft jedes Mal den Weg zurück.

Tempo (fertig)

- Der Boden eines Gebiets entsteht in einem Worker (`ground.worker.ts`, `painter.ts`, `land.ts`), ohne Worker wie bisher auf der Seite. Seine Stücke gehen ohne Umweg über eine Zeichenfläche zur Grafikkarte (`upload.ts`).
- Pflanzen, Felsen und Zäune stehen in Reihen aus Blittern statt als einzelne Bilder (`scenery.ts`), alle kleinen Bilder in einem Atlas (`atlas.ts`).
- Katzen, Dinge und Karten werden schneller gemalt. Die Prüfsummen der Bilder sind gleich geblieben, es ist also kein Punkt anders.
- `ways-out.ts` nennt das Gebiet hinter dem nächsten Ausgang, und das Bild bereitet es vor. Nach einem Wechsel kommen Katzen und Pflanzen mit den ersten drei, noch dunklen Bildern.
- Die Anzeige folgt ein Bild nach dem Schritt, und jeder Teil zeichnet sich nur neu, wenn sich etwas für ihn ändert (`same.ts`).
- Die Wegsuche braucht einen Bruchteil der Zeit und findet in 1.440 Vergleichen dieselben Wege.
- Gemessen wird die reine Rechenzeit je Bild und daraus, wie viele Bilder auf einem zwei-, drei-, vier- und sechsmal langsameren Prozessor zu lange brauchten. Bei der Jagd waren das 2, 21, 50 und 163 von 1.616 Bildern, jetzt 0, 0, 5 und 56 von 1.565.

Prüfungen dieses Abschnitts: Lint mit Abhängigkeitsregeln, Format, Typen und Inhalte bestanden. Vitest bestand mit 87 Dateien und 1.727 Tests, Playwright mit installiertem Chrome in 246 von 246 Fällen gegen `/clan-katzen/` und den Entwicklungsserver, darunter die drei ganzen ersten Tage. Firefox, Softwaregrafik und die andere Basis folgen mit dem Schlusslauf.

Kurzer Start (fertig)

- Vom Titel ins erste Spiel genügen zwei Drücke: „Neues Spiel“ und „Los geht’s!“. Vorher waren es sechs Seiten mit rund 290 Wörtern.
- Die Seite „Deine Katze“ (`QuickStep.tsx`, Route `new/cat`) zeigt eine fertige Katze mit Namen. Fell, Muster und Augen werden mit Bildern gewählt, Name und Katze lassen sich würfeln. „Mehr einstellen“ führt in den bisherigen Editor mit Reitern, Schwierigkeit und Übersicht. Zurück behält die Katze.
- Der Vorschlag kommt aus `suggestedDraft`. GDD §4.1.2 schließt einen erzwungenen Zufallsnamen aus. Dieser lässt sich im selben Feld ersetzen. `isDraftChanged` vergleicht mit dem Vorschlag, damit ohne Änderung niemand beim Abbrechen gefragt wird.
- Ohne Spielstand steht „Neues Spiel“ groß und zuerst. Genommen wird der erste freie Platz. Gibt es keinen, fragt die Platzwahl wie bisher.
- Geprüft mit 23 Browserfällen des Editors, darunter vier neuen, mit Start, Fehlerseite und erster Lektion (zusammen 104) und dem ganzen ersten Tag mit der Tastatur.

Spielerische erste Minute (fertig)

- T01 beginnt mit einem Moosball: dreimal anstoßen, eine Sekunde anschleichen, zweimal anspringen, dann wie bisher Eschenstern, drei Orte, Birkenfeder. Regeln in `src/game/systems/ball.ts`, `hunt.ts` und `quests.ts`, Plätze in `content/maps/camp.ts`, Bild in `presentation/world/ball.ts`. Wer gleich zu Eschenstern läuft, überspringt das Spiel (`Step.endsWith`).
- Jeder Schritt nennt, was er lehrt (`Step.teaches`). `PlayView.known` sagt der Anzeige, was schon dran war, `wanted`, was gerade gefragt ist. `FirstLesson.tsx` zeigt Aufgabe und Tasten, `TouchControls.tsx` nur bekannte Knöpfe, mit Hand am Stick, Ring und Name.
- Alte Stände der ersten Lektion ergänzt `src/app/slots/play-defaults.ts`.
- Ein Kind, das hundert Wörter in der Minute liest, hat rund 25 Sekunden nach „Los geht’s!“ gelaufen, geschlichen und gesprungen, im Querformat, im Hochformat und mit Tasten. Das hat ein Skript gespielt, kein Kind.
- Geprüft mit 1.822 Unit- und Integrationstests und Chrome: Der Gesamtlauf mit 277 Fällen fand einen echten Mangel, das Schild „Springen“ über einem Nachbarknopf, und 23 Erwartungen an die alte Lektion. Nach der Korrektur bestanden diese 24 und ihre Nachbarn, zusammen 172 Fälle. Die drei ganzen ersten Tage bestanden im Gesamtlauf.

Neue Bühne (fertig, Befunde des Prüfers für Bild, Ton und WebGL)

- `src/game/presentation/stage.ts` setzt die Zeichenfläche selbst auf die Seite und gibt ihr ihre Größe (`room.ts`, `Phaser.Scale.NONE`, `parent: null`). Phaser merkte sich beim Drehen des Geräts in drei von vier Fällen die alte Größe und blieb ohne Platz ganz stehen.
- Ein Start hat drei Versuche: zweimal WebGL, dann Canvas, jeweils mit Zeitgrenze. Wird die Grafikkarte weggenommen, wartet das Spiel wie nach einem Fensterwechsel (`onLost`). Kommt sie zurück, geht es weiter, fehlt sie fünf Sekunden lang, wird nach Möglichkeit gespeichert und die Seite bietet das Neuladen an (`onGone`).
- Die Zeit der Bewegung kommt aus dem Bildaufruf des Browsers statt aus einer eigenen Uhr. `pace.ts` zeichnet auf Bildschirmen ab etwa 110 Hz jedes zweite Bild, auf 60, 75, 90 und 100 Hz jedes.
- `disablePreFX` und `disablePostFX`: 7 statt 110 Puffer und rund ein Viertel des Grafikspeichers, derselbe Anblick. `image-rendering: pixelated` hält die Punkte auf dichten Bildschirmen scharf (ART_DIRECTION).
- Porträts und Karten liegen im Arbeitsspeicher (`willReadFrequently`), weil sie nach einem Absturz der Grafik sonst leer blieben. Ein vom Browser geschlossenes Tongerät wird ersetzt.
- Hinter dem Titel entstehen der Atlas, der Boden des Startgebiets (im Worker), die Wege zwischen den Gebieten und die Kartenbilder. Nach „Los geht’s!“ hielt ein vierfach gebremster Prozessor bis zu 743 ms am Stück an, zusammen rund 1.300 ms, jetzt höchstens 123 ms, zusammen rund 200 ms.
- `tests/e2e/graphics.spec.ts` prüft Drehen, kein Platz vor und nach dem Start, verlorene Grafikkarte mit und ohne Rückkehr, einen misslungenen Start und den Ersatz durch Canvas.

Befunde des Prüfers für Regeln und Spielstände (fertig)

- Kein Absturz und kein verlorener Spielstand in 1.347 zufällig gespielten ersten Tagen, 641 weiteren Spieltagen, 484 alten und 6.533 beschädigten Spielständen. Behoben sind: Ein Durchgang reicht jetzt über die ganze begehbare Öffnung, und wer darin nach außen drückt, kommt hindurch. Vorher war in 24 von 28 Durchgängen ein Streifen am Rand tot, und die Anzeige nannte das offene Gebiet gesperrt. „Gesperrt“ erscheint nur noch bei gesperrten Gebieten (`closedZone`).
- Der Pfeil führt am ersten Tag nicht mehr durch gesperrte Gebiete (`world.route` mit `isOpen`).
- „Fortsetzen“ und „Laden“ lesen den Platz im Moment des Drucks neu. Ein zweiter Tab konnte weitergespielt haben, und dann ließ sich nichts mehr speichern.
- Eine stumm gekappte Verbindung zu IndexedDB wird einmal erneuert, bevor ein Speichern scheitert.
- Die Kosten zu allen Ausgängen sind vorab bekannt (`costsTo`). Der einzige regelmäßig langsame Schritt, morgens um 8:48 Uhr mit 2 bis 7 ms, entfällt.
- Eine Datei mit Hunderttausenden unbekannter Felder heißt jetzt „beschädigt“ statt „Speicher nicht erreichbar“.

Befunde des Prüfers für Oberfläche und Eingabe (fertig)

- Der einzige Absturz: Übersetzte Chrome die Seite, scheiterte React beim nächsten Verschwinden eines Textes. `index.html` lehnt das Übersetzen ab, und jeder Text, neben dem etwas kommt und geht, hat ein eigenes Element. `tests/e2e/outside.spec.ts` lässt einen Übersetzer trotzdem arbeiten und spielt weiter.
- Zurück-Taste und Wischgeste tun dasselbe wie Escape (`src/app/visits.ts`, `input/step-back.ts`). Vorher verließ das dritte Zurück das Spiel ohne Frage. Beim Schließen oder Neuladen mit ungespeichertem Fortschritt fragt der Browser nach. Der Stick hält 24 px Abstand vom Rand, weil dort auf Android die Geste beginnt.
- Zwei Finger vergrößern das Menü, aber nicht mehr das laufende Spiel (`input/zoom.ts`). Herunterziehen lädt die Seite nicht mehr neu.
- Chrome lässt einem Handy im Querformat nur etwa 280 px Höhe. Dort stehen die Werte jetzt ohne Kurzwort und die Schrift wächst nur so weit, wie Platz ist. In noch kleineren Fenstern (geteilter Bildschirm, vergrößerte Systemschrift) schrumpft die ganze Anzeige, bis alle Knöpfe zu sehen sind. Die Größen aus GDD §15.5 sind unverändert. 640 × 276 gehört jetzt zu den Größen aller Layoutprüfungen, `display.spec.ts` prüft dazu acht kleinste Fenster.
- Alle Fenster und Fußzeilen lassen Kameraaussparung und Gestenleiste frei.
- Antwortet der Speicher länger als eine Sekunde nicht, steht das da (`use-lasting.ts`). Kommt das Bild nicht, gibt es einen Knopf zum Neuladen, der zuerst ins Menü führt.
- Kleinere Mängel: Ein voller Speicher wird nur einmal gemeldet, lange Namen passen in die Liste der Spielstände, die Bestätigen-Taste der Handytastatur schließt sie.
- Der Entwurf einer neuen Katze geht beim Neuladen weiterhin verloren. Das ist seit K05 so gewollt.
- Neu für die Prüfung am eigenen Handy: `?bildrate` am Ende der Adresse zeigt Bilder je Sekunde, verspätete Bilder und die längste Pause der letzten Minute (`ui/rate.ts`). Nichts davon wird gespeichert oder gesendet.
- Geprüft mit 1.838 Unit- und Integrationstests und allen 324 Browserfällen in Chrome unter `/clan-katzen/`, darunter die drei ganzen ersten Tage.

Befunde der zweiten Gegenlese (fertig)

Drei getrennte Prüfer spielten und lasen alle Änderungen von `20b3773` bis `3c483a4`. Kein Absturz, kein Speicherleck, kein verlorener Spielstand. Behoben sind:

- **Pfeil.** `courseTo` in `src/app/guide.ts` führt um Felsen, Bäume, Dornen und fremdes Land herum, um Wasser dort, wo das schneller ist. Beide Pfeile und die Entfernung kommen von dort. Skripte, die wie umherirrende Kinder spielen und nur dem Pfeil folgen, standen vorher in 25 von 181 ersten Lektionen mindestens fünf Sekunden an einem Hindernis, einmal über vier Minuten. Jetzt in keiner von 519.
- **Erste Minute.** Bis die Lektion die Karte zeigt, setzt kein Tipp ein eigenes Ziel (`canMark` in `play.ts`). Ein Tipp auf den Haufen hatte den Pfeil dorthin umgelenkt. Bis sie die Werte zeigt, kostet im Lager kein Sprung Ausdauer (`Ball.isFree`), vorher kam „Du brauchst 10 Ausdauer.“ Wer zum Schleichen halten muss, liest „Halte … gedrückt“ (`holdHintKey`, `touchHoldHintKey`). Der Hinweis zu den Browserdaten beginnt mit „Für Eltern:“. Bis zum letzten Sprung sind 56 bis 60 Wörter zu lesen, `first-minute.spec.ts` erlaubt 63.
- **Grafikkarte.** Ohne Bild steht das Spiel und lässt sich nicht blind fortsetzen (`onLost` kommt statt jedes Bildes). Nach fünf Sekunden wird gespeichert, wo die Regeln es erlauben, höchstens zwei Sekunden lang, dann bietet die Seite das Neuladen an. Das Spiel bleibt dahinter stehen und ist wieder da, sobald die Grafikkarte zurückkommt. Menü und Editor gehen ohne Bild weiter.
- **Speicher.** Eine Verbindung zu IndexedDB, die stumm gestorben ist, wird nach zehn Sekunden aufgegeben, der nächste Versuch öffnet eine neue. Kein Speichern wartet mehr für immer (`indexed-db.ts`). Hat ein anderer Tab dasselbe Spiel gespeichert, gibt es nur noch „Notexport“ und „Hauptmenü“ (`canRetry` in `saving.tsx`).
- **Fehlerseite und Zurück-Taste.** Zurück führt von „Hoppla, gestolpert!“ ins Menü. Zwei schnelle Drücke starten ein Spiel statt zwei. Wer zurückgeht, während ein neues Spiel gespeichert wird, bleibt im Menü.
- **Bild.** Büsche und Farne stehen genau auf der Linie ihrer Reihe, nach der sie mit den Katzen sortiert werden. Die Vorarbeit hinter dem Titel teilt sich höchstens 4 ms je Bild (`draw(frame, spareMs)`).
- **Kleineres.** Die Seite „Deine Katze“ sagt, wenn sie einen Spielstand ersetzt. Das Licht der Ernennung scheint nur im Lager.

Gegenlese dieser Korrekturen (fertig)

Ein vierter Prüfer las und spielte alles, was danach kam. 14.302 simulierte Wege hinter dem Pfeil her kamen alle an. Zwei Befunde, beide nur bei gestörtem Speicher, sind behoben:

- Bestätigt IndexedDB ein Speichern nie, das sich nicht mehr abbrechen lässt, sieht nach weiteren zehn Sekunden eine neue Verbindung nach, ob es angekommen ist (`holds` in `indexed-db.ts`). Vorher half nur Neuladen.
- Von mehreren Drücken auf „Laden“ und „Fortsetzen“ zählt der letzte (`askToLoad` in `App.tsx`). Vorher blockierte der erste alle weiteren, solange er hing.

Der Lauf mit breiter Schrift fand noch eins: Bei 640 × 276 berührte der Aufgabenkasten den Laufkreis. Drei Zeilen stehen dort jetzt enger.

Geprüft: 1.865 Unit- und Integrationstests, alle 329 Browsertests in Chrome unter `/`, 328 davon auch im Gesamtlauf unter `/clan-katzen/` (der letzte las die Uhr zu früh ab und besteht berichtigt), 327 von 329 in Firefox (die zwei übrigen prüfen Chromium), dazu ohne Grafikkarte und mit breiter Schrift. Absichtlich eingebaute Fehler: 92, 77 davon bemerken die Tests. Die übrigen 15 ändern heute nichts, was im Spiel zu merken wäre, zum Beispiel einen zweiten Versuch, der genauso scheitert. Messwerte und der Weg, am eigenen Handy nachzumessen, stehen im [Prüfbericht](TEST_REPORT_02.md).

Was hier niemand prüfen kann: echte Kinder, ein echtes Handy der Mittelklasse mit seiner Wärme und seinem Energiesparen, Safari, die Zurück-Geste von Android und ob die Bildschirmtastatur im Querformat das Namensfeld verdeckt.

Als Nächstes: Der Auftraggeber spielt zum ersten Mal selbst. Danach folgen die Befunde daraus, seine Entscheidungen zu O1 und O3 bis O5 und ein neuer Auftrag für K13.

# Prüfbericht zu Masterprompt 02

**Ergebnis.** Der erste Tag ist spielbar, von der neuen Katze bis zum erneut geladenen zweiten Morgen, mit eigener Grafik, Musik und eigenen Geräuschen. K01 bis K12 sind umgesetzt und seit dem 2. Januar 2027 auf drei Vorgaben hin überarbeitet: in der ersten Minute erlernbar, keine Abstürze, stabile 60 Bilder auf einem Android der Mittelklasse. Was dafür belegt ist, steht in der [Durchsicht](#durchsicht-auf-die-drei-vorgaben-2-januar-2027). **Abgenommen ist K12 noch nicht:** Dafür muss eine Person, die die Bedienung nicht kennt, den Tag allein schaffen. Außerdem fehlen WebKit, die Browser der CI, echte Geräte, ein Screenreader und jemand, der sich die Klänge anhört.

[Auftrag](MASTERPROMPT_02.md) · [Abnahmekriterien](VERTICAL_SLICE.md) · [Übergabe mit allen Einzelheiten](COPILOT_HANDOFF.md) · [Fortschritt](../IMPLEMENTATION_STATUS.md) · [Entscheidungen](../DECISIONS.md) · [Bericht zu Masterprompt 01](REVIEW_REPORT.md)

## Starten und spielen

Benötigt Node 24.22.1 oder neuer aus der 24er-Reihe.

```sh
npm ci
npm run build
npm run preview        # http://localhost:4173/
```

Diese Wege funktionieren:

- Mit „Neues Spiel“ und „Los geht’s!“ sofort losspielen. Die Katze hat schon ein Aussehen und einen Namen. Beides lässt sich vorher ändern, hinter „Mehr einstellen“ auch alles andere.
- Stände auf drei Plätzen anlegen, exportieren und importieren.
- **Lektion 1:** mit einem Moosball laufen, schleichen und springen lernen, von Eschenstern den Namen bekommen, drei Orte ansehen, Birkenfeder berichten.
- **Lektion 2:** Birkenfeder in die Sandkuhle folgen, wittern, schleichen, springen, die erste Maus fangen. Nach drei Fehlversuchen hilft sie.
- **Lektion 3:** Beute auf den Haufen legen, einer Katze Futter anbieten, selbst fressen, erzählen, bis zum Abend warten und bis zum Morgen schlafen.
- Am zweiten Morgen den Tagesbericht lesen, zum Titel gehen, neu laden und genau dort weitermachen.

Gespielt wird mit Tastatur, mit Tastatur und Fingern oder nur mit Fingern. Mit Tasten genügen W, A, S, D oder die Pfeiltasten zum Laufen, E zum Handeln, Q zum Wittern, C zum Schleichen und die Leertaste zum Springen. Alles andere erklärt das Spiel selbst.

## Spielprobe

Diese Prüfung kann kein Programm ersetzen. Eine Person, die das Spiel nicht kennt, bekommt nur die Adresse und den Satz „Spiel bis zum nächsten Morgen“. Niemand hilft ihr.

Zu notieren sind:

| Was | Ziel |
|---|---|
| Läuft, schleicht und springt sie in der ersten Minute, ohne zu fragen? | ja |
| Kommt sie ohne Hilfe bis zum zweiten Morgen? | ja |
| Sprünge bis zur ersten Maus | höchstens drei (GDD §17.3) |
| Wo bleibt sie stehen oder sucht? | – |
| Überliest sie Hinweise, und welche? | – |
| Klingen Musik und Geräusche angenehm, ist etwas zu laut? | – |
| Hat sie geschlichen, und hat es sich gelohnt? | siehe Entscheidungen |

## Durchsicht auf die drei Vorgaben (2. Januar 2027)

Seit dem 2. Januar 2027 gelten drei Vorgaben dauerhaft ([GDD](../design/GDD.md), am Ende): Kinder lernen das Spiel in der ersten Minute, es stürzt nicht ab, und ein Android-Handy der Mittelklasse hält stabil 60 Bilder je Sekunde. Dafür wurde alles aus K01 bis K12 noch einmal geprüft und überarbeitet, in den Commits nach `20b3773`. Die Kapitel nach diesem beschreiben den Stand davor, wo nichts anderes steht.

| Vorgabe | Vorher | Jetzt | Was hier niemand prüfen kann |
|---|---|---|---|
| In der ersten Minute erlernbar | Sechs Seiten mit rund 290 Wörtern, bevor die Katze lief | Zwei Drücke, dann ein Spiel mit einem Moosball. Bis zum letzten Sprung sind 56 bis 60 Wörter zu lesen. Ein Skript, das so langsam liest wie ein Kind mit acht Jahren (hundert Wörter je Minute), ist nach 44 bis 48 Sekunden gelaufen, geschlichen und gesprungen, gezählt ab dem fertigen Titelbild. | Echte Kinder |
| Keine Abstürze | Ein Übersetzer im Browser oder eine gekappte Grafikkarte genügten für eine leere oder stehende Seite | In den Prüfungen unten ist keiner mehr bekannt. Tritt doch einer auf, führt eine Seite zum letzten Speicherpunkt oder ins Menü. | Echte Geräte, Safari, die Zurück-Geste von Android |
| Stabile 60 Bilder | Bei der Jagd hätten auf einem halb so schnellen Prozessor 2 von 1.616 Bildern zu lange gebraucht, auf einem dreimal langsameren 21 | Auf einem halb so schnellen keines, auf einem dreimal langsameren höchstens 2 von 1.604 | Ein echtes Handy der Mittelklasse, auch wie warm es wird |

### Wie das Tempo gemessen ist

Gezählt wird die reine Rechenzeit, die jedes einzelne Bild auf der Seite braucht. Daraus folgt, wie viele Bilder auf einem langsameren Prozessor länger als 16,7 ms dauern würden. Je Szene zwölf Sekunden bei 800 × 360 mit dreifacher Punktdichte, mit zwei Daumen gesteuert, 2. Januar 2027.

| Szene | Bilder | typisch | längstes | zu lang bei halber Geschwindigkeit | bei einem Drittel | bei einem Viertel | bei einem Sechstel |
|---|---|---|---|---|---|---|---|
| Lager am Tag mit allen Katzen | 1.549 | 0,7 ms | 3,0 ms | 0 | 0 | 0 | 2 |
| Lager bei Nacht | 1.542 | 0,7 ms | 3,2 ms | 0 | 0 | 0 | 3 |
| Jagd mit Wittern und Springen | 1.604 | 0,7 ms | 6,5 ms | 0 | 2 | 4 | 17 |
| Dauernder Gebietswechsel | 1.605 | 0,7 ms | 5,0 ms | 0 | 0 | 2 | 3 |

Zum Vergleich: Der Prozessor dieses Rechners (i7-9750HF) erreicht im Geekbench 6 mit einem Kern etwa 1.350 Punkte, ein Galaxy A55 rund 1.100. Beide Zahlen stammen aus Suchergebnissen, für das Handy aus einer einzelnen Messung, und die Seiten selbst ließen sich nicht abrufen. Demnach läge ein halb so schneller Prozessor schon unter der Mittelklasse. Das bleibt eine Schätzung und ersetzt keine Messung am Gerät: Grafikchip, Wärme und Energiesparen kennt sie nicht.

### Am eigenen Handy nachmessen

```sh
npm run build
npm run preview -- --host   # nennt unter „Network“ die Adresse für das Heimnetz
```

1. Handy ins selbe WLAN, Energiesparmodus aus, die Adresse in Chrome öffnen und `?bildrate` anhängen, zum Beispiel `http://192.168.0.10:4173/?bildrate`. Windows fragt beim ersten Mal, ob Node im privaten Netz erreichbar sein darf.
2. Spielen. Am Rand stehen die Bilder der letzten Sekunde und darunter, wie viele in der letzten Minute zu spät kamen.
3. Erwartet sind 60 Bilder (auf Bildschirmen mit 90 Hz auch 90) und höchstens einzelne späte, meist beim Wechsel in ein anderes Gebiet, wenn das Bild ohnehin dunkel ist.

### Was geprüft wurde

| Prüfung | Ergebnis |
|---|---|
| `npm run lint`, `format:check`, `typecheck`, `validate` | bestanden, keine Warnungen |
| `npm test` | 1.865 von 1.865 |
| Browsertests in Chrome unter `/clan-katzen/`, mit dem Entwicklungsserver | 328 von 329, dazu die 3 mit dem Entwicklungsserver. Der eine Fall lag am Test: Er las die Uhr einen Augenblick vor dem Bildausfall ab. Er liest sie jetzt danach und bestand unter Last dreimal hintereinander. |
| Dieselben unter `/` | 329 von 329 |
| Browsertests in Firefox 162 | 327 von 329. Die zwei übrigen prüfen Eigenheiten von Chromium, in der CI lässt Firefox sie aus. Nach den letzten Korrekturen an Speicher und kleinen Fenstern liefen die betroffenen Dateien noch einmal: 64 von 64. |
| Chrome ohne Grafikkarte | 327 von 328. Der eine Fall lag am Test: Auf dem voll ausgelasteten Rechner war ein Tastendruck kürzer als ein Bild. Er hält die Taste jetzt länger und besteht. |
| Chrome mit breiter Schrift (Verdana), alles mit viel Text | 204 von 207. Im Fenster von 320 × 480 berührt der Name eines Knopfs den Laufkreis, und mit großer Schrift ragen die Knöpfe bis zu 8 Punkte über den rechten Rand. Sie bleiben bedienbar. In allen geprüften Fenstern ab 340 Punkten Breite passt alles. |
| Absichtlich eingebaute Fehler an den Stellen, die sich geändert haben | 92, 77 davon bemerken die Tests. Die übrigen 15 ändern heute nichts, was im Spiel zu merken wäre, zum Beispiel einen zweiten Versuch, der genauso scheitert. |
| `npm run test:e2e` mit den festgelegten Browsern, CI, WebKit | nicht gelaufen, wie im Kapitel [Prüfungen](#prüfungen) beschrieben |

### Reviews

Drei getrennte Review-Agenten prüften zweimal nacheinander den jeweiligen Stand, jeder mit eigenem Auftrag, ein weiterer am Ende die letzten Korrekturen. Keiner fand einen verlorenen Spielstand. Eine Person hat nicht geprüft.

| Review | Was geprüft wurde | Wichtigste Befunde, alle behoben |
|---|---|---|
| Regeln und Spielstände | 1.624 zufällig gespielte erste Tage, 131 Läufe nur in der ersten Lektion, 641 weitere Spieltage, rund 500 alte Spielstände, rund 12.000 beschädigte Dateien, 2.891 Wege | Am Rand eines Durchgangs blieb man hängen und las, das offene Gebiet sei gesperrt. Der Pfeil führte in gesperrte Gebiete und gegen Felsen. Ein Tipp auf den Haufen stellte in der ersten Minute ein falsches Ziel. |
| Bild und Ton | Drehen, geteilter Bildschirm, verlorene Grafikkarte, misslungener Start, 120-Hz-Bildschirme, Speicher der Grafikkarte, jedes lange Bild mit Ursache | Nach dem Drehen blieb das Bild in drei von vier Fällen falsch groß. Ohne Platz blieb es für immer stehen. Nach dem Verlust der Grafikkarte ließ sich blind weiterspielen. |
| Oberfläche, Eingabe, erste Minute | 80 Zufallsläufe mit 15.423 Aktionen, 585 Ansichten, 519 erste Lektionen mit umherirrenden Kindern, Übersetzer, Zurück-Taste, zwei Tabs, stummer Speicher | Ein Übersetzer ließ die Seite abstürzen. Das dritte Zurück verließ das Spiel ohne Frage. Im Querformat lagen Knöpfe unter dem Rand. 14 % der umherirrenden Kinder blieben mindestens fünf Sekunden an einem Hindernis hängen. |
| Letzte Korrekturen | Alle Änderungen seit der zweiten Gegenlese: 14.302 Wege hinter dem Pfeil her durch alle neun Gebiete, sechs Abläufe mit verlorener Grafikkarte, zwei Tabs, die Zurück-Taste, gestörter Speicher | Zwei, beide nur bei gestörtem Speicher: Blieb die Bestätigung eines Speicherns aus, half nur noch Neuladen. Und „Fortsetzen“ tat nichts, solange ein früheres Laden hing. |

## Stand

| Punkt | Wert |
|---|---|
| Zweig | `codex/k07-fortsetzung`, auf Basis von `main` bei `0ac6dba`. Nichts wurde zusammengeführt oder veröffentlicht, `PUBLISH_PAGES` ist unberührt. |
| Zeitraum | 29.12.2026 bis 02.01.2027 |
| Rechner | Windows 11, 12 Kerne, 16 GB, Bildschirm mit 144 Hz, Node 24.13.1. Verlangt sind 24.22.1, die CI nimmt `.nvmrc`. |
| Browser | Installiertes Chrome 160 und installiertes Firefox 162. WebKit lief zuletzt am 29.12.2026 mit Menü und Katzen (K01 bis K05), das Spiel selbst hat es noch nie gezeigt. |
| Ende | Abnahmegrenze von K12. T04 ist verfügbar, aber nicht begonnen. K13 ist nicht begonnen. |
| Was die Abnahme aufhält | Die Spielprobe durch eine Person. Ein Fehler, der sie verhindert, ist nicht bekannt. |
| Nächstes Paket | K13 „Freie Beute“, erst mit einem neuen Auftrag und den Entscheidungen O1 und O3 bis O5 ([Planungsstand](STATUS.md)). |

## Pakete

| Paket | Commits | Belegt | Fehlt |
|---|---|---|---|
| K01 Werkzeuge und Grundgerüst | `4e9804c` | Schichtgrenzen, Format, Typen, Build unter `/` und `/clan-katzen/`, eine Zeichenfläche auch im Strict Mode | Lauf der CI auf GitHub |
| K02 Simulation und Verträge | `ead6ae2` | SIM-01, CONTENT-01: gleiche Eingaben geben gleiche Zustände, kaputte Inhalte werden abgelehnt | – |
| K03 Spielstände | `129c257` | SAVE-01, SAVE-02, SAVE-04: Schäden, Umwandlung, zwei Tabs, abgebrochenes Schreiben | Abgebrochenes Schreiben außerhalb von Chromium |
| K04 Katzen | `8707b27` | CC-01 und ART-01 für die Katzen: alle Aussehen, Posen und Richtungen, Herkunft | Blick einer Person auf die Zeichnungen |
| K05 Menü und Katze erstellen | `368b38d` | CC-02, CC-03 in fünf Größen und vier Schriftgrößen | Echte Geräte, Screenreader |
| K06 Karten | `6a0b573` | MAP-02: neun Karten, 28 Durchgänge, Wege und Zeiten | – |
| K07 Bewegung und Eingabe | `0a49e15`, `4588c2a`, `46821ff`, `8231909`, `916467a`, `d4aabfc`, `a197be8` | MAP-01, SIM-04, UI-01, UI-02 | WebKit, echte Geräte, Screenreader |
| K08 Uhr, Bedürfnisse, Schlaf, Tod | `80fbbea`, `21bd5f4`, `caa876e`, `f7994ef`, `761e268`, `15c37a0`, `d6a465d`, `d77e50a`, `44471e1`, `698735a` | SIM-02, SIM-03, Schlaf, Tod und Rückkehr | Speicheranlässe späterer Pakete |
| K09 Beute, Haufen, Kräuter | `e697ee3`, `12897a8`, `c7a9282`, `2d61578` | FOOD-01 bis FOOD-04, BAL-01 für Futter über 20 Läufe mit je 80 Tagen | Entscheidung zum Vorrat am Abend |
| K10 Erste Lektion und Lager | `0e0e3e3` | QUEST-01, QUEST-02 für T01, 16 Katzen mit Tageslauf | – |
| K11 Jagd und erster Tag | `8752656` | HUNT-01, HUNT-02, QUEST-02 für T02 und T03, vollständige Daten für T04 | Entscheidung, ob Schleichen nötig sein soll |
| K12 Klang, Licht, Abnahme | `ef603f6`, `20b3773` | SLICE-01, ART-01, CC-05, SAVE-03 | Spielprobe durch eine Person, Hören der Klänge |
| Durchsicht von K01 bis K12 | `72e7168`, `1880f1c`, `826ddd6`, `51bb1ed`, `3c483a4` und der Commit mit dieser Fassung des Berichts | Die drei Vorgaben, soweit sie sich hier prüfen lassen | Kinder, ein Handy der Mittelklasse, Safari |

## Abnahmefälle

Der ganze Tag läuft als Browsertest vom leeren Platz an, mit echten Eingaben und ohne Eingriff in Ziele oder Spielstand. Nur der Zufallsstartwert 41 wird vor Spielbeginn gesetzt. Stände und Bilder jedes Laufs hängen am Ergebnis, ein Video gibt es nicht.

| Fall | Ergebnis | Beleg |
|---|---|---|
| 1 Seed 41, normal, ohne Hilfen, „ Mond pfote “ wird „Mondpfote“, drei Orte, drei Fehlversuche, angebotene Hilfe, echter Fang mit einer Portion und 8 Jagderfahrung | bestanden | `tests/e2e/slice.spec.ts`, nur mit Tasten |
| 1 Speicherpunkt des Fangs in einem eigenen Lauf, keine doppelte Belohnung | bestanden | derselbe Test in einem zweiten Browserprofil, dazu `tests/integration/first-day.test.ts` |
| 2 Ablegen von einer Maus auf null, Haufen plus eins, am Morgen `20 + 17 + 1 − 16 − 1 = 21` | bestanden | Tagesbericht und Spielstand in `slice.spec.ts` |
| 2 Bereits versorgte Katzen, volle Tasche, voller Haufen, verlorene Maus, frühe und späte Rückkehr | bestanden | `tests/integration/first-day.test.ts`, jeder Fall für sich |
| 3 Titel, Seite neu laden, Tag 2 um 06:00 mit demselben Zustand bis hin zum Zufall, T04 verfügbar | bestanden | `slice.spec.ts` vergleicht den Platz Zeichen für Zeichen und danach jeden Schritt mit einem Lauf ohne Oberfläche |
| 4 Andere Optik, gleiche Ergebnisse (CC-05) | bestanden | `tests/integration/acceptance.test.ts`: ganzer Tag Schritt für Schritt, dazu Bäume und Wände mit jedem Aussehen und jeder Namenslänge |
| 4 Tasten mit Fingern bei 800 × 600, 150 % Schrift, reduzierter Bewegung, stumm | bestanden | `slice.spec.ts` |
| 4 Nur zwei Daumen bei 360 × 640 | bestanden | `slice.spec.ts` |
| 4 Fünf Größen mal vier Schriftgrößen, Fokusverlust und Wiederaufnahme | bestanden | `tests/e2e/{display,panels,lesson,food,rest,creator,input}.spec.ts` |
| Tod vor dem nächsten Speichern, gescheiterter erster Bericht (SAVE-03) | bestanden | `tests/integration/acceptance.test.ts` |
| Ganzer Tag ohne jeden Testeingriff | bestanden | Chrome nur mit Tasten in 96 Sekunden, Firefox mit Tasten und Fingern und reduzierter Bewegung in 101 Sekunden. Je ein Sprung bis zur ersten Maus, keine Fehler in der Konsole. Das Skript dafür liegt nicht im Repository. |

## Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `npm run lint`, `format:check`, `typecheck`, `validate` | bestanden, keine Warnungen |
| `npm test` | 1.702 von 1.702 |
| `npm run build` unter `/` und `/clan-katzen/` | erfolgreich |
| Browsertests in Chrome unter `/clan-katzen/` | 240 von 240 |
| Dieselben unter `/` | 240 von 240 |
| Browsertests in Firefox 162 | 235 von 237. Die zwei übrigen prüfen Eigenheiten von Chromium, in der CI lässt Firefox sie aus. |
| Chrome ohne Grafikkarte, wie in der CI zu erwarten | 237 von 237 |
| Chrome mit breiter Schrift (Verdana) | 165 von 165, alles mit viel Text |
| Absichtlich eingebaute Fehler | 439. 437 bemerken die Tests des Repositorys, 36 davon im Browser. Einer schaltet nur eine zusätzliche Sicherung ab, einer spielt die Lagermusik etwas schneller, was Geschmack ist. |
| `npm run test:e2e` mit den festgelegten Browsern | nicht gelaufen, die Browser sind hier nicht installiert |
| CI | nicht gelaufen. Sie startet erst mit einem Pull Request. Neu ist, dass sie jeden Browser für sich und in zwei Hälften prüft, weil ein Auftrag höchstens 45 Minuten dauern darf, und dass sie keine Aufzeichnungen mehr schreibt, die sie nicht hochladen darf. |

Der letzte volle Durchlauf in Chrome hat den Endstand der Tests gesehen. Davor schlug dort einmal ein Fall aus `hunt.spec.ts` fehl, und das lag am Test: Er wartete auf die kurze Meldung vom Fang, verpasste sie auf dem voll ausgelasteten Rechner und suchte danach eine Maus, die schon gefangen war. Jetzt schaut er auf die Aufgabe, die stehen bleibt. In Firefox und ohne Grafikkarte lief die geänderte Datei noch einmal, der Fall selbst zehnmal unter Last.

### Jedes Paket für sich

Alle Zahlen vom Endstand. Eine Testdatei zählt zu dem Paket, das sie angelegt hat, spätere haben viele davon erweitert. Vor den Browsertests gehört ein `npm run build`.

| Paket | `npx vitest run …` | Bestanden | `npm run test:e2e -- …` | Bestanden in Chrome |
|---|---|---|---|---|
| K01 | `base canvas` | 13 von 13 | `startup strict-mode` | 6 von 6 |
| K02 | `balance check content core creator unit/session` | 333 von 333 | – | – |
| K03 | `codec slots` | 94 von 94 | `storage-dev` | 2 von 2 |
| K04 | `cat` | 15 von 15 | – | – |
| K05 | `screens` | 12 von 12 | `creator` | 19 von 19 |
| K06 | `world.test` | 27 von 27 | – | – |
| K07 | `camera discovery input motion` | 147 von 147 | `input marking panels pause` | 44 von 44 |
| K08 | `calendar creation death integration/play needs rest saving sleep tracking` | 205 von 205 | `death rest` | 9 von 9 |
| K09 | `collecting compose economy food forecast provisions species spoilage supply things` | 221 von 221 | `aim food` | 33 von 33 |
| K10 | `bonds camp first-lesson guide lesson-play quests talk tasks unit/cast` | 237 von 237 | `lesson` | 70 von 70 |
| K11 | `critters drinking first-day hunt prey scent signs sweep unit/settings` | 203 von 203 | `hunt picture` | 39 von 39 |
| K12 | `acceptance brush covers light mixer moon movements noise paws scene sound` | 195 von 195 | `display slice sound` | 18 von 18 |

## Messwerte

Gemessen am 1. und 2. Januar 2027 auf dem Rechner oben, in Chrome ohne Fenster, sonst lief nichts. Je Szene 30 Sekunden Vorlauf und drei Aufnahmen von zwei Minuten bei 1280 × 720. Lager, lange Bilder, Rechenschritt und Laden sind nach der letzten Änderung am Spiel neu gemessen, dem Ausrechnen der Wege beim Laden.

| Messung | Ergebnis | Ziel |
|---|---|---|
| Lager mit allen Katzen | 128 Bilder je Sekunde, 95 % in 8,5 ms, 99 % in 8,9 ms | 60 |
| Jagd mit Wittern und Springen | 128 Bilder je Sekunde, 95 % in 8,6 ms, 99 % in 8,9 ms | 60 |
| Lager bei Nacht | 128 Bilder je Sekunde, 95 % in 8,6 ms, 99 % in 8,9 ms | 60 |
| Dauernder Gebietswechsel, 161 Wechsel | 128 Bilder je Sekunde, 95 % in 8,6 ms, 99 % in 9,1 ms. Beim Wechsel selbst steht das Bild höchstens 113 ms | 60, Überblendung nach spätestens 200 ms |
| Einzelne lange Bilder ohne Gebietswechsel | In sechs Minuten Lager eines von 124 ms, in sechs Minuten Jagd keines. Chrome zeigt es zwei Minuten nach dem Öffnen auch auf einer leeren Seite. Vorher kam eines von etwa 60 ms dazu, auf gebremstem Prozessor von 448 ms: Dann suchte das Spiel zum ersten Mal einen Weg in ein anderes Gebiet. Jetzt rechnet es diese Wege beim Laden aus. | – |
| Rechenschritt der Regeln, 20 je Sekunde | 95 % in höchstens 0,05 ms, der längste von 36.000 in 1,4 ms | 95 % in 5 ms |
| Prozessor sechsfach gebremst, 640 × 360 | Lager 113 bis 117, Jagd 105 bis 112 Bilder je Sekunde, 95 % in höchstens 22 ms. In knapp drei Minuten Lager dauerten 16 Bilder über 40 ms, das längste 120 ms, dazu das eine von Chrome mit 209 ms. Ein Gebietswechsel dauert 0,6 bis 0,9 Sekunden | 30 auf Handys der Mittelklasse. Ein echtes wurde nicht gemessen. |
| Speichern, 20-mal | 95 % in 1,3 ms geschrieben, vom Druck bis „Gespeichert“ 11 ms, ein Stand hat 12 kB | – |
| Spielstand laden, vom Druck bis zum Bild | 0,22 Sekunden, auf gebremstem Prozessor 1,9 bis 2,0. Vor dem Ausrechnen der Wege waren es 0,19 und 1,7 | – |
| Erster Start | 543 kB gepackt, 1,9 MB entpackt. Bilder und Klänge entstehen im Browser | 15 MB |
| Arbeitsspeicher nach dem Aufräumen | 80 Gebietswechsel: von 13,4 auf höchstens 15,6 MB. Spiel 20-mal starten und verlassen: von 13,2 auf 14,4 MB. Zehn Minuten im Lager: von 14,8 auf 15,8 MB, dazu der Vorrat an fertigen Katzenbildern, der bei 420 Bildern von 64 × 64 Punkten endet | kein stetiges Wachstum |
| Klänge ausrechnen, neben dem Spiel | Musik 0,5 bis 0,8 Sekunden je Stück, alle 72 Geräusche 0,24 Sekunden | Das Bild wartet nie darauf |
| Erste Maus | in beiden ganzen Tagen mit einem Sprung | höchstens drei |

## Reviews

Vier getrennte Review-Agenten prüften eine eingefrorene Kopie nur lesend, jeder mit eigenem Auftrag. Fünf weitere prüften nacheinander die Korrekturen. Alle Befunde sind behoben oder in der [Übergabe](COPILOT_HANDOFF.md) als Grenze beschrieben. Wo es ging, bemerkt jetzt ein Test den alten Stand. Was die letzten drei Reviews ergaben, hat der erstellende Agent danach selbst behoben und mit Tests und eingebauten Fehlern geprüft. Eine Person hat nicht geprüft.

| Review | Was geprüft wurde | Befunde |
|---|---|---|
| Aufbau, Speichern, Klangtechnik | 7.859 Vergleiche des ganzen Spielstands mit und ohne Bild und Ton und mit K11, alle gleich. 30 Läufe mit 589 Klängen, bei 10 bis 250 ms je Bild immer dieselben. 30 Stände je Richtung zwischen K11 und K12, Byte für Byte gleich. SAVE-03 an 38 Stellen des Tages mit 164 gescheiterten Schreibvorgängen und 24 Toden, 250 Zufallsspiele mit 4.168 Unterbrechungen, keine Abweichung. | 9, keiner schwer |
| Regeln und Daten | 10 ganze Tage, 60 Zufallsläufe, 17 Läufe mit Jagd, Futter und Schlaf und 32 Läufe der App gegen K11: dieselben Zustände. 67 verschiedene Katzen, kein Einfluss auf Regeln. Licht gegen die Stunden des GDD, Prüfsummen, Texte. | 7, keiner schwer |
| Spielprobe und Gestaltung | Der ganze Tag vom leeren Platz an, nur mit Tasten bei 1280 × 720, nur mit Fingern bei 360 × 640 und 640 × 360. 620 Bilder aus 31 Szenen in fünf Größen und vier Schriftgrößen, 210 Kamerafälle. | 15, davon 6 mittel, 9 gering |
| Tests und Qualität | 229 eingebaute Fehler, 113 bemerkte damals kein Test. Daraus entstanden neue Tests, siehe oben. Keine Testschalter, privaten Angaben oder Pfade im Produktionsbuild. | 13 |
| Korrekturen | Vier Millionen Kameraschritte mit den echten Maßen der Anzeige, acht Millionen Felder auf eine verdeckte Katze geprüft, alle neun Karten Punkt für Punkt gegen K11, 16 Fenster und Seiten nur mit Tab. | 8, davon 3 mittel, 5 gering |
| Korrekturen danach | Sieben Zustände der Anzeige in je 8.736 Einstellungen von 360 × 320 bis 2560 × 1440, dazu sehr breite und sehr hohe Fenster, auf jedem erreichbaren Feld von Lager und Sandkuhle. 15.600 Tastendrücke im Katzen-Editor bei 25 Fenstergrößen. 34 weitere eingebaute Fehler. | 3, alle gering |
| Letzte Korrekturen | Was der Knopf zuerst anbietet: der ganze Tag durch die Spielschnittstelle in drei Geschwindigkeiten, sieben Seiten des Haufens, 25.600 Druckpunkte in der Welt. Dazu der Platz neben dem Hinweis zum Querformat. | 4, davon 1 mittel, 3 gering |
| Unsichtbare Bilder, Tests und CI | Nur gelesen, nichts ausgeführt: die Korrektur am Zeichnen gegen den Quelltext von Phaser, neun geänderte Testdateien, der neue Ablauf der CI. | 4 zu Tests und CI, keiner zum Spiel |
| Schnellere Wegsuche | Gelesen und im Kleinen nachgerechnet: alte gegen neue Suche, 2.160 Wege und ebenso viele Kostenfelder auf Zufallskarten, 428 Wege auf den echten Karten, alle gleich. Der neue Test prüfte nur, wie lang ein Weg ist, nicht welcher von gleich langen es wird. | 5 zu einem Test, drei Kommentaren und den Dokumenten, keiner zum Spiel |

Die wichtigsten Funde: Werte, Aufgabe, eigenes Ziel oder Steuerknüppel verdeckten am Rand eines Gebiets die eigene Katze. Beim Gestalten der Katze verschwand hinter ihrem Bild, was den Fokus hatte. Nachts war eine schwarze Katze auf dunklem Boden kaum zu finden. Auf Handys blieb der Grund für einen abgelehnten Namen unter dem Rand. Ein Finger, der über einen Regler scrollte, verstellte die Lautstärke. Fenster, die unten weitergehen, zeigten das nicht. Am Haufen bot der Knopf oft ein Gespräch mit der Mentorin an, statt die Beute abzugeben, das fiel erst in den letzten Browserläufen auf. Ebenso dies: Ohne Grafikkarte stand nach zehn Sekunden in den Einstellungen alles 45 Sekunden still, weil hinter dem Menü weiter gezeichnet wurde.

## Erster Tag und volles Spiel

| | Belegt | Offen |
|---|---|---|
| Erster Tag (K01 bis K12) | Der ganze Tag in Chrome und Firefox, mit Tasten, mit Tasten und Fingern und nur mit Daumen, mit und ohne Grafikkarte, dazu alle vier Abnahmefälle, ART-01, CC-05 und SAVE-03 | Spielprobe durch eine Person, Hören der Klänge, WebKit mit dem Spiel selbst, festgelegte Browser der CI, echte Telefone und Tablets, Screenreader |
| Volles Spiel (ab K13) | Daten und Inhalte von T04, Regeln für Uhr, Futter, Bedürfnisse, Speichern und Tagesablauf, auf denen alles Weitere aufbaut | Beute in allen Gebieten, Kampf, Reviere, Begleiter, Versammlungen, Geschichte, Kriegername, weitere Jahreszeiten. Den Stand je Anforderung zeigt der [Fortschritt](../IMPLEMENTATION_STATUS.md). |

## Offene Entscheidungen

- **Soll Schleichen nötig sein?** Mit den Werten des GDD kommt die Katze auch im Gehen und im Sprint an jede Beute bis auf Sprungweite heran. Etwa 180 statt 34 Warnpunkte je Sekunde würden das ändern. Die Tabelle steht in der [Übergabe](COPILOT_HANDOFF.md) bei K11.
- **Soll der Clan abends satt wirken?** Mit den erwarteten Lieferungen frisst jede Katze, der Vorrat erreicht am Abend aber nie den Normalwert von 24, und der Clan hört an 70 % der Tage von knappen Vorräten.
- **Klänge.** Lautstärke, Tempo und Stimmung sind nach Messwerten gewählt. Jede Datei lässt sich mit `node scripts/assets/sound-sheets.ts <Ordner>` als WAV anhören.

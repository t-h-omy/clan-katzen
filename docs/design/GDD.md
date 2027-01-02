# WARRIOR CATS – DAS HERZ DES DONNERCLANS
## Game Design Document & verbindliche Implementierungsspezifikation

**Version:** 1.1 · **Status:** vollständiger Entwurf für Release 1.0 · **Sprache:** Deutsch (UI, Dialoge und Content), Englisch (Code-IDs)  
**Ziel:** vollständig spielbares, eigenständiges Einzelspieler-Spiel, nicht nur Prototyp.  
**Adressaten:** Coding-Agents (Claude, Codex, Astra 6.3) und menschliche Entwickler.  
**Plattform:** PC, Tablet, Smartphone (Landscape empfohlen), installierbare PWA; vollständig lokal spielbar.  
**Genre:** 2D-Top-down-Action-Adventure / Life-Sim / Survival-RPG.  
**Umfang:** 3 Tutorialtage, mindestens 37 weitere Kampagnentage, anschließend unbegrenzter Endlosmodus; ca. 6–10 Stunden Kampagne einschließlich Tutorial, abhängig von Schlaf, Erkundung und Spieltempo.

> Normative Konvention: MUSS = Release-Anforderung; SOLL = Qualitätsziel, das ohne Änderung des Spielverhaltens angepasst werden darf. Alle angegebenen Zahlen sind verbindliche Initialwerte, werden zentral konfiguriert und dürfen nach dokumentiertem Playtest angepasst werden. Entscheidungen im Dokument sind keine offenen Fragen. Die Coding-Agents sollen fehlende technische Details innerhalb dieser Grenzen selbst entscheiden, nicht Features stillschweigend entfernen.

## Inhaltsverzeichnis
1. Vision, Zielgruppe, Referenzen und Scope
2. Spielstruktur und Core Loops
3. Spielwelt, Karte und Zeit
4. Charaktererstellung, Ränge und Fortschritt
5. Steuerung, Interaktion und Kamera
6. Jagd, Beute und Ökonomie
7. Überleben, Verletzungen und Heilung
8. Kampf, Gegner und Gefahren
9. Grenzen, Patrouillen und Clans
10. Clanleben, NPC-KI und Beziehungen
11. Aufgaben und Ereignisse
12. Tutorial (vollständig)
13. Kampagne und Endlosmodus
14. Content-Kataloge und Dialoge
15. UI/UX und Accessibility
16. Art Direction, Animation, Audio und Game Feel
17. Schwierigkeit, Balancing und Failure States
18. Speichern und Laden
19. Technische Architektur und Datenverträge
20. Implementierungsreihenfolge und Tests
21. Release-Checkliste und Referenzen

---

# 1. Vision, Zielgruppe, Referenzen und Scope

## 1.1 Elevator Pitch

Du bist eine junge Katze des DonnerClans. Deine Mentorin zeigt dir, wie du durch den Wald schleichst, Beute fängst, Grenzen schützt und für deine Clanmitglieder sorgst. Nach der Kriegerzeremonie entwickelst du deinen eigenen Ruf. Du erlebst vier Jahreszeiten, entdeckst fremde Gerüche an den Grenzen, baust Freundschaften auf und entscheidest, wie weit du für deinen Clan gehst. Der Wald ist lebendig, unabhängig davon, ob du gerade zusiehst.

## 1.2 Design-Pillars

- **Eine Katze, kein Clan-Manager.** Der Spieler steuert ausschließlich seinen Charakter. Er erteilt keine globalen Produktions- oder Bauaufträge und führt keine Armee.
- **Ein Clan, der dich braucht.** Nahrung, sichere Grenzen und verletzte Katzen sind nicht bloß Questtexte. Sie ändern tatsächlich Zustände, Aufgaben, Dialoge und Verhalten.
- **Geschick statt Grind.** Jagen und Kämpfen sind kurze Echtzeit-Aktionen mit sichtbaren Regeln, keine Würfelmenüs. Bessere Entscheidungen zählen mehr als numerisches Leveln.
- **Zugehörigkeit.** Der Name, die Mentorin, tägliche Begegnungen, Zeremonien und persönliche Erinnerungen machen aus einem Avatar eine Clankatze.
- **Gemütlichkeit mit Spannung.** Das Lager ist sicher und warm; der Wald birgt Risiken. Kämpfe sind nicht grafisch brutal. Fehler sind reparierbar.
- **Lesbarkeit vor Realismus.** Jede wichtige Gefahr, Interaktion und Zustandsänderung ist verständlich angekündigt. Keine versteckten Strafmechaniken.

## 1.3 Zielgruppe und Tone

Warrior-Cats-Fans ab etwa 10 Jahren sowie Spieler von zugänglichen Life-Sims und Action-Adventures. Kein Blut, keine expliziten Todesanimationen, keine Romanzen oder Fortpflanzungssysteme. Freundschaften und Loyalitätskonflikte stehen im Vordergrund. Keine Online-Pflichten, kein Chat, keine Werbung, keine In-App-Käufe.

## 1.4 Referenzen und konkrete Übernahme

| Referenz | Übernehmen | Nicht übernehmen |
|---|---|---|
| Warrior Cats, Waldterritorium | Clanrollen, Namen, Mentor, Kriegergesetz, Jagd, Versammlungen | Romanhandlungen, kanonische Hauptfiguren, Textpassagen |
| Cattails: Wildwood Story | Anschleichen, Sprung, Geruch, Katzen-Lebenssimulation | Kolonieverwaltung, magische Kämpfe, Romanzen |
| Stardew Valley | Tagesrhythmus, NPC-Routinen, Jahreszeiten, Beziehungen | Landwirtschaft, Geld, Crafting-Grind |
| ClanGen | Persönlichkeiten, Erinnerungen, Clanereignisse | Menügesteuerte Zeitsprünge als Kernspiel, globale Clansteuerung |
| The Legend of Zelda: The Minish Cap | lesbare Top-down-Welt, Reaktionsfenster, Interaktion | Ausrüstungsinventar, Boss-Dungeon-Struktur |

## 1.5 Setting und IP

Eigenständige alternative Zeitlinie im klassischen Wald mit DonnerClan, SchattenClan, WindClan und FlussClan. Neue Figuren und neue Handlung; keine Verpflichtung, Romanereignisse nachzuerzählen. SternenClan erscheint in seltenen Träumen, nicht als steuerbare Fraktion. Die vier Clans treffen sich am Baumgeviert. Die Regeln des Kriegergesetzes werden für das Gameplay adaptiert (u. a. Grenzen respektieren, Schutz der Jungen, Versorgung Schutzbedürftiger vor dem eigenen Fressen, Waffenstillstand bei der Großen Versammlung). Tutorial und Mondkalender sind bewusst zeitlich komprimiert. Die Karte ist eine eigene spielbare Interpretation, keine maßstabsgetreue Rekonstruktion.

**Rechte:** Konzept für ein privates/unautorisiertes Fanprojekt. Warrior Cats, Namen der Clans und die Welt sind fremdes geistiges Eigentum. Für eine Veröffentlichung sind Rechte und zulässige Nutzung zu klären; Nichtkommerzialität allein ersetzt keine Erlaubnis. Keine offiziellen Illustrationen, Logos, Romanpassagen, Soundtracks oder Assets anderer Spiele übernehmen. Alle Charaktere, Dialoge, Grafiken und Musik neu erstellen. Bei fehlender Lizenz kann über eine separate Content-/Branding-Schicht eine eigenständige IP entstehen; nicht Teil von Release 1.0.

## 1.6 Definition des Umfangs

**Release 1.0 MUSS enthalten:** vollständigen Character Creator nach §4.1; alle Systeme, Content-IDs und Missionsketten dieses Dokuments; 9 begehbare Zonen; 16 DonnerClan-NPCs; 12 benannte Vertreter anderer Clans; 1 benannter Streuner; 8 Beutearten; 2 Raubtierarten; 4 Jahreszeiten; 5 Wetterzustände; 8 Tutorialquests; 11 Hauptquests; 12 wiederholbare Aufgaben; 12 dynamische Ereignisse; 4 reguläre Große Versammlungen; 3 Schwierigkeitsgrade; 3 lokale Speicherslots; Endlosmodus. Mehrere Aufgaben nutzen dieselben Systeme und Level-Assets.

**Nicht Teil von 1.0:** Mehrspieler, offene Lager fremder Clans, frei wechselbarer Clan, Anführer-/Heilerkarriere, Zucht, Altern und Generationenwechsel, permanenter Tod von DonnerClan-NPCs, prozedurale Karten, komplexe Wasserphysik, Vertikalität, Unterwasserwelt, Wirtschaft mit Geld, Ausrüstung, Voice Acting, generative KI zur Laufzeit. Kein Feature aus dieser Liste ist für den Kampagnenabschluss nötig.

---

# 2. Spielstruktur und Core Loops

## 2.1 Hierarchie der Loops

| Zeithorizont | Loop | Ergebnis |
|---|---|---|
| 2–15 Sekunden | beobachten → schleichen → springen / kämpfen / ausweichen → Feedback | Geschick, unmittelbare Belohnung |
| 1–3 Minuten | Geruch verfolgen → Beute fangen → entscheiden, weiterjagen oder zurück | Nahrung, Risikoabwägung |
| 3–8 Minuten | Auftrag annehmen → Route planen → draußen handeln → zurückmelden | Ruf, Beziehungen, sichere Grenzen |
| ca. 11–15 Minuten aktiv pro Spieltag | Lager → Tagesaufgabe → freie Zeit → essen/heilen/sozialisieren → schlafen | Versorgung und Tagesgeschichte |
| 10 Spieltage | Jahreszeit, Versammlung, neue Lage, Storyfortschritt | neue Bedingungen und Aufgaben |
| 40 Spieltage und ggf. Nachholtage | Ausbildung → Krieger → Krisen → Blattleere → Abschluss | eigene Chronik, Endlosspiel |

## 2.2 Beispieltag eines Kriegers

06:00: Aufwachen. Zweiter Anführer meldet schwache Markierungen an der SchattenClan-Grenze. 07:00: Mit Schilfkralle patrouillieren. Fremder Geruch führt zu einem Grenzgespräch. Der Spieler entscheidet, den Eindringling zu warnen, statt ihn anzugreifen. 10:00: Zwei Mäuse und ein Eichhörnchen jagen, zum Lager bringen. 13:00: Heilerin bittet um Ringelblume; freiwillige Aufgabe. 15:00: Mit einem Schüler sprechen und helfen. 18:00: Clanmahlzeit; der Beutehaufen reicht für alle. 19:00: Mit der Mentorin zum Trainingsplatz gehen. 22:00: Schlafen, Tagesrückblick und Checkpoint.

## 2.3 Freiheit und Druck

- Nach Tutorial keine feste Minutenfolge; Aufgaben ignorieren, verschieben oder teilweise erfüllen ist erlaubt.
- Weltzeit läuft beim aktiven Spielen; Menüs und Dialoge pausieren sie. Gefahr stoppt die Zeit nicht, außer Pause durch Spieler oder ein Systemdialog.
- Maximal 1 primärer Tagesauftrag + 2 optionale aktive Aufträge + 1 Hauptquest. Automatische Weltreaktionen bleiben davon unabhängig.
- Keine obligatorische tägliche Mindestpunktzahl und kein Game Over durch schlechte Clanwerte. Der Spieler kann sich auf Jagd, Kampf, Erkundung oder Beziehungen konzentrieren. Andere Katzen helfen, ersetzen aber nicht jede Aufgabe.

---

# 3. Spielwelt, Karte und Zeit

## 3.1 Topologie

Nahtlos verbundene, handgestaltete Zonen; interne Szenenübergänge sind erlaubt, aber nicht als Ladebildschirm sichtbar (>200 ms wird dezente Überblendung gezeigt). Weltkoordinaten in Tiles (32 logische Pixel). Acht Richtungen, normalisierte Diagonalen. Keine frei begehbaren Feindlager. Die Außengrenze der Welt besteht aus natürlichen Barrieren. Die nachstehende Geometrie ist verbindlicher Greybox-Plan, die visuelle Gestaltung kann verbessert werden.

```text
                      NORDEN
             [Pine 07]──[Shadow 08]
                 │          │
[Wind 06]──[Oak 03]──[Clearing 09]
    │          │         │
[Sand 02]──[Camp 01]──[Creek 04]──[River 05]
```

Zusatzverbindungen: Oak–Sand, Oak–Creek, Oak–Clearing, Creek–Clearing, Pine–Clearing. Die Tabelle definiert alle Übergänge abschließend. `Camp` ist immer sichere Zone, außer der geskripteten Verteidigung M06. `Clearing` ist neutrales Baumgeviert. `Wind`, `River`, `Shadow` sind Grenzstreifen mit begehbarem DonnerClan-Anteil und maximal 6 Tiles Tiefe fremdem Gebiet; Betreten außerhalb von Einsätzen löst Warnung aus, keine Jagd auf fremdem Gebiet erlaubt. Der Spieler kann zurückkehren. Die Karte zeigt die Grenze vor Betreten eindeutig an.

| ID | Anzeigename | Größe in Tiles | Habitat, Inhalt | Marker / Übergänge |
|---|---|---|---|---|
| camp | DonnerClan-Lager | 48×40 | Sandmulde, Brombeerwall, 6 Baue, Hochstein, Frischbeutehaufen, Wasserstelle | 0 / Sand, Oak, Creek |
| sand | Sandkuhle | 64×48 | Trainingsfläche, Farn, Mäuse, alter Baumstumpf | 0 / Camp, Wind, Oak |
| oak | Eichenwald | 96×64 | dichtes Unterholz, Eichhörnchen, Vögel, Hauptjagdgebiet | 0 / Camp, Sand, Wind, Pine, Creek, Clearing |
| creek | Farnbach | 80×64 | flacher Bach, Ufer, Kräuter, Frösche, trockene Übergänge | 0 / Camp, Oak, River, Clearing |
| river | FlussClan-Grenze | 80×48 | Schilf, Kies, Flussufer; tiefes Wasser gesperrt | R1–R3 / Creek |
| wind | WindClan-Grenze | 80×48 | Wiesenrand, Ginster, Kaninchen, freie Sicht | W1–W3 / Sand, Oak |
| pine | Kiefernwald | 80×64 | dunkle Bäume, alte Wurzeln, Bau eines Fuchses, Kräuter | 0 / Oak, Shadow, Clearing |
| shadow | SchattenClan-Grenze | 80×48 | sumpfiger Waldrand, Totholz, Gefahr aus Unterholz | S1–S3 / Pine, Clearing |
| clearing | Baumgeviert | 64×48 | vier Eichen, Versammlungsfelsen, neutral | 0 / Oak, Creek, Pine, Shadow |

Hinweis zum Diagramm: die Tabelle ist für den Code maßgeblich; die Zeichnung ist schematisch. River und Shadow haben keine direkte Verbindung. Weg von Camp zur entferntesten Grenze: ≤65 s bei normalem Lauf ohne Kampf; direkte Wege Camp→Jagdhabitat ≤20 s. Zone-Portale liegen an gegenüberliegenden Rändern und haben mindestens 3 Tiles breite Passagen. Für Zonen mit mehreren gleichseitigen Ausgängen eindeutige Wegweiser; jedem Portal ist ein eindeutiges Gegenportal zugeordnet.

## 3.2 Karte und Navigation

Weltkarte vollständig im Menü, Gebiete während Tutorial schrittweise sichtbar. Grenzen/Wege nach Besuch dauerhaft eingetragen. POIs werden durch Annäherung (Radius 6 Tiles) entdeckt. Minimap zeigt Umgebung (±12 Tiles), Richtung, Questmarker, Lagerpfeil, Clan-Grenzen, aber keine exakte Beuteposition ohne Geruchssinn. Antippen eines Kartenziels setzt einen Navigationsmarker mit Pfeil zur nächsten Zone, kein Teleport. Optionale gepunktete Route auf der Karte, berechnet aus Portalgraph. Kein dauerhafter Nebel, der die Spielwelt verdeckt. Schnellreise nicht nötig.

## 3.3 Uhr und Kalender

- Normaltempo: 1 realer aktiver Sekunde = 1,6 Spielminuten; 24 h = 900 s (15 min). Fixed simulation tick 50 ms; Uhr als Integer in Simticks, UI gerundet auf volle Spielminute. Pause friert alle Simulationsuhren.
- Tagesbeginn 06:00, Tag 1 Blattfrische. Tageswechsel um 06:00, nicht 00:00. Nach 24:00 Uhr bleibt der Tagesindex bis 06:00 identisch. 4 Jahreszeiten à 10 Tage, dann wieder Blattfrische.
- Dämmerung 05:00–07:00 und 18:00–20:00; Tag 07:00–18:00; Nacht 20:00–05:00. Winter frühere visuelle Dämmerung 16:30–18:30, Versammlungen unverändert.
- Große Versammlung Tag 10, 20, 30, 40 und anschließend jeden 10. Tag, 22:00–01:00. Lore: ein Mond pro komprimierter Jahreszeit. Kein Realzeit-/Kalenderbezug.
- Schlaf: ab 20:00 oder bei Energie ≤20 im Lager; springt zur nächsten 06:00. Bei Tagschlaf <20:00 gibt es zusätzlich 2 h Nickerchen (Energie +25); keine Überspringung eines verpflichtenden Termins ohne Warnung. Schlaf simuliert alle fälligen Stunden-/Tagesereignisse in Reihenfolge, keine Physik für unbeobachtete Katzen. Bei Vollmond zuerst Warnung, Option „Bis zur Versammlung ruhen“ (bis 21:30) oder „Bis zum Morgen schlafen“.
- Wenn Spieler nicht schläft, läuft die Uhr weiter; Energieverlust und Hunger bleiben aktiv. Kein Zwangsteleport um Mitternacht. Bei Energie 0 kein Sprint/Schleichen-Sprung; erschöpfte Katze kann weiter ins Lager laufen.

## 3.4 Jahreszeiten und Wetter

| Saison | Beute-Multiplikator der Respawnrate | NPC-Jagd-Ertrag Δ | Wirkung |
|---|---:|---:|---|
| Blattfrische | 1,00 | 0 | Blüten, mild, Tutorial |
| Blattgrüne | 1,25 | +2 | dichte Büsche, Hitze-Dialoge |
| Blattfall | 0,85 | −1 | Laub, Wind, kürzere Tage |
| Blattleere | 0,55 | −3 | Schnee, weniger Beute, Bedarf durch Kälte |

Wetter wechselt um 06:00 und optional um 14:00 (25 % Chance, kein Wechsel im laufenden Setpiece). Zustände: klar, bewölkt, Regen, Nebel, Schnee. Jahreszeiten-Gewichte (Summe 100): Blattfrische 45/25/25/5/0; Blattgrüne 55/25/15/5/0; Blattfall 30/25/25/20/0; Blattleere 20/25/0/15/40. Tag 1–3 trocken/hell. Regen: Markerabbau ×1,5, Geruchsdauer ×0,65, Beute-Respawn ×0,8. Nebel: Geruchsreichweite ×0,8, keine unlesbare Welt. Schnee: Respawn ×0,85, Hungerdrain wach +0,5/h, Markerabbau ×1,2. Wetter beeinflusst keine Schadenswerte. Farben und Partikel zusätzlich zu Symbolen und Text. Wetterübergänge 5 s blendend.

---

# 4. Charaktererstellung, Ränge und Fortschritt

## 4.1 Charaktererstellung (Character Creator)

Verpflichtender, eigenständiger Screen vor dem Tutorial. Neues Spiel → Slot → eigene Katze gestalten → Name und Anrede → Schwierigkeit → Zusammenfassung → „Ausbildung beginnen“. Alle Eigenschaften sind kosmetisch; keine Werte-, Kollisions- oder Schwierigkeitsboni. Der Spieler beginnt als sechs Monde alter Schüler des DonnerClans. Die Katze bleibt dieselbe bei der Kriegerernennung; nur Name und Rang ändern sich.

### 4.1.1 Gestaltungsmöglichkeiten

| Kategorie | Auswahl |
|---|---|
| Fellgrundfarbe | 8: schwarz, weiß, grau, silber, braun, rot, creme, schildpatt |
| Fellmuster | 5: einfarbig, getigert, gescheckt, getupft, zweifarbig |
| Musterfarbe | frei aus denselben 7 einfarbigen Fellpaletten; bei sichtbarem Muster mit ausreichendem Kontrast zur Grundfarbe |
| Augenfarbe | 5: grün, blau, bernstein, gelb, grau; optional beide Augen getrennt |
| Felllänge | kurz/lang |
| Körperbau | schlank, normal, kräftig; identischer Gameplay-Kollisionskörper |
| Ohren | spitz, rund |
| Schweif | kurz, normal, buschig |
| Weiße Abzeichen | keine, Brust, Pfoten, Schnauze, Brust und Pfoten |
| Geschlecht / Anrede | Kätzin, Kater, neutral; mechanisch gleich; deutsche Dialoge ohne falsche Pronomen |

Schildpatt ist eine eigene zweifarbige Grundtextur, auf die das gewählte Muster zusätzlich angewendet wird. Bei einfarbig ist die Musterfarbe inaktiv, bleibt aber im Entwurf gespeichert. Keine Narben, Accessoires oder unnatürlichen Neonfarben in 1.0. Default: graues kurzes Fell, einfarbig, grüne Augen, normaler Körperbau, spitze Ohren, normaler Schweif, keine Abzeichen, neutrale Anrede. Alle Kombinationen sind über modulare Masken/Paletten zu erzeugen; keine individuell gezeichneten Sprite-Sheets pro Kombination.

### 4.1.2 Name

Der Spieler wählt eine Vorsilbe (z. B. Mond, Funken, Nebel) oder gibt direkt einen Schülernamen ein. Normalisierung: trimmen, Leerraum entfernen, eingegebene Endung `pfote` einmal abschneiden (unabhängig von Großschreibung), Vorsilbe validieren, genau ein Suffix `pfote` anhängen. Erlaubt: 2–16 Unicode-Buchstaben für die Vorsilbe, deutsche Umlaute und ß eingeschlossen; Anfangsbuchstabe groß; keine Ziffern, Steuerzeichen oder HTML. Vorschau „Mondpfote“. Bei leerem/falschem Namen Inline-Fehler ohne Datenverlust. Namenswürfel aus 24 Vorsilben (§14.2). Vollständige Namen dürfen nicht mit NPC-Namen kollidieren, auch nicht bei späterer Beförderung (§4.2). Name ist frei wählbar innerhalb dieser Regeln; kein erzwungener zufälliger Name.

### 4.1.3 Screen und Bedienung

Desktop/Landscape: links große animierte Katze vor neutralem Waldboden, rechts scrollbare Kategorien „Fell“, „Gesicht“, „Körper“, „Name“. Unter der Vorschau: Ansichtswechsel (vorne, hinten, links, rechts), Animation (Stehen, Laufen, Schleichen). Rechts Farbflächen mit Textlabel, Muster-/Formkacheln mit Miniaturvorschau, aktive Auswahl durch Rahmen und Häkchen. Portrait: Vorschau oben, Kategorien darunter; primäre Aktion dauerhaft erreichbar. Alle Touchziele mindestens 44×44 CSS-Pixel. Tastaturfokus sichtbar, Pfeiltasten in Auswahlgruppen, native Eingabe für Namen. Keine Pflicht zu Drag-and-drop.

Jede Änderung erscheint sofort in Vorschau und Kopfportrait ohne Laden oder Neugenerierung externer Bilder. Vorschau zeigt dieselbe Asset-Komposition wie im Spiel; Spieler kann auch die kleine Gameplay-Größe prüfen. „Katze würfeln“ verändert nur die Optik (nicht Name, Anrede, Schwierigkeit); „Name würfeln“ nur den Namen. „Aussehen zurücksetzen“ stellt die optischen Defaults wieder her, ohne Namen zu löschen. Zurück erhält den Entwurf innerhalb des New-Game-Flows. Abbruch mit geänderten Daten erfordert Bestätigung; vorhandene Slots bleiben unangetastet. Abschlussübersicht zeigt Katze, Schülername, Anrede und Schwierigkeit; erst Bestätigung erstellt den ersten Checkpoint atomar. Bei Schreibfehler bleibt Entwurf erhalten, Tutorial startet nicht. Reduced Motion deaktiviert automatische Vorschauanimation; manuelle Ansichtswechsel bleiben verfügbar.

### 4.1.4 Identität und Persistenz

Optik und Name erscheinen konsistent in Welt, HUD, Dialogportrait, Clanübersicht, Chronik, Speicherplatz und Zeremonie. Felländerung nach Spielstart nicht vorgesehen, außer Accessibility-Kontrastumriss. Keine spätere Alters-Simulation. Alle Appearance-IDs müssen beim Speichern und Laden validiert werden. Zufall im Creator nutzt einen separaten UI-RNG und beeinflusst den Gameplay-Seed nicht. Keine externen Konten, Netzwerkanfragen oder kostenpflichtigen Optionen. Die verpflichtenden Tests CC-01 bis CC-05 stehen in §20.3.

## 4.2 Rang

`apprentice` → `warrior` nach T07; T08 Nachtwache beendet Tutorial. Krieger erhält Aufträge durch Anführer und Zweiten Anführer. Mentorin bleibt Freund und optionaler Begleiter, nicht mehr verpflichtend. Keine weiteren formellen Ränge in 1.0. Ruf-Titel sind keine Clanränge.

**Kriegername:** Vorsilbe bleibt gleich. System ermittelt nach T06/T07 aus Lernfortschritt und T07-Dominanzwert (Jagd: gefangene Tiere im Test, Kampf: abgewehrte Treffer + erfolgreiche Ausweichmanöver, Loyalität: Marker und abgegebene Beute) passende Suffixe. Immer 3 verschiedene Vorschläge, 1 davon Empfehlung; Spieler wählt, Anführerin verkündet den gewählten Namen. Jagd: sprung, feder, schweif; Kampf: kralle, dorn, fang; Loyalität: herz, pelz, licht; neutral: blick, blatt, wolke. Deterministische Reihenfolge bei Gleichstand Loyalität > Jagd > Kampf. Doppelte vollständige Namen mit NPCs überspringen, ggf. neutralen Pool ergänzen. Die UI erklärt die Herleitung mit einem Satz. Ab diesem Zeitpunkt sämtliche Dialoge, UI und Speicherstand aus `currentName`, nie aus altem Namen cachen. Chronik enthält beide Namen.

## 4.3 Fähigkeiten und Ruf

Drei Fertigkeiten, je Stufe 1–5. XP-Schwellen kumulativ 0/40/100/190/320. Kein manueller Punktespenden-Screen. Fortschritt durch sinnvolle Aktionen; die erste Aktion mit jeder Beute-/Gegnerart pro Tag erhält volle XP, danach weiterhin volle XP bis zum jeweiligen Tageslimit (kein Abzug bei den ersten drei). Maximal 35 XP je Fertigkeit/Tag. XP im Tutorial zählt bereits. Keine XP für Schläge gegen Verbündete oder wiederholtes Markieren derselben frischen Stelle.

| Fertigkeit | XP-Aktionen | Bonus je Stufe über 1 |
|---|---|---|
| Jagd | Fang 5, erste neue Beuteart +3 | Beutewarn-Anstieg ×(1−0,04×(L−1)), Sprungreichweite +0,04 Tiles |
| Kampf | Gegner vertrieben 6, erster sauberer Dodge im Kampf 2, Sparring-Sieg 4 | Krallenschaden +1, max. Ausdauer +2 |
| Waldkunde | wirksame Markierung 3, erster POI 4, erster erfolgreicher Kräuterfund je Tag 2 | Geruchsreichweite +0,5 Tiles, Marker-Abbau unverändert |

Ruf `reputation` 0–100, Start 20. Tutorial +10 bei Abschluss T08. Erfolgreicher Tagesauftrag +3, optional +1, Hauptquest +5, persönliche Hilfe +1 (max 2/Tag), Regelbruch −3 (je Regel einmal pro Tag, vorsätzlicher Angriff während Waffenstillstand unmöglich). Fehlgeschlagene Aufgabe −1 nur wenn angenommen und abgebrochen/abgelaufen; kein Abzug für Nichtannahme. Meilensteine 30 (anerkannt), 55 (verlässlich), 80 (Vorbild). Boni: 30 zusätzliche Begleiter verfügbar; 55 persönliche Geschichten; 80 Fellschmuck-freier kosmetischer Profilrahmen und Ehrentitel. Keine Rufschranke für Hauptquests oder Endlosmodus.

---

# 5. Steuerung, Interaktion und Kamera

## 5.1 Tastatur, Maus, Touch

| Aktion | Standard PC | Touch |
|---|---|---|
| Bewegung | WASD / Pfeile | linker virtueller Joystick |
| Sprint | Shift halten | Sprint-Taste halten oder umschalten (Option) |
| Schleichen | C halten/Toggle | Schleichen-Taste (Toggle) |
| Geruch | Q | Nase-Icon |
| Interagieren | E | kontextabhängige Interaktionstaste |
| Sprung / Angriff | Leertaste | Pfoten-Icon, Kontext Jagd/Kampf |
| Ausweichen | R | Ausweich-Icon, nur bei Gefahr bzw. Trainingsplatz |
| Beutel / Beute | I | Beute-Icon |
| Karte | M | Minimap antippen |
| Aufgaben | J | Questbanner antippen |
| Pause | Esc | Pause-Icon |

Maus optional: Linksklick auf erreichbaren NPC/Objekt öffnet bei Interaktionsradius dieselbe Aktion wie E; entfernte Ziele werden markiert, nicht automatisch angelaufen. Rechtsklick setzt Kartenmarker nur in Kartenansicht. Gamepad nicht Voraussetzung. Alle PC-Aktionen umbelegbar; Mehrfachbelegung zeigt Konflikt. Touch hält Mehrfachpointer (Bewegung + Sprint + Aktion). Auf Portrait erscheint kompakter Hinweis „Im Querformat hast du mehr Platz“ mit „Trotzdem spielen“; Portrait-UI schaltet auf zwei HUD-Zeilen und bleibt vollständig bedienbar.

## 5.2 Bewegungsmodell

Tiles/s: Gehen 4,2; Sprint 6,5; Schleichen 2,0; erschöpft 2,6; Tragen je Beutestück −4 % Geschwindigkeit bis max −16 % (keine Änderung im Sprung). Keine Beschleunigung außerhalb kurzer 80 ms visueller Ease; Kollision erfolgt ohne Drift. Kreis-Kollisionsradius 0,32 Tiles, Kollision mit Felsen/Baumstämmen/Wänden, Vegetation teils durchlässig. Kollision mit NPCs weich (Verdrängung, kein Blockieren von Ausgängen). Bei diagonaler Bewegung Vektor normalisieren. Blickrichtung letzte Bewegung oder Zielrichtung bei Sprung/Angriff; 8 Richtungen. Auf Touch ist Deadzone 0,12. Bewegung während Dialog pausiert; nach Dialog müssen alte Inputs freigegeben sein.

## 5.3 Interaktion und Priorität

Reichweite 1,25 Tiles. Bei mehreren Zielen: Questobjekt > Gefahr-/Rettungsobjekt > NPC > Versorgung > Sammelobjekt, dann Distanz, dann ID. Kandidat mit Outline, Name, Aktionswort. Erneutes Antippen bzw. Tab wechselt Kandidat; Sammeln/NPC-Gespräch nie automatisch ausgelöst. E öffnet bei mehreren Aktionen kompaktes Menü, sonst unmittelbare Aktion. Aktionstaste Sprung/Angriff ist separat: aktiver Kampfzustand (Feind in 4 Tiles oder Angriffsabsicht) → Angriff; ansonsten bei sichtbarer Beute im Zielkegel → Jagdsprung; andernfalls kurzer freier Sprung mit Kosten. Kein Angriff gegen Verbündete oder Beutefang im Lager. Geruch, Interaktion und Bewegungsmodus bleiben getrennt.

## 5.4 Kamera

Smooth follow (Zeitkonstante 120 ms), maximal 1,5 Tile Look-ahead in Laufrichtung, Kamera an Kartenrändern clampen. Zoom in drei Stufen (0,85/1/1,2 relativ zur Default-Ansicht); sichtbare Welt bei 16:9 standardmäßig ca. 24×13,5 Tiles. Gegner-Telegraphen dürfen nicht durch UI verdeckt werden. Innenräume offene Sicht ohne Dach; Bäume werden transparent (Alpha 0,30) wenn Spieler oder relevantes Ziel dahintersteht. Keine harte Kameradrehung. Shake rein visuell, nie auf Kollisions-/Eingabekoordinaten.

---

# 6. Jagd, Beute und Ökonomie

## 6.1 Kern der Jagd

1. Geruchssinn zeigt Spuren im Umfeld. Beute entdecken.
2. Windrichtung prüfen (Partikel zeigen Richtung, in die Duft getragen wird). Aus günstiger Richtung anschleichen oder Deckung nutzen.
3. Beutewarnung sichtbar (neutral → aufmerksam → Flucht). In Sprungreichweite gelangen.
4. Sprung ausführen; Treffer bei physischem Abstand, keine Zufalls-Trefferchance.
5. Beute aufnehmen oder für spätere Abholung ablegen. Zum Frischbeutehaufen bringen oder essen (Kriegergesetz beachten).

**Geruchssinn:** Q toggelt Modus für maximal 8 s, erneute Aktivierung nach 1,5 s Cooldown; kein Zwangsstillstand, Bewegung ×0,85. Keine Ausdauer-Kosten. Radius 9 Tiles + Waldkunde-Bonus; zeigt Richtung/Typ der 3 nächsten relevanten Geruchsquellen (Beute, fremder Clan, Kräuter, Quest). Sichtbare Trails 4–8 Punkte entlang tatsächlich erzeugter Positionshistorie (letzte 12 s); Geruch auch hinter Sträuchern, nicht außerhalb Zone. Keine exakte Beuteposition bei weiter Entfernung. Farbcodierung zusätzlich unterschiedliche Formen (Punkte, Dreiecke, Blätter), Legende.

## 6.2 Beute-KI

FSM: `idle` ↔ `forage` ↔ `wander` → `alert` → `flee` → `hide/despawn`; bei Treffer `caught`. Warnwert 0–100. Prüfung alle 100 ms. Innerhalb Erkennungsradius und Sichtlinie:

```
alertRate = 34 * movementFactor * coverFactor * windFactor * distanceFactor * skillFactor
movementFactor = idle 0.18 / crouch 0.25 / walk 1.0 / sprint 2.4
coverFactor = 0.45 in bush else 1
windFactor = 1.5 if scent blows toward prey, 0.70 if away, else 1
 distanceFactor = clamp(1.3 - distance/radius, 0.3, 1.3)
```

Warnwert je Sekunde addieren; ohne Bedingung −22/s. Unter 40 normal, 40–79 aufmerksam (Kopf hoch, !-Icon), 80–99 kurze Fluchtvorbereitung (0,2 s), ab 100 bzw. nach Vorbereitung Flucht. Mindestdistanz 0,55 Tiles führt sofort zur Flucht, sofern nicht bereits Sprungtreffer. Sprintgeräusch wird in 60 % des Radius auch ohne Sichtlinie erkannt; Busch reduziert Rate auch dort. Flee: schnellster begehbarer Weg zu Loch/Deckung, max. 6 s, dann despawn; keine Beute direkt neben Spieler neu erzeugen. Mindestens 1,5 s und 12 Tiles Abstand vor Respawn. Kein Spawn im unmittelbaren Sichtfeld des Spielers, außer Tutorial.

## 6.3 Jagdsprung

Basisreichweite 2,5 Tiles, Breite 0,7 Tiles, 120 ms Vorbereitung, 180 ms Sprung, 300 ms Recovery, Kosten 10 Ausdauer. Input-Richtung oder bei Zielkegel ±35° sichtbare Beute leicht anvisieren (max 15° Korrektur, abschaltbar). Treffer, wenn Sprungsegment das Beute-Kollisionsvolumen erreicht, bevor Blockade/Verlassen des Segments. Vögel können nach Fluchtstart nicht mehr gefangen werden. Bei Erfolg sofort visuelles Fangfeedback, kurzer Stopp 60 ms (nur Kamera/Animation, Simtick läuft), kein Blut. Beute landet automatisch im Trageinventar sofern Platz; sonst liegt sie am Fangort. Treffer und Fangereignis atomar, XP einmal pro ID. Verfehlen kostet Ausdauer und erzeugt Geräusch.

## 6.4 Beutearten (8)

| ID | Art | Portionen | Radius Tiles | Flucht Tiles/s | Habitat | Aktivität |
|---|---|---:|---:|---:|---|---|
| mouse | Maus | 1 | 4,0 | 4,2 | Sand, Oak, Pine | alle Tageszeiten |
| vole | Wühlmaus | 1 | 3,5 | 4,0 | Oak, Creek, Wind | Tag |
| squirrel | Eichhörnchen | 2 | 5,0 | 5,5 | Oak, Pine | Tag |
| thrush | Drossel | 2 | 5,5 | 5,5 / Flug | Oak, Creek | Morgen/Abend |
| sparrow | Spatz | 1 | 5,0 | 5,5 / Flug | Sand, Oak, Wind | Tag |
| rabbit | Kaninchen | 3 | 6,5 | 7,0 | Wind (eigene Seite), Oak | Morgen/Abend |
| frog | Frosch | 1 | 3,0 | 3,5 | Creek, River, Shadow | Regen/Abend |
| shrew | Spitzmaus | 1 | 3,5 | 4,5 | Pine, Shadow, Sand | alle Tageszeiten |

Aktivitätsfenster: Morgen 05–10, Tag 06–20, Abend 16–23; „Regen/Abend“ entweder Bedingung. Blattleere: Kaninchen, Drossel und Spatz Spawngewicht halbiert; Frösche nicht in Schnee, an Wintertagen ohne Schnee Gewicht halbiert. Maus/Wühlmaus bleiben verfügbar. Mindestens 2 spawnfähige Beutearten pro Jagdzone bei Tag in allen Saisons, ausgenommen River/Shadow (dort Mindestfallback Spitzmaus). Fremdes Territorium ist keine legale Jagdzone.

## 6.5 Beutebestand und Spawn

Cap gleichzeitig pro Zone: Sand 5, Oak 12, Creek 8, River 5, Wind 7, Pine 8, Shadow 5; Camp/Clearing 0. Beim ersten Betreten 70 % Cap (aufgerundet); aktiver Spawnversuch alle 12 realen Simsekunden, Erfolgswahrscheinlichkeit 0,7 × Saison × Wetter × lokale Population, gedeckelt 0–1. Habitatgewichte je Zone gleichmäßig unter verfügbaren Arten, Maus Gewicht 2,0. Fänge und NPC-Jagd reduzieren lokale Population in `population[zone]` (Start 1,0, −0,035 pro Spielerfang, −0,015 pro NPC-Beuteportion, min 0,35); täglich 06:00 +0,25 bis max 1,0. Zone mit geringer Population weniger Spawn, nicht leer. Unbeobachtete Zonen aktualisieren Population bei NPC-Ereignissen und Tageswechsel; beim Betreten fehlende Slots auf 50 % Cap auffüllen, mit 90 s pro Zone Cooldown gegen Door-Spam. Persistente IDs für bestehende Beute; Zeit und RNG werden gespeichert. Tutorial benutzt separate geskriptete Beute, die normalen Caps nicht beeinflusst.

## 6.6 Trageinventar

4 Beutestücke, keine Ausrüstung; separate 3 Kräuter-Slots (je 1 Bündel). Beutestück besitzt ID, Art, `remainingPortions`, Fangzeit, Verderbzeit. Portionen sind Integer; ein Kaninchen zählt als 1 Trageplatz, 3 Portionen. I öffnet Panel, je Eintrag „Fressen (1 Portion)“, „Ablegen“, im Lager „Abgeben“. Kontextaktion am Haufen: „Alles ablegen“ (Beute, nicht Kräuter), zusätzlich einzelnes Stück abgeben. Bei Teilverzehr bleibt das Stück bis 0 Portionen erhalten. Abgelegte Beute behält ID, Verderbzeit und Restportionen. UI zeigt z. B. 3/4 Stücke, 6 Portionen. Kräuterabgabe an Heilerin; keine Geldwährung.

## 6.7 Frischbeutehaufen und Tagesökonomie

- Start Tag 1: 20 Portionen in 14 frischen Stücken. Zielwert normal: 24 Portionen (ca. 1,3 Tage Bedarf inklusive Spieler); kritisch ≤6, knapp 7–15, ausreichend 16–23, gut ≥24. Kapazität 40 Portionen; wird beim Abgeben geprüft, volle Stücke priorisiert in Eingangsreihenfolge, Rest bleibt im Inventar. Keine stillschweigende Vernichtung. FIFO/FEFO: älteste zuerst verzehren, dann nach ID.
- NPCs: genau 16 Katzen, jede braucht 1 Portion pro Tag, auch Junge (abstrahierter Verbrauch, Königin versorgt sie). Tag 06:00 Bedarfsliste neu. 12:00: 5 schutzbedürftige (2 Junge, 2 Älteste, Königin) und alle zusätzlich verletzten/kranken Katzen zuerst. 18:00: verbleibende Katzen, einschließlich bisher unversorgter Prioritätskatzen, nach Priorität. Fehlportionen werden pro NPC gezählt. Ein NPC kann max. 1 Portion/Tag aus dem Haufen konsumieren. Am Tagesende nicht versorgte Katzen verlieren 1 Versorgungspunkt (max 3), am versorgten Tag +1 bis 3. Versorgung 0 → schwach, kein Jagdertrag dieser Katze, kein permanenter Tod. Versorgungsschwäche verschlechtert Stimmung und erzeugt Hilfsaufgaben.
- NPC-Jagd: um 09:00 und 16:00 Rückkehr abstrakter Jagdpatrouillen mit 7 + 6 = 13 Portionen normal, verteilt auf 3 Jäger (09:00 4/3, 16:00 6). Saison-Delta insgesamt (+2 / −1 / −3) auf 16:00 addieren. Regen −1 auf 09:00. Schwacher, verletzter, begleitender oder im Setpiece gebundener Jäger liefert 0 seines Anteils. Kandidaten: `birch`, `reed`, `amber`, `fern`, `ash`, `thorn` (6 Krieger); deterministischer Tagesrotation, Reserve kann bei Begleiterwahl vor 08:00/15:00 einspringen; nach Abmarsch Jäger nicht als Begleiter verfügbar. Jagdportionen aus passenden Arten zusammensetzen, in den Haufen bis Kapazität; Überschuss wird nicht erzeugt. Wenn Jagd visuell gezeigt wird, ist sie repräsentativ, nicht doppelt gezählt. NPC-Jagd reduziert Population gleichmäßig in 2 eigenen Jagdzonen nach Rotation. Im Tutorial Sonderwert 9+8 Portionen, solange alle drei Jäger verfügbar.
- Spieler: Hungerdrain ca. 76/Tag (normaler Schlaf 8h); 1 Portion +40 Hunger → meist 2 Portionen. Eigenen Fang essen ist möglich, wenn keine Prioritätskatze unversorgt ist oder Haufen danach noch deren offene Bedarfe deckt. Bei unversorgten Prioritätskatzen und nicht ausreichender Deckung erscheint einmalige Warnung pro Mahlzeit; Spieler kann in Not trotzdem essen, Ruf −3 max 1/Tag. Vor 12:00 zählt deren offene Tagesversorgung. Im Tutorial niemals Rufstrafe bei T03.
- Verderb: Fangtag D → zu Beginn D+2 um 06:00 entfernen, unabhängig vom Besitz; UI zeigt „bis übermorgen“/„verdirbt morgen früh“. Alte Beute blass und Uhr-Icon, keine essbare verdorbene Beute. Tagesrückblick zeigt Verderb. Kein Verbrauch aus nicht vorhandenem Bestand.
- Winterbedarf: NPCs unverändert 16 Portionen/Tag; Spielerhunger steigt nur bei Schnee um 0,5/h. Winterdruck kommt primär aus geringerer Beute. Clanwerte zeigen Prognose der nächsten Tagesmahlzeit, keine scheinexakte Survival-Prognose.

**Rechenbeispiel Normal:** 13 NPC-Portionen + 5 Spielerportionen −16 NPC-Verbrauch −2 Spieler-Verbrauch = 0 Netto vor Verderb. Winter klar: 10 NPC + 8 Spieler −18 = 0. 5 Portionen entsprechen ca. 3–5 Fängen; Winter 8 ca. 4–7 Fänge. Startpuffer und NPC-Jagd erlauben freie Tage. Versorgungsaufgaben entstehen bei Bestand <16 nach 18:00 oder Prognose <7; sie sind Hinweise, keine Verpflichtung. Bei dauerhaft schwachen NPCs wird der Notfallmechanismus aus Kapitel 17 ausgelöst.

---

# 7. Überleben, Verletzungen und Heilung

| Wert | Max | Start | Regeln |
|---|---:|---:|---|
| Gesundheit HP | 100 | 100 | kein permanenter Schaden, 0 → Tod/Checkpoint |
| Ausdauer STA | 100 + 2 pro Kampfstufe über 1 | 100 | Sprint −14/s, Dodge −18, Angriff −8, Jagdsprung −10; Regeneration +18/s nach 0,7 s ohne Verbrauch; normales Gehen erlaubt |
| Hunger | 100 | 90 | wach −4/Spielstunde, schlafend −1,5/h; Schnee wach zusätzlich −0,5/h; Fressen +40 pro Portion |
| Energie | 100 | 100 | wach −5/Spielstunde, Schlaf +13/h; Nickerchen +25 total; unter 20 Ausdauerregeneration ×0,7 |

Alle Werte geklemmt 0–Max. Hunger 30/10 und Energie 20/0 lösen einmal je Schwellübertritt Warnung aus. Hunger 0: HP −2/Spielstunde (diskret je voller Stunde mit Hunger 0), kein sofortiger Tod. Ausdauer 0 beendet Sprint; normal weiterlaufen. Bei Hunger ≥50 und Energie ≥30 passive HP +2 je Spielstunde im sicheren Lager außerhalb Kampf. Wasser trinken am Bach oder im Lager: 2 s Animation, +10 Ausdauer einmal pro 60 s; kein Durstbalken (reduziert Mikromanagement).

## 7.1 Verletzungen

Bei einzelnen Treffern ≥20 Schaden oder HP <35 erstmals im Kampf: `bruised` (−10 % Laufgeschwindigkeit). Bei Fuchs-/Dachsangriff mit ≥25 Schaden: `wounded` (−15 %, überschreibt bruised). Keine Stapelung; Status einmal pro Kampf. Heilerin kann beide Zustände behandeln: Gespräch → Behandlung 3 s, HP +35, Status entfernt; bei HP <25 +50. Kosten keine Währung/Kräuter für kritische Behandlung; Standardbehandlung benötigt 1 Kräutervorrat, bei 0 alternative Ruhebehandlung +20 HP und Status entfernt. Cooldown 2 Spielstunden, aber HP <25 hebt Cooldown auf. Heilerin nachts weckbar bei Verletzung/HP <50. Schlaf im Lager +20 HP, entfernt bruised, nicht wounded. Keine Krankheitssimulation beim Spieler außer beschriebenen Zuständen.

## 7.2 Tod

Bei HP 0 Spiel einfrieren, sanft ausblenden, Text „Dein Weg endet hier nicht.“ → „Letzten Speicherpunkt laden“ (primär), „Zum Hauptmenü“ (sekundär). Kein Strafabzug über Checkpoint hinaus. Tod speichert niemals. Wenn Spieler im Kampf stirbt, werden alle temporären Änderungen seit Checkpoint zurückgesetzt (einschließlich Beute, XP, Clanwerte, Questfortschritt, Zeit und RNG). Keine Wiederbelebung im selben Weltzustand. NPCs können verletzt oder bewusstlos werden, sterben aber in 1.0 nicht permanent. Mehr Details Kapitel 18.

---
# 8. Kampf, Gegner und Gefahren

## 8.1 Kampfprinzip

Echtzeit, kleine Auseinandersetzungen mit 1–3 Feinden, keine Level-/Equipment-Abhängigkeit. Gegner kündigen Angriffe an; Abstand, Ausweichen, Hilfe von Clanmitgliedern und Rückzug sind wirksam. Kein Töten von Katzen durch den Spieler. Ein besiegter Gegner zieht sich zurück, ein Räuber flieht. Kämpfe sollen 15–45 s dauern, größere Setpieces 45–100 s. Der Spieler kann aus fast allen Kämpfen fliehen; keine unsichtbaren Arena-Wände.

| Aktion | Dauer | Wirkung | Ausdauer |
|---|---|---|---:|
| Krallenhieb | 0,14 s Windup + 0,12 s aktiv + 0,26 s Recovery | 14 Schaden + Skillbonus; Reichweite 1,35 Tiles, Kegel ±55°; höchstens 1 Ziel | 8 |
| Ausweichen | 0,30 s | 1,8 Tiles Bewegung; Invulnerabilität 0,05–0,25 s; Cooldown 0,55 s ab Start | 18 |
| Warnen | 1 s | im Gespräch mit Grenzgänger; siehe §9 | 0 |
| Rückzug | freie Bewegung | Aggro endet nach 5 s ohne Sicht und Distanz >8 Tiles oder sicherem Zonenausgang | laufabhängig |

- Trefferprüfung mit Swept Hitbox. Attacken haben eindeutige `attackId`, einmaliger Treffer je Ziel, keine Frame-basierten Mehrfachtreffer. Friendly Fire aus. Attack-/Dodge-Inputs während Recovery maximal 150 ms puffern, nicht stacken. Bewegungsinput während Attacke 40 %, Dodge richtet sich nach Input, sonst vom anvisierten Gegner weg, sonst Blickrichtung. Kein durch Wände Rollen.
- Nach erlittenem Treffer 0,65 s Spieler-I-Frames, sichtbares kurzes Flackern mit optionalem Reduced-Motion-Ersatz. Der erste Treffer bestimmt Schaden/Status; weitere Treffer in diesem Fenster verworfen. Gegner haben 0,25 s I-Frames und 0,10 s Stagger, nicht permanent stun-lockbar.
- Telegraph: deutlich sichtbarer Boden-Kegel/Kreis, Icon und Körperpose; Schaden erst nach Telegraph. Hitstop bei Treffer 45 ms nur Präsentation; optional deaktivierbar. Attacken aus dem Offscreen werden verzögert, bis Spieler Gegner sehen kann oder ein richtungsgebundenes Warnsignal mindestens 0,7 s sichtbar war.
- Kampfzustand beginnt bei Feindaggression oder Sparring, endet 5 s nach letzter Aggro; Begleiter greift nur hostile Ziele an. Gegenstände nicht in Kampfmenüs nutzen, außer Pause. Flucht löscht keine Quest, sofern nicht ausdrücklich als gescheitert definiert.

## 8.2 Gegnerwerte und Verhalten

| Archetyp | HP | Schaden | Windup / Recovery | Tempo | Rückzugsregel |
|---|---:|---:|---|---:|---|
| Sparringspartner | 45 virtuelle HP | 0 real / 10 virtuell | 0,75 / 1,0 s | 3,5 | HP 0 oder 3 Spielertreffer; nie echter Schaden |
| Fremder Grenzgänger | 55 | 10 | 0,65 / 0,8 s | 3,8 | HP ≤12 oder Moral 0 |
| Fremder erfahrener Krieger | 75 | 14 | 0,60 / 0,7 s | 4,0 | HP ≤15 oder Moral 0 |
| Streuner | 65 | 13 | 0,60 / 0,8 s | 4,2 | HP ≤12 |
| Fuchs | 105 | 24 Hieb / 28 Sprung | 0,9 / 1,1 s | 4,6 | HP ≤25; oder 3 saubere Spielerdodges + Begleiterhilfe in M06 |
| Dachs | 145 | 30 Stoß / 32 Flächenangriff | 1,15 / 1,35 s | 2,7 | HP ≤40; alternative Ablenkung in M09 |

Moral der Clankatzen startet 100; je erlittener Treffer −12; bei Verbündetem in Flucht −25; bei Überzahl 2:1 für Spielergruppe einmal −15. Unter 30 Moral Warnruf + defensiver, bei 0 Flucht. Ein Angriffstoken pro Spieler: höchstens ein Feind darf seinen schadenswirksamen Angriff innerhalb eines 0,5-s-Fensters starten; weitere Feinde flankieren. Tiere wechseln `patrol → warn → pursue → telegraph → strike → recover → retreat`. Clankatzen beginnen `talk/warn` und eskalieren erst bei Entscheidung oder Fehlverhalten. Der Fuchs verwendet geraden Sprung mit sichtbarem Streifen (3 Tiles); der Dachs großen frontalen Kegel (2,1 Tiles) und radialen Stoß (2 Tiles), alternierend. Keine Ausrüstung, keine Magie.

## 8.3 Weitere Gefahren

- Tiefes Wasser, Klippen, Zweibeinergebiet und große Hindernisse: nicht begehbar, Silhouette + Kollision. Flacher Bach: Bewegung ×0,65, kein Schaden.
- Dornenstreifen an 4 festen Stellen (Oak, Pine, Shadow, Wind): klar markiert, −5 HP bei Betreten, maximal einmal alle 2 s; es gibt immer Umgehung. Kein Tutorialzwang.
- Fuchsbau in Pine: Warnspuren, Abstand <4 Tiles und kein aktiver Fuchs-Cooldown erzeugen Warnphase; weiter annähern → Verfolgung. Nach Rückzug oder Sieg 2 Spieltage Cooldown.
- Dachs erscheint nur in M09 oder seltenem dynamischem Ereignis nach M09 (höchstens 1 pro 4 Tage), nicht im Lager. Gegner in Quest-Setpieces ersetzen ihre Ambient-Instanzen. Räuber werden nicht als Beute inventarisiert.

---

# 9. Grenzen, Patrouillen und Clans

## 9.1 Grenzsystem

9 feste Markierungsstellen R1–R3, W1–W3, S1–S3. `freshness` 0–100; Start 80, Tutorial-Decay pausiert bis T08. Abbau kontinuierlich 1,5 pro Spielstunde × Wetterfaktor, also 36/Tag bei trockenem Wetter. Schwach <35, kritisch <15. Markierung an Ort (E, 1,2 s Animation, Spieler muss im Radius bleiben) setzt auf 100; durch Gefahr unterbrechbar, Abschluss atomar. XP, Quest und Lob nur bei vorherigem Wert <75, außer erstmaligem Tutorialmarker. Keine XP für Markerspamming. Zweiter Anführer markiert bei NPC-Grenzpatrouillen um 07:00 und 17:00 jeweils 2 schwächste Marker (auf 85) aus unterschiedlichen Sektoren, sofern verfügbar (Anführer ersetzt bei Verletzung, sonst fällt die Runde aus). NPC-Patrouille darf keinen aktiven Tutorial-/Questmarker automatisch erfüllen; trotzdem physischer Zustand aktualisierbar, Aufgabenstatus bleibt spielerbezogen.

Sektorsicherheit = gerundeter Mittelwert der 3 Marker, −15 bei unaufgelöstem Eindringling; Werte clampen. UI zeigt schwächsten Marker und Durchschnitt, nicht nur einen irreführenden Gesamtbalken. Markierungen leuchten nur im Geruchsmodus (3 unterschiedliche Symbole für frisch/schwach/kritisch), interaktives Objekt immer lesbar. Keine territoriale Flächeneroberung. Erfolgreicher Grenzschutz verbessert Sicherheit; der Spieler kann sie nicht dauerhaft auf 100 halten, NPCs übernehmen einen Teil.

## 9.2 Beziehungen zwischen Clans

`relation[clan]` −100…+100, Start FlussClan +10, WindClan +15, SchattenClan −10. Kategorien: freundlich ≥35; neutral −19…34; gespannt −49…−20; feindselig ≤−50. Bei Begegnungen respektvoll warnen und Eindringling verlässt Gebiet +3, Hilfe +6, eigener Angriff ohne Notwehr −8, eigenes unbefugtes Betreten −2 einmal pro Sektor/Tag, unbefugtes Jagen wird durch System verhindert. Defensiver Sieg +0, gescheiterte Verhandlung −3. Die Werte werden bei Ereignisabschluss einmalig angewandt. Große Versammlung friedlich besucht +2 je Clan. Um 06:00 relation bewegt sich täglich um 1 Richtung 0 (nach Ereigniseffekten des Vortags), um dauerhafte Eskalation zu verhindern. Storymodifikatoren separat in Questflags; keine verdeckten Story-Schadensmultiplikatoren.

## 9.3 Eindringlinge

Nach T08 täglich 08:00 und 17:00 prüfen, höchstens ein zufälliger Grenzvorfall aktiv. Pro Check Sektor mit höchstem Risiko (Gleichstand seeded RNG), Wahrscheinlichkeit:

```
risk = clamp(0.08 + 0.006 * (100 - sectorSecurity) + 0.002 * max(0, -relation), 0.08, 0.65)
```

Bei Erfolg 1 Grenzgänger (Risiko <0,4) oder 2 (≥0,4) an erlaubtem Spawnpunkt; Ereignis läuft 6 Spielstunden, kann im Hauptauftrag angeboten werden. Begegnung: zunächst Gespräch, Optionen „Freundlich an die Grenze erinnern“ (bei relation ≥−19 oder Begleiter anwesend: friedlicher Rückzug), „Bestimmt zum Gehen auffordern“ (bei Sicherheit ≥45 oder Überzahl: Rückzug), „Angreifen“ (unnötige Eskalation, wenn Feind noch nicht hostile), „Abstand halten“ (Gespräch verlassen). Bei fehlender Erfolgsbedingung einmalige zweite Warnung mit Chance, alternative Option zu wählen; dann Gegner greift an, wenn Spieler im Radius bleibt. Spieler kann jederzeit gehen. Erfolgreiches Vertreiben oder verhandeln entfernt Ereignis, Quest erhält Ergebnis. Ignoriertes Ereignis: am Ende −10 Frische je Marker dieses Sektors und −2 Beziehung, Gegner verschwinden. Kein automatischer Lagerangriff durch niedriges Rating; M06 ist einziger Lagerangriff.

## 9.4 Spielerpatrouillen

Auftrag vom Zweiten Anführer → Auswahl allein (erst ab Krieger) oder maximal 2 Begleiter → Route auf Weltkarte → Checkpoints besuchen → Markieren/Untersuchen → ggf. Grenzvorfall → Rückkehr und Bericht. Grenzpatrouille: 2–3 Marker; Jagdpatrouille: Zielportionen, Begleiter bringt bei erfolgreicher Jagdhandlung des Spielers einmal pro 30 s 1 zusätzliche Portion (max 2/Patrouille; passendes Beutestück in Begleiterbeutel, Übergabe im Lager). Kräuterpatrouille: 2 Funde; Erkundung: 2 POIs; Notfall: festes Ziel. Routen können in beliebiger Reihenfolge besucht werden, Questfortschritt sichtbar. Begleiter laufen physisch mit, keine automatischen Spieler-Markierungen. Quest abgeschlossen erst bei Bericht, Beute-/Kräuterlieferung am richtigen Objekt wird dabei anerkannt.

Begleiter-KI: gewünschter Abstand 1,4–2,6 Tiles, eigene Navziele, Nachziehen bei >5 Tiles, bei >9 Tiles und außerhalb Sicht/Feindnähe nach 2 s auf legalen Punkt in 3 Tiles Abstand versetzen. Zonentransfer gruppenatomar, keine Trennung im Portal. Beim Schleichen ebenfalls leise (kein eigenständiges Aufscheuchen), hält Position bei Jagdsprung, warnt vor Feinden, greift im Kampf an (8 Schaden alle 1,25 s, Telegraph 0,45 s, Flucht bei eigener HP <20, keine unendliche Heilung). Begleiter max HP 70, außerhalb Kampf kein Schaden, verletzte Rückkehr im Lager (3 Spielstunden Ruhe). Wird Begleiter kampfunfähig, zieht er sich selbst zurück (visuell sicherer Pfad), Quest bleibt lösbar, Heilauftrag möglich. Entlassung jederzeit außerhalb Kampf und Dialog; NPC kehrt zu Routine zurück. Storybegleiter nicht frei entlassbar, aber bei Niederlage über Checkpoint wiederhergestellt.

---

# 10. Clanleben, NPC-KI und Beziehungen

## 10.1 DonnerClan-Besetzung (16 NPCs, zusätzlich Spieler)

Namen sind für das Spiel neu festgelegt; eventuelle zufällige Namensgleichheit mit Buchfiguren stellt keine Identitätsgleichheit dar. Rollen und Persönlichkeit sind stabile Contentdaten. Anrede aus Gender; Dialoge vorzugsweise zweite Person oder Name.

| ID | Name | Rolle | Erscheinung | Persönlichkeit / Storyfunktion |
|---|---|---|---|---|
| leader | Eschenstern | Anführerin | silbergrau, grüne Augen | ruhig, gerecht; Hauptquests, Zeremonien |
| deputy | Eberdorn | Zweiter Anführer | dunkelbraun, bernstein | direkt, pflichtbewusst; Tagesaufträge |
| healer | Salbeiblüte | Heilerin | creme, grün | aufmerksam; Behandlung, Kräuter |
| birch | Birkenfeder | Kriegerin, Mentorin | weiß-grau, blau | geduldig, mutig; Tutorial, persönliche Story |
| reed | Schilfkralle | Krieger | schwarz, gelb | skeptisch, loyal; Grenzschutz |
| amber | Bernsteinlauf | Kriegerin | goldrot, bernstein | lebhaft, gute Jägerin |
| fern | Farnschweif | Krieger | braun getigert, grün | humorvoll, naturkundig |
| ash | Aschensprung | Kriegerin | dunkelgrau, blau | eigenständig, wettbewerbsfreudig |
| thorn | Dornenschatten | Krieger | schwarz-braun, grün | vorsichtig, hilfsbereit |
| apprentice1 | Haselpfote | Schüler | hellbraun, bernstein | neugierig; Mentor: Farnschweif |
| apprentice2 | Regenpfote | Schülerin | grau-weiß, blau | ehrgeizig; Mentorin: Aschensprung |
| queen | Moosherz | Königin | rotbraun, grün | fürsorglich; Kinderstube |
| kit1 | Kieseljunges | Junges | grau gescheckt, blau | verspielt |
| kit2 | Flockenjunges | Junges | weiß, bernstein | schüchtern |
| elder1 | Wurzelohr | Ältester | braun, gelb | erzählt Waldgeschichten |
| elder2 | Lindenpelz | Älteste | beige, grün | schlagfertig; Lagerwissen |

Alle sind in der Clanübersicht mit Rang, Portrait, Beziehung und letztem bekannten Ort sichtbar. Kein NPC ist bloß ein Dialogmenü; alle haben Körper, Kollisionsregeln, Animationen und Tagesroutine. Junge bleiben im Lager außer M04. Spieler kann keine Jungen bekämpfen oder erschrecken. Andere Schüler werden in 1.0 nicht befördert, um zeitliche Kompression und stabile Questrollen zu vereinbaren.

## 10.2 Vertreter anderer Clans (12)

| Clan | Anführer | Zweiter Anführer | Krieger 1 | Krieger 2 | Charakterisierung |
|---|---|---|---|---|---|
| FlussClan | Wellenstern (silber) | Kieselfluss (grau) | Libellenfeder (creme) | Uferfang (braun) | vorsichtig, wasserverbunden |
| WindClan | Ginsterstern (gold) | Heideflug (hellbraun) | Staubschweif (grau) | Himmelslauf (weiß) | schnell, stolz |
| SchattenClan | Rabenstern (schwarz) | Nachtfarn (dunkelgrau) | Sumpfdorn (braun) | Erlenblick (grau) | misstrauisch, nicht grundsätzlich böse |

Alle vier je Clan bei Großer Versammlung sichtbar. Bei Grenzvorfällen die Krieger, Stellvertreter nur in Hauptquests. Keine weiteren benannten Katzen nötig. Streuner `wanderer` = Tau, grauer Kater mit weißer Brust, zurückhaltend; M05/M07. Er bleibt neutral, solange nicht angegriffen, kann nach M07 bei bestimmten Ereignissen auftauchen. Fremde Katzen nutzen dieselben Animations- und KI-Archetypen wie DonnerClan.

## 10.3 Tagesabläufe

Zeitblöcke 06–09, 09–12, 12–16, 16–20, 20–06. Pro Rolle Standardziele und Aufgabenpriorität:

| Rolle | Früh | Vormittag | Nachmittag | Abend | Nacht |
|---|---|---|---|---|---|
| Anführerin | Hochstein | Anführerbau | Lagerlichtung | Hochstein | Bau |
| Zweiter Anführer | Tor/Patrouille | Tor | Lichtung | Tor/Patrouille | Kriegerbau |
| Heilerin | Kräuter | Heilerbau | Heilerbau/Kräuterplatz | Heilerbau | Heilerbau |
| Krieger | Patrouille/Jagd | Jagd oder Lager | Training/Lager | Jagd oder Lager | Kriegerbau |
| Schüler | Schülerbau | Training mit Mentor | Lagerhilfe | Gespräch | Schülerbau |
| Königin/Junge | Kinderstube | Lichtung | Kinderstube | Kinderstube | Kinderstube |
| Älteste | Ältestenbau | Sonnenplatz | Sonnenplatz | Ältestenbau | Ältestenbau |

FSM `routine / traveling / working / resting / talking / following / fighting / recovering / scripted`. Priorität: Todes-/Pausezustand > Storybindung > Kampf > Heilung > Begleitung > Gespräch > Pflicht > Routine. Ein NPC kann nur eine aktive Bindung gleichzeitig haben. Wichtige Questgeber sind an bekannten Standorten garantiert erreichbar: Anführerin im Lager; Zweiter Anführer kann bei aktivem Abgabeauftrag an Tor gerufen werden; Mentorin im Tutorial per Marker auffindbar und bei verpasstem Termin wartet sie. Wenn Questgeber außerhalb Szene ist, UI zeigt Zielort und Route; alternativ Lager-Rufpunkt (max 5 real s bis Ankunft, nur außerhalb Kampf). Kein Quest-Softlock durch NPC-Routinen.

NPC-Pathfinding: A* auf Tile-Navgrid mit diagonalem Corner-Cutting-Verbot; Pfad-Update bei Zielwechsel oder Blockade >0,5 s; max alle 0,5 s/NPC, Warteschlange. Lager-NPCs wechseln innerhalb Zielbereichen zwischen 2–4 Wegpunkten, gelegentlich drehen, gähnen, Fell putzen, miteinander sprechen (Icon). NPCs außerhalb aktiver Zone abstrakt mit Status/ETA; beim Betreten konsistente Spawnposition oder Zielpunkt, kein sichtbares Pop-in. Quest- und Begleiterzustände persistent. Inaktives Gebiet simuliert keine per-frame-Bewegung.

## 10.4 Beziehungen, Gespräche, Erinnerungen

Beziehung je DonnerClan-NPC 0–100, Start 20 (Mentorin 35, Anführerin 25, Heilerin 25). Stufen 0–19 distanziert; 20–39 bekannt; 40–69 Freund; 70–100 enger Freund. Erster sinnvoller Gesprächsaustausch/Tag +1, persönliche Hilfe +4, gemeinsame erfolgreiche Patrouille +3, verletzten NPC unterstützen +5, direkte respektlose Dialogwahl −2. Max positive Summe je NPC/Tag 8, keine passive Abnahme. Wiederholte Gesprächsauswahl am selben Tag nur Flavortext. Beziehung <10 sperrt nur freiwillige Begleitung, keine Story- oder Heilinteraktion.

Begleiter freigeschaltet: ab Krieger Birkenfeder und Bernsteinlauf bei Beziehung ≥20, weitere Krieger bei Ruf ≥30 und Beziehung ≥30. Pro NPC 1 freiwillige Begleitung/Tag. Pflichtpatrouillen-Begleiter werden unabhängig davon zugewiesen.

Erinnerungen: Ringbuffer letzte 12 relevante Einträge pro NPC (Tag, Event-ID, Ergebnis, Intensität); persistente Meilensteinflags (Kriegerzeremonie, erster Fang, erste Rettung, Storyentscheidungen). Dialogresolver priorisiert: aktuelles Storygespräch > akuter Bedarf > Erinnerung max 3 Tage alt > Stufe/Saison/Tageszeit > Standard. Kein LLM zur Laufzeit. 2–4 Antwortoptionen nur bei Entscheidung; Alltagstexte kurz. Pro NPC mindestens 4 einzigartige Standardzeilen, 2 Bedarfsreaktionen, 2 Saisonsätze, 1 Beziehungszeile je erreichter Stufe; 4 fremde Vertreter pro Clan je 2 Standardzeilen und 2 Grenz-/Versammlungszeilen pro Clan. Contentpaket muss bei Build statisch auf vollständige Textschlüssel geprüft werden.

## 10.5 Persönliche Geschichten

Sechs Miniquests, ab Ruf 55 und Beziehung ≥40 zum jeweiligen NPC; einmal pro Save, keine Frist. Auslöser Gespräch; Belohnung +5 Beziehung zusätzlich zur gedeckelten Tageshilfe (einmaliger Meilenstein), Chronikeintrag, 1 Portrait-Illustration/Standbild aus Spielassets.

| ID | NPC | Aufgabe / Auflösung |
|---|---|---|
| P01 | Birkenfeder | gemeinsam zum ersten Trainingsplatz; von der Ausbildung erzählen, 1 Beute fangen; Erinnerung teilen |
| P02 | Bernsteinlauf | Jagdwettbewerb: zusammen 5 Portionen sammeln; kein Verlieren, persönliche Bestleistung |
| P03 | Schilfkralle | an zwei Schatten-Grenzmarkern ungewöhnlichen Geruch prüfen; Dialog über Misstrauen, kein Kampfzwang |
| P04 | Salbeiblüte | drei verschiedene Kräuter finden; Erinnerung an alte Heilertradition |
| P05 | Haselpfote | beim Trainingsplatz drei vereinfachte Demonstrationen (Schleichen, Sprung, Ausweichen); Mentor stimmt zu |
| P06 | Wurzelohr | alten Eichenstumpf und Farnbach besuchen; mit dem Fund einer Feder zurückkehren |

---

# 11. Aufgaben und Ereignisse

## 11.1 Questmodell

Questdefinition (data-driven) enthält ID, Typ, Titel, Voraussetzungen, Trigger, Schritte, Objective-IDs, Zielmenge, Filter, sichtbare Hinweise, Erfolgs-/Fehlereffekte und Dialogschlüssel. Laufzeitstatus `locked / available / active / ready / completed / failed / expired`; optionale Quests können wiederkehrende Instanzen haben. Hauptquests niemals dauerhaft failed; Zustand `active` mit wiederholbarem Schritt nach Rückschlag oder `available` nach Rückkehr. Objective-Events werden per Event-ID idempotent verarbeitet (z. B. `preyDeposited(itemId, portions)`, `markerRefreshed(markerId, before, after)`, `npcTalked`, `zoneEntered`, `enemyRetreated`, `choiceMade`). Bei beendeter Quest nicht weiter zählen. Kein Fortschritt nur durch Öffnen des Questpanels. Jede Aufgabe enthält mindestens einen physischen Spielakt außer reine Zeremonien/Abschlussdialoge. Das Kapitel ist die Mindestdefinition; Dialogue-/Quest-Daten werden aus den Tabellen vollständig implementiert.

## 11.2 Tägliche Auftragserstellung

Jeden Morgen nach Tutorial wird ein Haupt-Tagesauftrag vom Zweiten Anführer angeboten, Anführerin bietet Story; 2 optionale aus Heilerin, Kriegern und Lagerbewohnern. Gewichtung: Versorgung knapp → Jagdauftrag Gewicht 5; Marker <35 → Grenzauftrag Gewicht 5; Eindringling aktiv → Verteidigung Gewicht 8; verletzte Katze → Hilfsauftrag Gewicht 4; sonst alle passenden 1. Identische Kategorie nicht >2 Tage hintereinander, außer akutem Bedarf. Primärer und optionaler Auftrag dürfen nicht exakt dasselbe Ziel beanspruchen; gleiche Handlung kann für Hauptquest und Tagesauftrag zählen, wenn beide ausdrücklich denselben Zustand benötigen (keine doppelte physische Belohnung). Abgabefrist 05:59 vor Tageswechsel, Questbanner zeigt verbleibende Zeit. Am nächsten Tag neue Instanz. Nicht angenommene Angebote ohne Strafe weg. Tagesaufgaben können jederzeit angenommen werden, wenn verbleibendes Zeitfenster reicht (bei Patrouille mindestens 3 Spielstunden). Aufgabe nie unerfüllbar durch fehlendes Habitat/Spawn; bei Bedarf deterministischer Questspawn im zulässigen Bereich, nicht direkt im Sichtfeld.

## 11.3 Wiederholbare Aufgaben (12 Templates)

| ID | Titel / Geber | Ziel / Bedingung | Abschluss |
|---|---|---|---|
| D01 | Beute für den Clan / deputy | 5 neu gelieferte Portionen; Winter 6 | deputy |
| D02 | Jagdpatrouille / deputy | mit 1 Begleiter 4 Portionen liefern; beide Zonen besuchen | deputy |
| D03 | Grenzrunde / deputy | 3 Marker eines Sektors markieren (Auftragsmarker zählen auch wenn frisch, keine XP bei ≥75) | deputy |
| D04 | Fremder Geruch / deputy | aktiven Eindringling untersuchen und friedlich/defensiv vertreiben | deputy |
| D05 | Lagerwache / deputy | 2 Wegpunkte am Camp-Eingang, je 2 s beobachten | deputy |
| D06 | Kräuter für Salbeiblüte / healer | 2 benötigte Bündel abgeben | healer |
| D07 | Hilfe für die Ältesten / elder1/2 | 1 Portion direkt aus eigenem Inventar liefern; zählt als Tagesbedarf oder, wenn schon versorgt, auf Haufen | elder |
| D08 | Frisches Nest / queen | 2 Moosbündel (separates Questobjekt) sammeln, in Kinderstube ablegen | queen |
| D09 | Trainingspartner / apprentice2 | Sparring 3 Treffer, mindestens 1 Dodge; bis Tagesfrist wiederholbar | apprentice2 |
| D10 | Erkundung / fern | 2 angegebene POIs besuchen und jeweils 1 s Geruch nutzen | fern |
| D11 | Verwundeter Gefährte / healer | verletzten NPC finden, eskortieren (oder im Lager melden) | healer |
| D12 | Die beste Jagdzeit / amber | 2 unterschiedliche Beutearten fangen und insgesamt ≥3 Portionen liefern | amber |

D01–D05 sind primäre Templates, D06–D12 optional. D04/D11 nur bei passendem Event; D02 nur mit verfügbarem Krieger. D07 direkte Versorgung darf nicht zusätzlich durch automatischen NPC-Verzehr zählen. Questobjekte sind vom Beute-/Kräuterinventar getrennt, maximal 8 aktive Einträge, bei Questende entfernt. D09 virtueller Kampf ohne HP-Schaden. Belohnung Ruf/Beziehung gemäß §4/§10, keine frei erfundenen Items oder Währungen.

## 11.4 Dynamische Ereignisse (12 Templates)

Auslöserprüfung 08:00/14:00/17:00, höchstens 1 nicht-story Ereignis gleichzeitig zusätzlich zum Grenzvorfall; tägliches Maximum 2 Starts, jedes Template min. 3 Tage Cooldown, Räuber 4. Ereignis-ID und Zone beim Start gespeichert. Wenn Bedingungen nicht passen, kein erzwungenes Event. Startchance bei mindestens einem gültigen Template je Check 0,35; gewichtete Auswahl nach Priorität (akut=3, normal=1). Kein Start während Tutorial oder unmittelbar während eines aktiven Story-Setpieces. Ereignisse kündigen sich per Geruch, Dialog, Ton oder Questhinweis an und können ignoriert werden. Kein Neustart derselben Instanz durch Zonenwechsel.

| ID | Ereignis | Voraussetzung / Ablauf | Ergebnis / Frist |
|---|---|---|---|
| E01 | Frischer Fremdgeruch | Grenzvorfall nach §9, eigenständiger Scheduler | Verhandlung/Kampf; 6h; nicht Teil der allgemeinen Event-Cap |
| E02 | Verlorene Beute | Haufen knapp, Duft zu abgelegtem Stück (2 Portionen) in Oak | holen → Inventar; 5h, sonst verderbt das Queststück |
| E03 | Schüler vermisst | Haselpfote außerhalb Camp in Sand; Spur verfolgen, begleiten | +4 Beziehung; 5h, NPC kehrt selbst heim, kein Tod |
| E04 | Verletzter Krieger | Jäger in eigener Zone mit bruised, D11 möglich | eskortieren; 6h, danach kehrt NPC selbst verletzt zurück |
| E05 | Fuchsspur | Pine, Cooldown frei | untersuchen, warnen oder vertreiben; 5h; ignoriert kein Camp-Angriff |
| E06 | Dachs im Unterholz | M09 abgeschlossen, Pine/Shadow eigene Seite | vertreiben oder weglocken; 6h, bei Ignorieren lokale Population −0,1 |
| E07 | Reiche Jagd | Blattfrische/Blattgrüne, Oak oder Wind | 2 zusätzliche spawnbare Beutetiere bis 18:00; kein automatischer Ertrag |
| E08 | Starker Regen | Regen, schwacher Marker | 2 Marker verlieren einmalig 12 Frische, reparierbar; 4h Hinweis |
| E09 | Kräuterbedarf | Kräutervorrat ≤2 | markierte Pflanzengruppe in Creek/Pine; 6h, Vorrat bleibt bei Ignorieren unverändert |
| E10 | Freundlicher Besucher | relation eines Clans ≥20, Grenze | 1 Gespräch/Informationsaustausch, +3 Clanbeziehung; 4h |
| E11 | Streit im Lager | zwei verfügbare Krieger, Versorgung knapp oder seeded | zuhören, vermitteln oder gehen; Erfolg +2 je NPC, kein negatives Zwangsergebnis; 4h |
| E12 | Feder am Bach | klares Wetter, Creek, Tag | optionaler Erinnerungsfund für Chronik, +2 Waldkunde-XP einmal/Tag; 6h |

Wenn ein Ereignis einen Quest-NPC bindet, wird es bei Storybeginn suspendiert und nach Ende fortgesetzt (Frist pausiert), oder nach explicit `cancelSafe` ohne negative Folgen aufgelöst. Keine Ereignis-Kaskade, die Spieler handlungsunfähig macht.

---

# 12. Tutorial (vollständig)

## 12.1 Struktur und Leitplanken

Der Spieler beginnt nach Charaktererstellung im Lager am Morgen seiner Schülerernennung. T01–T03 Tag 1, T04–T06 Tag 2, T07–T08 Tag 3. Tage sind Mindest-/Zieltage, keine harte Deadline; Verzögerung verschiebt den Rest, bei Abschluss startet Tagzählung der Kampagne erst mit dem nächsten Morgen (Weltkalender bleibt realer Spielkalender). **Implementierungsvereinfachung:** während Tutorial Tageswechsel nur durch expliziten Schlaf an Tagesabschluss T03/T06/T08. Uhr stoppt an 20:00, bis Pflichtaufgaben abgeschlossen sind; kein dauerhaftes Verhungern, Hunger min. 20 und HP min. 1 außerhalb explizit geplanter virtueller Kämpfe. Fuchs-/Dachs-Ambientspawns sind während des Tutorials deaktiviert. UI zeigt „Deine Ausbildung wartet auf dich“ statt falscher Uhrfortschritte. Tutorial-Beute ist fangbar, respawnt nach Fehler unbegrenzt; Marker verfallen nicht. Aufgaben können jederzeit wiederholt werden. Nach T08 enden sämtliche Tutorial-Hilfen automatisch.

| ID | Abschnitt | Ablauf und exakt prüfbares Ziel | Abschluss/Checkpoint |
|---|---|---|---|
| T01 | Deine Schülerernennung | 4 s Bewegung, mit Eschenstern sprechen, Schülername bestätigen (bereits erstellt), Birkenfeder zugewiesen; 3 Lager-POIs (Haufen, Heilerbau, Schülerbau) besuchen | Birkenfeder sprechen, Save |
| T02 | Die erste Jagd | Birkenfeder zur Sandkuhle begleiten; Geruch 1× aktivieren; 2 s schleichen; Maus fangen (Tutorialmaus, große Telegraphen); zweite Maus optional | Birkenfeder; Save nach erster erfolgreicher Jagd |
| T03 | Für den Clan | zurück ins Lager; mindestens 1 Portion abgeben; Schutzbedürftigen über Gespräch Futter anbieten (aus Haufen, zählt als NPC-Tagesbedarf falls offen); selbst 1 Portion fressen; Wasser optional | Birkenfeder, schlafen → Tag 2 Save |
| T04 | Das Kriegergesetz | Birkenfeder folgt; Wind-Grenze erreichen; 2 Marker erneuern; fremden Geruch untersuchen; Dialog mit Himmelslauf, 1 friedliche Warnung wählen (Mentorin hilft) | zurück zum Lager, Bericht, Save |
| T05 | Krallen und Mut | Sandkuhle mit Mentorin; virtuelle Trainingsziele: 3 Angriffe treffen, 1 sauberer Dodge, 1 Rückzug auf Markierung. Bei virtueller Niederlage erneut üben, realer HP unverändert | Mentorin sprechen, Save |
| T06 | Ein Clan hält zusammen | Salbeiblüte im Lager, Ringelblume in Creek finden, abgeben; kleines verlorenes Nestmaterial (Moos) zu Moosherz bringen; ein Satz über Schutz der Jungen | Birkenfeder, schlafen → Tag 3 Save |
| T07 | Deine Prüfung | selbstständig Oak besuchen, 3 Portionen frisch fangen und abgeben, 2 vorgegebene Marker erneuern (Wind), 1 virtueller Sparringskampf (3 Treffer/1 Dodge). Reihenfolge frei. Dann Eschenstern Bericht, 3 Namensvorschläge, Kriegerzeremonie | Rang = warrior, Kriegername dauerhaft, Save |
| T08 | Die erste Nacht als Krieger | ab 20:00 am Lager-Wachpunkt Nachtwache starten; 30 reale Sekunden visuelle Zeitraffer-Sequenz (20:00–06:00, Lager bleibt sicher, kein Hunger-/Energieverlust unter 40/30); drei kurze Beobachtungen wählen (Sterne, Wald, Clan); Sonnenaufgang, Mentorin begrüßt | +10 Ruf, Endzustand Tutorial, HP ≥75, Hunger ≥60, Energie 100, frische Versorgung min 18 (falls darunter, einmaliger sichtbar deklarierter Tutorial-Zuschuss durch NPC-Jagd), automatischer Save Tag 4 |

T02-Maus spawnt 5 Tiles entfernt, läuft auf festem 6-Tile-Pfad, Warnrate ×0,6, danach normale Fanglogik. Bei 3 Fehlversuchen zeigt Mentorin Richtung/Distanz und alternative Einstellung „Jagd-Hilfe“, keine automatische Vollendung. T04 friedliche Lösung immer möglich; Kampfoption deaktiviert mit Erklärung „Birkenfeder zeigt dir heute, wie man Streit vermeidet.“ T05 zeigt Telegraphen einzeln, Feind wartet auf Spielerinput. T07 normale Regeln der Jagd, aber mindestens eine garantierte Maus und Wühlmaus im Eichenwald, Questrespawn nach Flucht/Fang bis Ziel erreicht. Sparring kann beliebig neu gestartet werden. T08 kann nicht durch normalen Schlaf übersprungen werden, „Nachtwache beginnen“ ist klare primäre Aktion. Wenn Nutzer nach Zeremonie ins Menü geht, Save lädt exakt vor Nachtwache mit Kriegerstatus.

## 12.2 Dialoge (kanonische Starttexte, eigene Formulierung)

- Eschenstern T01: „Heute beginnt dein Weg als Schüler des DonnerClans. Von nun an trägst du den Namen {apprenticeName}. Birkenfeder wird dich begleiten und dir zeigen, was unser Clan von einer Kriegerkatze erwartet.“
- Birkenfeder: „Komm. Bevor du den Wald kennenlernst, sollst du wissen, wo dein Zuhause ist.“
- T02: „Spüre den Wind. Wenn die Maus deinen Geruch wahrnimmt, ist sie fort, bevor du springen kannst. Bleib tief und nähere dich langsam.“
- T03: „Unsere Jungen und Ältesten brauchen uns. Wir legen zuerst Beute für den Clan ab. Danach darfst auch du fressen.“
- T04: „Eine Grenze ist kein Grund für einen Kampf. Aber sie zeigt, welchen Teil des Waldes wir schützen.“
- T05: „Achte auf meine Schultern. Wenn ich zum Schlag ansetze, weiche aus. Du musst nicht jeden Kampf mit einem Angriff beginnen.“
- T06: Salbeiblüte: „Nicht jede Wunde entsteht in einem Kampf. Wer den Wald kennt, kann seinen Gefährten auch auf andere Weise helfen.“
- T07: Eschenstern: „Du hast gezeigt, dass du jagen, dich verteidigen und für deine Gefährten sorgen kannst. Welcher Name soll dich an deinen Weg erinnern?“ Nach Wahl: „Von heute an kennen wir dich als {warriorName}. Der DonnerClan vertraut darauf, dass du mit Mut und Mitgefühl handelst.“
- T08 Birkenfeder: „Deine erste Nachtwache ist vorbei. Von jetzt an gehst du als Krieger deinen eigenen Weg. Aber ich bin immer noch da, wenn du mich brauchst.“

Zeremonien: 5–10 Lager-NPCs sammeln sich am Hochstein, kurze Kamerafahrt (überspringbar), Name und neue Rang-Ikone, leises Jubel-/Miau-Audio. Kein Originalzitat aus Büchern. Die Namen der Spieler werden immer als Text gerendert.

---
# 13. Kampagne und Endlosmodus

## 13.1 Geschichte: Der Wald aus dem Gleichgewicht

Die vier Clans leben in einer fragilen Ruhe. Während der Blattgrüne verschwinden plötzlich Beutetiere aus einem Teil des Waldes. Fremde Gerüche an der Grenze führen zu Verdächtigungen. Der Spieler erfährt, dass ein Streuner vor einem Fuchs geflohen ist und die Tiere durch die gestörten Jagdgebiete ausweichen. Ein Teil der fremden Katzen sucht tatsächlich unerlaubt Futter; nicht jede Spur gehört ihnen. Der Spieler muss schützen, beobachten und zwischen Gerüchten und Beweisen unterscheiden. In der Blattleere wird die gemeinsame Not deutlich. Die Geschichte endet mit einer Entscheidung, wie DonnerClan mit den Nachbarn umgehen soll, und einer Anerkennung des eigenen Weges als Krieger.

Die Handlung benötigt keine Kenntnis der Romane. Keine kanonische Katze oder Prophezeiung löst Probleme für den Spieler. Keine Entscheidung macht die Kampagne unabschließbar.

## 13.2 Hauptquest-Tabelle (11 Quests)

Freischaltung: alle vorherigen Hauptquests abgeschlossen UND Mindesttag erreicht; danach jederzeit verfügbar. Der folgende Zieltag ist Orientierung, keine Frist. Die Storygeberin ist immer Eschenstern; Eberdorn, Heilerin und andere NPCs können Zwischenziele sein. Ein Story-Setpiece reserviert NPCs und Spawnpunkte erst bei Beginn des jeweiligen aktiven Schritts. Hauptquests sind nicht durch Tagesauftrags-Caps beschränkt, können unterbrochen werden und haben keine allgemeine Zeitbegrenzung. Beim Abschluss immer Rückmeldung an Eschenstern (außer M11 Abschlusszeremonie). Alle quests geben +5 Ruf, einmalig. Alle scripted Items sind separate Questobjekte.

| ID | Mindesttag / Zieltag | Titel | Schritte und Spielziele | Abschlussfolgen |
|---|---|---|---|---|
| M01 | 4 / 4 | Der erste eigene Tag | Eberdorn sprechen; selbst einen von Jagd (4 Portionen), Grenze (3 Marker) oder Hilfe (2 Kräuter) wählen; erfüllen; Bericht | erste eigene Entscheidung in Chronik, gewählter Schwerpunkt-Flag |
| M02 | 6 / 7 | Spuren im Wald | Oak: zwei Spuren mit Geruch untersuchen (Fuchs, fremde Katze), Pine: dritten Fund (zerstörter Bau) prüfen; Salbeiblüte und Eschenstern berichten | `cluesFound`; kein Gegner nötig |
| M03 | 10 / 10 | Unter vier Eichen | Eschenstern am Abend begleiten oder am Baumgeviert treffen; mit je einem Vertreter der anderen drei Clans reden; Bericht nach friedlicher Versammlung | `gatheringWitnessed`, Hinweis Tau; regulärer Besuch +2/Clan nur einmal |
| M04 | 12 / 13 | Kleiner Ausreißer | Kieseljunges hat Lager verlassen; Moosherz fragen, Spur in Sand folgen, Junges beruhigen (beliebige freundliche Wahl), gemeinsam zum Lager | `kitRescued`, +4 zu Moosherz; kein Zeitdruck und kein Kampf mit Jungem |
| M05 | 15 / 16 | Ein Fremder zwischen den Bäumen | Tau in Pine finden; Gespräch: zuhören oder skeptisch befragen; 2 frische Portionen für ihn liefern ODER sicheren Fluchtweg an 2 Wegpunkten freimachen; er berichtet vom Fuchs | `wandererHelped`; Hilfeart in Chronik; Tau bleibt neutral |
| M06 | 18 / 19 | Gefahr am Lagertor | Fuchswarnung; Eberdorn beim Tor treffen; 2 Junge in Kinderstube sichern (Interaktion an jeweils 1 Wegpunkt), Fuchs am äußeren Vorplatz mit Birkenfeder und Schilfkralle abwehren: HP-Schwelle oder 3 saubere Dodges mit aktiver Begleiterhilfe; Bericht | Camp wieder sicher; Birkenfeder bruised (Heilung nach 3h oder freiwilliger Besuch), `foxRepelled` |
| M07 | 21 / 23 | Gerüchte und Wahrheit | drei Clanspuren an je einem Grenzmarker prüfen; Tau an der Kiefernlichtung treffen; Beweise zusammenführen (3 Optionen, falsche Wahl erklärt Hinweis und erlaubt erneut); Eschenstern informieren | `truthKnown`; Verdächtigung endet, eigene Clanbeziehungen unverändert |
| M08 | 26 / 28 | Der zerbrochene Frieden | FlussClan-Zweiter und WindClan-Zweiter streiten auf neutralem Ufer-Wegpunkt (Clearing); mit beiden sprechen; Wahl: vermitteln (mindestens einen eigenen Beweis nennen) oder Schutzpatrouille mit 2 Markern; defensive Abwehr von 1 unbeteiligtem Eindringling nur bei Patrouillenwahl | Vermittlung +6 zu River/Wind; Patrouille +20 auf zwei Questmarker bis max 100; Flag `peaceApproach` |
| M09 | 31 / 32 | Im Schatten des Dachses | drei Spuren in Pine/Shadow untersuchen; Dachs mit Farnschweif begegnen: Option A Kampf bis Rückzugsschwelle; Option B Dachs an 3 markierte Wegpunkte locken, Begleiter lenkt ab, Dachs verlässt Jagdgebiet; zum Lager | `badgerRemoved`; Population in Pine +0,15 bis max 1 |
| M10 | 35 / 37 | Beute für die Blattleere | Haufen seit Queststart mindestens einmal bei 16 Portionen oder mehr UND seit Queststart 8 eigene Portionen geliefert (nicht am selben Tag nötig); zwei schwache oder markierte Grenzstellen erneuern; Heilerin 2 Kräuter bringen; mit Eschenstern Versammlungsposition vorbereiten | `winterReady`; zusätzliche Abschlusschronik zur Versorgung |
| M11 | 40 / 40+ | Was einen Krieger ausmacht | zur nächsten Großen Versammlung oder Story-Sondersitzung am Baumgeviert; mit Tau zuvor optional sprechen; Eschenstern Rat geben: „Gemeinsam durch die Blattleere“ (drei Clanwerte +10) oder „Die eigenen Grenzen zuerst“ (alle eigenen Marker min 85); zurück zum Hochstein, persönliche Ehrung | Kampagne abgeschlossen, Chronik-Zusammenfassung, Endlosmodus ab sofort |

## 13.3 Setpieces, Dialoge und Verpassbarkeit

- M03/M11: Wenn reguläre Versammlung verpasst oder beim Erreichen des Questschritts bereits vergangen, wird ab dem folgenden Abend ein klar angekündigtes Storytreffen angeboten (22:00; nur Quest-NPCs, keine zusätzliche reguläre Clanbeziehungsbelohnung). Maximal 1 Spieltag Wartezeit. Alternativ nach Gespräch „Bis zum Treffen ruhen“ am Lager. Beim verspäteten Eintreffen kann die Story erneut beginnen. Kein Kampf im Baumgeviert während regulärer Versammlung oder Storytreffen.
- M06: Beginnt ausschließlich nach Zustimmung des Spielers am Tor. Vor Start Warnung und Checkpoint. Gefährdete Vorzone am Camp-Tor eindeutig umrandet; der Lagerkern bleibt sicher. Jüngere NPCs und Älteste haben keine Schadenshitbox. Beim Rückzug ins Lager übernimmt die Wache, Begegnung kann mit voller Gegner-HP erneut gestartet werden; keine verlorenen NPCs. M06 ersetzt alle anderen Camp-Ereignisse. 3 Dodges müssen echte, ohne I-Frame bereits schadenstiftende Angriffe innerhalb des Invulnerabilitätsfensters abwehren; Telemetrie lokal zählt sie exakt. Bei Kampffokus der Begleiter ist Fuchs-Rückzug auch ohne Spielerhit möglich. Mindestens 1 Begleiter bleibt kampffähig für die Dodge-Lösung.
- M08: Das neutrale Gespräch wird nicht durch RNG zu Gewalt. Der defensive Eindringling im Alternativzweig spawnt erst nach Gespräch an eigener Wind-Grenze. Er verwendet normale Gegnerwerte und zählt nicht als Angriff auf Waffenstillstand.
- M09: Beim Ablenkungsweg ist jeder Lockpunkt 4–7 Tiles vom nächsten entfernt, ein legaler Pfad zwischen ihnen. Fortschritt, wenn Spieler am Punkt und Dachs ≤5 Tiles entfernt; Dachs hat verlängerten Telegraph von 1,4 s, damit die Alternative auch ohne hohe Kampfstufe möglich ist. Bei Abbruch bleibt die Quest auf demselben Schritt; das Setpiece startet bei erneutem Interagieren neu (bereits erworbene XP dieses Setpieces nicht erneut).
- M10: Bei Notfallversorgung ist die Spielerlieferungsbedingung weiter nötig. Queststep führt keine künstliche Zusatz-NPC-Mahlzeit ein. Der 16-Portionen-Meilenstein wird unabhängig von den 8 eigenen Lieferportionen gespeichert; spätere Mahlzeiten machen ihn nicht rückgängig. Beide Bedingungen müssen vor Abschluss erfüllt sein.
- M11: Entscheidung erst nach Zusammenfassung der bisherigen Aktionen. Beide Lösungen sind gültig; keine moralische Punktezahl. Finale Textzeilen enthalten Name, erste Mentorin, Lieblingsfertigkeit, Anzahl geretteter/unterstützter Katzen, häufigste Patrouillenart. Keine Behauptung über nicht gespeicherte Taten.

## 13.4 Große Versammlung (wiederkehrend)

Bei Vollmond kommen alle vier Vertreter jedes fremden Clans, die DonnerClan-Anführerin, Eberdorn und bis zu 3 verfügbare DonnerClan-Katzen in Clearing zusammen. 22:00 Eröffnung, 22:00–23:00 frei sprechen, 23:00 optional kurze Bekanntmachung, bis 01:00 freier Rückweg. Der Spieler kann jederzeit gehen. Einmal pro Versammlung durch Teilnahme am Eröffnungsdialog +2 je Clan; kein Rufmalus beim Fernbleiben. Gerüchte werden aus tatsächlichen Clanzuständen gebildet (Sicherheit, Versorgungszustand, letzter Vorfall) und durch mindestens 2 saisonale Sätze ergänzt. Außerhalb des Vollmonds normaler neutraler Ort ohne Jagd. Waffenruhe mechanisch erzwungen (Angriffstaste deaktiviert mit Erklärung). Gegner und Räuber dürfen dort während Veranstaltung nicht spawnen.

## 13.5 Endlosmodus

Kein Neustart, keine Reset-Schleife nach Kampagne. Zeit, Jahreszeiten, Aufträge, Ereignisse, Begleiter, persönliche Geschichten und Beziehungen laufen weiter. Storysetpieces nicht wiederholt; normale Raubtiere können erneut auftauchen. Chronik und Statistiken bleiben erhalten, keine endlose Pflichtprogression. Saisonabschluss zeigt Versorgung, sichere Grenzen, neue Freundschaften und Entdeckungen, ohne Rangliste. Kampagnenabschlussbildschirm bietet „Weiter als Krieger“ (primär) und „Zum Hauptmenü“; Rückkehr aus Menü jederzeit. Alle persönlichen Geschichten bleiben nach Finale lösbar.

---

# 14. Content-Kataloge und Dialoge

## 14.1 Kräuter, Sammelobjekte und POIs

| ID | Gegenstand | Habitat / Funktion |
|---|---|---|
| marigold | Ringelblume | Creek/Sand, Standardheilkraut |
| cobweb | Spinnweben | Pine/Oak, Heilkraut-Kategorie (Verband) |
| yarrow | Schafgarbe | Wind/Creek, Standardheilkraut |
| juniper | Wacholder | Pine/Shadow, Standardheilkraut |
| moss | Moos | Oak/Creek/Sand; nur bei D08/T06, Questobjekt |
| feather | Feder | Creek/Oak; nur E12/P06, Erinnerungsobjekt |

12 feste Kräuterspots (3 je Art), maximal 1 Bündel pro Spot, Respawn nach 2 Tageswechseln. Positionen nie in Wasser, Fremdgebiet oder Kollision. Mindestens 1 Ringelblumen-Spot in Creek. Kräuter im Winter 75 % Respawnchance pro fälligem Tag, garantierter Questspot bei M10/P04. Kräutervorrat im Heilerbau 0–12, Start 5; alle vier Arten geben je 1 Vorrat, Heilerin nimmt nur bis Kapazität, Überschuss bleibt beim Spieler. Um 16:00 täglich eine Behandlung eines verletzten NPCs kostet 1, falls vorhanden; bei 0 Ruhebehandlung, NPC erholt sich trotzdem spätestens nach einem Tag. Heilerin sammelt täglich 1 Bündel bis Vorrat 8, keine sichtbare Doppelzählung. Questabgabe bei vollem Vorrat bleibt möglich: Heilerin übernimmt Material für die nächste Sammlung, Questitems werden bewusst verbraucht, UI nennt dies. Heilkrauttexte sind fiktive Spielmechanik, keine Anleitung zur Behandlung echter Tiere.

| Zone | POIs (18 außerhalb Camp; 9 im Camp) |
|---|---|
| Camp | Hochstein, Anführerbau, Kriegerbau, Schülerbau, Heilerbau, Kinderstube, Ältestenbau, Frischbeutehaufen, Wasserstelle |
| Sand | Trainingsplatz, alter Baumstumpf |
| Oak | alte Eiche, Farnlichtung, hohler Stamm |
| Creek | Bachübergang, Federufer, Kräuterwiese |
| River | Schilfufer, Kiesbank |
| Wind | Ginsterhang, Wiesenkuppe |
| Pine | Fuchsbau, Kiefernlichtung, Wurzelbogen |
| Shadow | dunkle Wurzel, Moorweg |
| Clearing | Versammlungsfelsen |

Camp-Baue sind begehbare Bereiche oder offene Nischen, nicht separate Zonen. Schlafpunkt in Schülerbau (vor Beförderung) oder Kriegerbau (danach). Alle POIs haben Icon, kurzer Text und Position; Chronik zeigt Entdeckung. 18 Außen-POIs vergeben jeweils einmal +4 Waldkunde-XP; Camp-POIs geben nur Tutorialfortschritt. Jeder Wegpunkt wird auf Navmesh-Walkability validiert.

## 14.2 Namenspool (Vorsilben, 24)

Mond, Funken, Nebel, Efeu, Wolken, Frost, Flieder, Honig, Sternen, Sonnen, Brombeer, Silber, Mohn, Schnecken, Lerchen, Rosen, Distel, Klee, Flammen, Bach, Fluss, Sand, Farn, Kiesel. Zufall wählt nur gültige, nicht kollidierende Namen. Manuelle Vorsilben bleiben frei innerhalb §4; keine zwingende Übernahme des Pools.

## 14.3 Mindest-Dialogbibliothek

Die folgenden Startzeilen sind verbindlicher Ton und müssen durch das vollständig implementierte Schema aus §10.4 ergänzt werden. Alle Schlüssel brauchen echte deutschsprachige Inhalte, keine Lorem-ipsum-/TODO-Strings, keine leeren Platzhalter. Kontextvariablen whitelist: `{currentName}`, `{mentorName}`, `{clanName}`, `{portions}`, `{zoneName}`, `{seasonName}`, `{markerCount}`, `{day}`. Questtexte dürfen zusätzliche typisierte Variablen definieren.

| NPC | Alltag | Bedarf / Erinnerung |
|---|---|---|
| Eschenstern | „Ein ruhiger Wald ist nicht selbstverständlich.“ | „Der Clan erinnert sich daran, wer in schwierigen Tagen bei ihm bleibt.“ |
| Eberdorn | „Sieh nach, wo du heute am meisten gebraucht wirst.“ | „An unserer Grenze sind die Markierungen schwach geworden.“ |
| Salbeiblüte | „Ruh dich aus, bevor aus einem Kratzer etwas Größeres wird.“ | „Mein Vorrat ist knapp. Kennst du die Kräuterwiese am Bach?“ |
| Birkenfeder | „Du hast seit deiner ersten Jagd viel gelernt.“ | „Auch Krieger dürfen um Hilfe bitten, {currentName}.“ |
| Schilfkralle | „Ich mag den Wald am liebsten, wenn ich jede Spur kenne.“ | „Gut, dass du heute mit an der Grenze warst.“ |
| Bernsteinlauf | „Ich wette, unter der alten Eiche versteckt sich etwas.“ | „So viel Beute habe ich heute nicht erwartet!“ |
| Farnschweif | „Im Wald gibt es immer einen Weg, manchmal auch zwei.“ | „Die Jungen wollten wissen, woher die Feder stammt.“ |
| Aschensprung | „Regenpfote lernt schnell. Heute üben wir das Ausweichen.“ | „Du hast nicht einmal gezögert, als du gebraucht wurdest.“ |
| Dornenschatten | „Am Waldrand ist es heute ungewöhnlich still.“ | „Bleib nicht zu lange allein da draußen.“ |
| Haselpfote | „Kannst du mir zeigen, wie man so leise schleicht?“ | „Wenn ich Krieger bin, möchte ich genauso gut jagen.“ |
| Regenpfote | „Ich bin mir sicher, ich treffe heute schneller als gestern.“ | „Danke für das Training. Morgen schaffe ich mehr.“ |
| Moosherz | „Die Kleinen halten mich den ganzen Tag auf Trab.“ | „Danke, dass du an die Kinderstube gedacht hast.“ |
| Kieseljunges | „Hast du schon einen Fuchs gesehen? Einen echten?“ | „Wenn ich groß bin, gehe ich auch in den Wald!“ |
| Flockenjunges | „Ich mag es, wenn die Sonne in die Kinderstube scheint.“ | „Bleibst du noch ein bisschen hier?“ |
| Wurzelohr | „Der Wald war schon vor deiner ersten Jagd voller Geschichten.“ | „Das war freundlich von dir. Ich werde es nicht vergessen.“ |
| Lindenpelz | „Man hört mehr, wenn man einmal den Mund hält.“ | „Eine warme Mahlzeit ist mehr wert als tausend Versprechen.“ |

Generische Vorlagen für Hauptquest-Auftrag, Zwischenhinweis und Abschluss müssen je M-Quest eine individuelle Zeile erhalten. Dynamische Aufträge haben separate Einleitung, Erfolg und Versäumnis je Template. Bei niedriger Beziehung wird keine beleidigende Sprache für Junge verwendet. Bei schlechten Clanwerten zeigen NPCs Sorge statt dauerhafter Vorwürfe. Pro Gespräch maximal 3 kurze Textseiten, außer Zeremonie (max 6), jederzeit überspringbar. Der Dialogabschluss ist atomar und überspringt keine zwingende Wahl.

## 14.4 Chronik, Erfolge und Sammelziele

Chronik persistiert erste Ereignisse (erster Fang, erste Patrouille, erster Sieg, Kriegername, erste Versammlung), Hauptquestentscheidungen und persönliche Geschichten. Tagesübersicht letzte 20 Tage als Ringbuffer, Meilensteine dauerhaft. 12 interne Erfolge (keine Plattformintegration):

| ID | Erfolg | Bedingung (einmalig) |
|---|---|---|
| A01 | Die erste Spur | erster Beutefang |
| A02 | Ein neuer Name | T07 abgeschlossen |
| A03 | Gemeinsam stark | erste erfolgreiche Spielerpatrouille |
| A04 | Volle Bäuche | 3 Tage in Folge alle 16 NPCs versorgt |
| A05 | Wächter des Waldes | alle 9 Marker an einem Zeitpunkt ≥75 |
| A06 | Sanfte Pfoten | 3 friedlich gelöste Grenzvorfälle |
| A07 | Auf leisen Pfoten | jede der 8 Beutearten einmal gefangen |
| A08 | Ein guter Freund | 1 NPC Beziehung ≥70 |
| A09 | Waldkundig | 18 Außen-POIs entdeckt |
| A10 | Der Winter kann kommen | M10 abgeschlossen |
| A11 | Unter dem SternenClan | erste reguläre oder Story-Versammlung besucht |
| A12 | Herz des DonnerClans | M11 abgeschlossen |

Erfolge sind rein kosmetisch, keine zusätzliche Macht. Bei Belohnungen nur 1 Toast gleichzeitig, weitere in Warteschlange. Freie UI-Option, Erfolgstoasts abzuschalten.

---

# 15. UI/UX und Accessibility

## 15.1 Informationsarchitektur

Hauptmenü → Neues Spiel / Fortsetzen / Spielstände / Einstellungen / Mitwirkende. Neues Spiel führt durch Charaktererstellung. Spielfluss bleibt ein einziger Hauptscreen; Karte, Questbuch, Beute, Clan, Chronik und Pause sind überlagerte, pausenwirksame Panels. „Fortsetzen“ nutzt letzten erfolgreich gespeicherten Slot. 3 Slots zeigen Name, Rang, Tag, Saison, Spielzeit, Speicherdatum; keine Platzhalterbilder. Löschen/Überschreiben mit expliziter Bestätigung, kein doppeltes Tap löscht. Slot-Import/-Export im selben Screen.

## 15.2 Spiel-HUD (Wireframe)

```text
┌─────────────────────────────────────────────────────────────────┐
│ [Portrait] Mondpfote        Tag 2 · Blattfrische · 09:20   [☀]  │
│ ♥ Gesundheit  90/100        [kleine Karte]   [Pause]           │
│ ⚡ Ausdauer    72/100       ┌─────────────────────────────┐      │
│ Beute Hunger  65/100        │ Aufgabe: Die erste Jagd     │      │
│ Mond Energie  80/100        │ 1/2 · Folge der Geruchsspur │      │
│                             └─────────────────────────────┘      │
│                                                                 │
│                       SPIELWELT                                │
│                 [Maus!]        [Spieler]                         │
│                                                                 │
│                      E · Maus aufnehmen                        │
│                                                                 │
│ [Joystick Touch] [Schleichen]  [Nase]  [Dodge] [Sprung] [E]    │
│ Beute 1/4  ·  Clan 20 Portionen   [Karte] [Quest] [Clan] [Buch]  │
└─────────────────────────────────────────────────────────────────┘
```

Wireframe ist Platzierungslogik, kein Pixel-Art-Template. Obere linke Statusgruppe max 240 CSS px auf Desktop, auf Mobile als vier kompakte Icon-Balken mit kurzen Labels. Questbanner rechts bzw. oben mittig, einklappbar; Minimap optional. Untere Weltmitte für Interaktionsprompt, oberhalb Touch-Aktionen. Desktop blendet Touch-Controls aus. Kein HUD-Element blockiert Spielinput außerhalb eigener Fläche. Popover schließen mit Esc/Zurück. Kein UI-Toast verdeckt Feindtelegraphen.

**Prioritäten:** HP/Hunger/Energie/Ausdauer immer lesbar; aktive Aufgabe und Zeit immer zugänglich; Haufenstatus als 1-Zeilen-Anzeige inkl. Statuswort; detaillierte Clan- und Inventarwerte erst im Panel. Warnungen nur bei Schwellenwechsel, nicht pro Tick. Kritische Warnung bleibt als Icon, Toast nur einmal je Eintritt. Questpfeil kann mit einem Tastendruck auf nächstes Teilziel zentriert werden. Ortsname beim Zoneneintritt 1,5 s einblenden.

## 15.3 UI-Screens und konkrete Inhalte

| Screen | Kerninhalte | Primäre Aktion / UX-Regel |
|---|---|---|
| Charakter erstellen | großes animiertes Katzenpreview, alle Gestaltungsoptionen §4.1, Namensfeld, Anrede, Schwierigkeit | „Ausbildung beginnen“; Vorschau sofort; Zurück behält Entwurf |
| Questbuch | Hauptquest, Tagesauftrag, optionale, persönliche Geschichten; Fortschritt je Schritt, Frist, Questgeber | „Auf Karte verfolgen“; genau 1 gepinnte Quest, automatisch Story wenn keine Auswahl |
| Karte | 9 Zonen, Portale, POIs, aktuelle Katze, aktive Marker, Grenzen und Legende | Ziel antippen, „Route anzeigen“; kein versehentlicher Teleport |
| Beute | 4 Beuteslots, 3 Kräuterslots, Portionen, Verderb, Questobjekte | Fressen / Ablegen / Abgeben abhängig vom Kontext; disabled mit Grund |
| Clan | Haufen, heutige Versorgung x/16, Prognose, 9 Marker, 3 Clanrelationen, NPC-Liste | „Zum Haufen“ oder Marker auf Karte; Zahlen und Statusworte |
| NPC-Profil | Name, Rang, Portrait, Beziehung, 3 letzte Erinnerungen, Aufenthaltsort, Begleiterstatus | „Auf Karte finden“, kein Ferngespräch |
| Chronik | Zeitachse, 12 Erfolge, 18 POIs, Beutebestiarium, Tagesberichte | Filter nach Geschichte/Clan/Entdeckung |
| Tagesbericht | gelieferte/verbrauchte/verdorbene Portionen, neue Freunde, Ruf, Aufgaben, kritische Marker | „Neuen Tag beginnen“; maximal 1 Screen, Details optional |
| Gespräch | Portrait, Name, Text, 2–4 Buttons bei Entscheidung, Fortschrittsanzeige | Weiter / Wahl; Esc beendet optionalen Dialog, nicht stillschweigend Storywahl |
| Pause/Einstellungen | Fortsetzen, Speichern, Slot exportieren, Einstellungen, Hauptmenü | „Fortsetzen“; Verlassen bei ungespeicherten Änderungen bestätigen |
| Tod | letzter Checkpoint: Tag, Ort, Zeit, ungefähre verlorene Spielzeit | „Letzten Speicherpunkt laden“ |
| Kampagnenende | individuelle Namensgeschichte, Taten, Beziehungs-/Waldstatistik | „Weiter als Krieger“ |

## 15.4 Status und Feedback-Sprache

- Zahlen ergänzen Statusworte, Farbe nie allein. Gesundheit rot + Herz, Ausdauer gold + Blitz, Hunger grün + Beuteicon, Energie blau + Mond. Bei farbenblindem Modus Palette austauschbar, Icons unverändert.
- Beispiel Haufen: „18 Portionen · ausreichend“, darunter „Heute versorgt: 12/16“. Grenzkarte z. B. „SchattenClan: 2 von 3 Markierungen schwach“.
- Bei fehlender Aktion: „Zu weit entfernt“, „Dein Beutel ist voll“, „Du brauchst 10 Ausdauer“, „Das ist fremdes Territorium“, „Die Jungen müssen zuerst versorgt werden“. Kein stilles Nichtstun.
- Prompt bei Schleich-/Jagd-Sprung: Pfeil und dezenter Reichweitenbogen erscheinen nur im Jagdmodus und bei Zielkandidat, nicht als Dauer-UI. Treffer zeigt 1 kurze Partikelwolke, Fangname, Portionswert und Fortschritt (falls Quest). Gegner-HP nur bei aktiver Auseinandersetzung.
- Erfolgston pro bedeutender Aktion, keine redundante Pop-up-Flut. Markierung „Grenze erneuert“ + lokales Symbol. Questfortschritt z. B. 2/3 für 1,5 s.
- Jede Zahl und jedes Wort im HUD aus derselben Simulationsquelle wie Save und Questlogik. Keine frei erfundenen Prozentangaben.

## 15.5 Responsive Design und Accessibility

- CSS-UI in React über Canvas (kein Text als fest eingebrannte Bitmap). Skalierbare Vektor-Icons. Responsive Breakpoints: ≥1000 px Desktop; 600–999 px Tablet; <600 px kompakt; Hochformat separate Anordnung. Layout für 360×640, 640×360, 800×600, 1280×720 und 1920×1080 prüfen. Safe areas über env(safe-area-inset-*), Vollbild optional, keine erzwungene Orientierung.
- Interaktionsfläche ≥44×44 CSS px (Touch-Controls ≥56×56), ausreichend Abstand, mindestens 16 px normaler Dialogtext, auf Desktop 18 px empfohlen. Kontrast mindestens 4,5:1 für normalen Text, 3:1 große Elemente. Schrift aus Systemfont oder lizenzierter gebündelter Schrift. Keine externen Fonts zur Laufzeit.
- Vollständige Menübedienung per Tab, Shift-Tab, Enter, Esc, sichtbarer Fokus, Fokus-Trap in Modals und Rückgabe an Auslöser. Native Buttons/Inputs, zugängliche Labels und ARIA-Live nur für wichtige Ereignisse (gedrosselt). Canvas-Spiel nicht als vollständig screenreader-spielbar behaupten; Menüs und Dialoge sind screenreader-nutzbar. Kritische Informationen auch als Text.
- Einstellungen: UI-Größe 85/100/125/150 %, Texttempo sofort/normal/langsam, Musik/SFX/Ambience getrennt 0–100 %, stumm, reduzierter Motion (kein Shake, kein Hitstop, reduzierte Partikel, kein Flash), Farbkontrast, Geruchsspur-Dichte, Zielhilfe an/aus, Sprint/Schleichen Hold/Toggle, Steuerung neu belegen. Schwierigkeit jederzeit außerhalb Setpiece änderbar (wirkt sofort auf nächsten Kampf/Spawn, nicht rückwirkend). Jagd-Hilfe und Kampf-Hilfe separat ohne Rufstrafe.
- Dialoge, Cutscenes und Ladezustände jederzeit pausier-/überspringbar, außer explizite Entscheidung; keine schnellen QTEs. Tutorialhinweise bleiben im Hilfeindex. Tastatur und Touch können gleichzeitig verwendet werden.
- Bei Browser-Hintergrund/Verlust des Fokus Input sofort leeren, Simulation pausieren und optional Resume-Overlay zeigen. Kein Verderb oder Hungern während App geschlossen ist.

---

# 16. Art Direction, Animation, Audio und Game Feel

## 16.1 Stil

Stilisierte 2D-Pixel-Art bzw. pixelartig gezeichnete Vektorsprites, 32×32 Tile-Raster, leicht sichtbare Körperoberseiten (3/4-Top-down), natürliche Proportionen statt Menschen in Kostümen. Katzen sind etwa 24×32 px logical, Schweif darf überragen; Spieler mit dezenter Kontur, bei dichtem Wald ausreichend Silhouettenkontrast. Palette: warmes Lager (Sand/Gold/Grün), kühler Kiefernwald, Fluss in Blaugrün, WindClan-Grenze in trockenem Grün, SchattenClan-Grenze in gedämpftem Violett/Grau. Nicht „böse“ durch Farbcode allein. Jahreszeiten tauschen Vegetations- und Bodenschicht, nicht die Geometrie. Tag/Nacht über Farbgrading, Kontrast bleibt lesbar.

## 16.2 Asset-Budget (verbindliche Mindestbibliothek)

| Assetgruppe | Mindestumfang | Erstellungsstrategie |
|---|---|---|
| Katzen | modulare Körper-/Ohren-/Schweifformen, 8 Grundfarben, 5 Fellmasken, 7 Musterfarben, 5 Augenfarben je Auge, 2 Felllängen, 5 Abzeichen, 29 NPC-Paletten + Spieler | gemeinsame Sprite-Layer und Animationsanker; Abzeichen oberhalb Fellmuster; kein Clipping in Pflichtanimationen; keine individuelle Animation je NPC |
| Katzenanimation | 4 Basisrichtungen (N/E/S/W; Diagonalen nächste Kardinalrichtung oder 8 Richtungen als Erweiterung), idle 4 Frames, walk 6, run 6, crouch 4, pounce 5, attack 5, dodge 4, eat 4, mark 4, sleep 2, groom 4, hurt 2, sit 2, retreat 4 | 4×56 = 224 Richtungsframes als Basis bei vollständiger Basis; Spiegelung erlaubt, Augen/Masken synchron |
| Beute | 8 Arten, idle/walk/flee/caught; 2–4 Frames je Zustand, 4 Richtungen wo sinnvoll | gemeinsames Verhalten, eindeutige Silhouetten |
| Räuber | Fuchs, Dachs; idle/walk/run/telegraph/strike/retreat/hurt | je 4 Richtungen, 3–6 Frames; eigene Größe |
| Terrain | Gras, Erde, Sand, Laub, Schnee, flaches/tiefes Wasser, Stein, Pfad, Moor, Übergänge; mindestens 4 Varianten je Grundmaterial | Autotile oder handplatzierte Kanten; 4 Saisonpaletten |
| Vegetation/Props | ≥40 wiederverwendbare Sprites: Bäume, Büsche, Farn, Wurzeln, Steine, Schilf, Pilze, Nester, Haufen, Moos, Kräuter, Marker, Portalwegweiser | Größenvarianten, feste Kollisionsmasken, keine ungeklärten Platzhalter |
| UI | ≥32 Icons (Status, Zeit, Wetter, Clanrolle, Quest, Marker, Aktionen, Inventar, Karte, Erfolg) | eigener Icon-Satz, konsistente Strichstärke |
| Portraits | 29 NPCs und Spieler dynamisch | modularer Kopf mit denselben Paletten/Mustern; kein KI-Portrait-Mix |
| Illustrationen | Titelbild, 6 persönliche Geschichtsstandbilder, 1 Finale-Komposition | aus eigenen Szenen/Sprites zusammensetzbar, kein externer Dienst nötig |

Alle Assets werden mit eingecheckten SVG-/Canvas-/Sprite-Generatoren oder selbst erstellten PNGs erzeugt. Agenten sollen eine konsistente generative Asset-Pipeline im Repository implementieren (z. B. SVG-Grundformen mit festen Layern, gerastert beim Build), nicht auf verfügbare Bildmodelle angewiesen sein. Keine magenta Debug-Sprites, Emoji-Katzen oder Rechtecke im Release. Vorgefertigte offene Assets nur nach Lizenzprüfung mit dokumentierter Attribution; bei Unsicherheit eigene Assets. Atlas-/Texture-IDs stabil. Sprites bei Integer-Zoom nearest-neighbor; bei fractional scale saubere Pixel-Edges bzw. SVG-Lösung, keine verwaschene Mischästhetik.

## 16.3 Extra Juice – priorisiert

| Moment | Visuell | Audio / Haptik | Dauer und Bedingung |
|---|---|---|---|
| Schritte | abwechselnde Pfoten, Gras biegt sich, Staub/Schnee kleine Partikel | leise materialabhängige Schritte | nur in Bewegung, max 6 Partikel/s |
| Schleichen | Körper tiefer, Schweif langsam, Gras wippt | Schritte leiser, Musik leicht abgesenkt | solange aktiv |
| Geruch | Welt leicht entsättigt, animierte Spurpunkte mit Symbolen | sanfter Luftton | 0,15 s Ein-/Ausblenden |
| Beute fängt Witterung | Ohren hoch, Kopfwendung, !-Icon mit 2 Stufen | kurzer heller Warnton | bei Schwellen, nicht pro Tick |
| Erfolgreicher Sprung | kurzer Squash/Stretch, 4–8 Blattpartikel, Fanglabel | kurzer weicher Treffer-/Erfolgston | 60 ms presentation freeze, 0,5 s Feedback |
| Fehlversuch | kleines Staubwölkchen, Katze rutscht minimal visuell | dumpfer Pfotenton | 0,3 s, kein zusätzlicher Kontrollverlust |
| Gegnerangriff | Schatten-/Bodentelegraph + Pose, Schlagbogen | Warnknurren + Hieb | vorhersehbar lautstärkeunabhängig |
| Sauberes Ausweichen | dezenter heller Rand, 2 Staubspuren | kurzes „whoosh“ | 0,2 s, kein Simzeit-Stopp |
| Treffer | 45 ms visuelles Hitstop, 2 px Shake, kein Blut | gedämpfter Impact | optional deaktivierbar |
| Beute abgeben | Beutesprite gleitet sichtbar auf Haufen, Stapel wächst | leises Rascheln, optional Schnurren | 0,35 s, Bestandsänderung atomar vor Animation |
| Grenze markieren | Schweif-/Körperanimation, Duftwelle, Markerstatus | kurzer Naturton | 1,2 s inkl. Aktion |
| Freundschaft | Ohren-/Schweifpose, kleines Freundschaftssymbol | warmer Ton | nur beim Stufenwechsel |
| Kriegerernennung | Kamera zum Hochstein, Name groß, Katzen sammeln sich, Licht durch Blätter | eigenes musikalisches Motiv, kurze Chor-Miaus | 8–12 s, überspringbar |
| Nachtwache | Mond wandert, Sternenhimmel, ruhiges Lager | Wind, Eulen, kein UI-Gedränge | 30 s, reduziert auf 5 s bei Reduced Motion |
| Jahreszeitwechsel | kurze Illustration + neue Vegetation, Blätter/Schnee | saisonales Motiv | 3 s, überspringbar |
| Finale | Chronicle-Montage mit echten Spielereignissen | Wiederaufnahme Mentormotiv | 15–25 s, überspringbar |

Haptik optional nur auf unterstützten Geräten und nach Opt-in, keine Voraussetzung. Effekte skalieren nach Reduced Motion und Performance, mechanische Telegraphen bleiben erhalten. Sprite-Animationen verwenden Animationszeit getrennt von Simzeit. Verletzter Zustand durch langsamere Körperbewegung, keine Wundgrafik. Katze zeigt inaktiv nach 8 s zufällig Fellpflege/Ohrenbewegung, reagiert ohne Eingabeverzögerung auf Bewegung.

## 16.4 Audio

Mindestens 5 kurze, nahtlos loopende eigene Musikstücke (Lager, Wald, Nacht, Gefahr/Kampf, Zeremonie/Finale) und ≥24 SFX (4 Schrittmaterialien, Schleichen, Sprint, Sprung, Treffer, Dodge, Fang, verfehlter Sprung, Geruch, Markieren, Regen, Wind, Wasser, Vögel, Eule, 3 Katzenlaute, Menü, Quest, Erfolg, Warnung). Eigene Synthese/WebAudio oder selbst erstellte/lizenzierte Audiodateien. Keine Musik aus Referenzspielen. Musik crossfade 1,5 s; Kampf blendet erst nach Ende der Aggro zurück. Polyphonie begrenzen: max 16 SFX gleichzeitig, doppelte Steps drosseln. Browser-Autoplay: AudioContext erst nach Nutzerinteraktion starten, bei Fehler leise weiter spielbar. Visuelle Äquivalente zu jedem spielrelevanten Ton. Master-/Musik-/SFX-/Umgebungslautstärke persistent pro Gerät.

---

# 17. Schwierigkeit, Balancing und Failure States

## 17.1 Schwierigkeitsprofile

Standard ist „Krieger“. „Schüler“ ist ein zugänglicher Modus auch nach Beförderung (Rang bleibt unverändert). „Waldwächter“ ist anspruchsvoller, kein zusätzlicher Content. Faktoren multiplizieren Basiswerte; NPC-Bedarf, Tutorialskript, Questziele und UI-Caps unverändert. HP-Schaden auf nächste ganze Zahl runden, min 1. Profilwechsel nicht im aktiven Kampf/Setpiece.

| Parameter | Schüler | Krieger | Waldwächter |
|---|---:|---:|---:|
| Spieler erhaltener Schaden | 0,65 | 1,0 | 1,30 |
| Beute-Warnrate | 0,65 | 1,0 | 1,20 |
| Spieler-Hungerdrain | 0,75 | 1,0 | 1,15 |
| NPC-Jagdertrag gesamt | +2 Portionen | +0 | −1 Portion |
| Grenzmarker-Abbau | 0,75 | 1,0 | 1,25 |
| Gegnertelegraph-Dauer | 1,25 | 1,0 | 0,9 |
| Spieler-Dodge-I-Frame | 0,24 s | 0,20 s | 0,20 s |

Jagd-Hilfe: Warnrate zusätzlich ×0,75, Zielkorrektur 25°, Sprungreichweite +0,25 Tile. Kampf-Hilfe: Telegraph ×1,25, Ausweichen kostet 12, I-Frame 0,24 s. Hilfen kombinierbar mit Profil, kein heimlicher Wechsel. Tutorial nutzt definierte Vereinfachung plus Profil nur dort, wo es keine garantierten Abläufe beschädigt. Schwierigkeitswechsel wirkt auf künftige Tickberechnung, nicht bereits entschiedene Spawns/Treffer. Kein Achievement exklusiv für schwere Modi.

## 17.2 Anti-Frustration und Erholung

- **Notfallversorgung:** Wenn am Tagesende mindestens 5 NPCs unversorgt waren ODER Haufen zu Tagesbeginn ≤2 und mindestens 3 NPCs Versorgung ≤1, aktiviert sich einmal pro 3 Tage eine zusätzliche Notjagd um 09:30: +6 Portionen (außerhalb normaler NPC-Jagderträge, narrativ durch Anführerin und Reserven). Haufenprognose zeigt „Notjagd unterwegs“. Keine künstliche Aufstockung auf 40. Dadurch bleibt Krise lösbar, Spieler muss nicht allein alle 16 Katzen retten. Notfalljagd nie als eigener Spielererfolg gewertet.
- Spieler kann selbst essen, auch wenn Haufen leer: eigene Beute fangen; mindestens eine legale Jagdzone mit garantierter Maus bei Hunger <15 und leerem Haufen (einmal pro 6 Spielstunden, Spawn in natürlichem Habitat außerhalb Sichtfeld, normale Fangregeln). Wenn HP kritisch und keine Nahrung, Heilerin gibt einmal pro 3 Tage eine Notration +40 Hunger aus separater Reserve; offen als Notration benannt, nicht stapelbar, nur HP <25 oder Hunger <10. Nie dauerhafte Sackgasse durch Startzustand nach Load.
- Bei fehlgeschlagener Tagesaufgabe bleibt Weltzustand bestehen, nur Auftrag und kleine Rufänderung. Bei Tod echter Rollback, kein zusätzlicher Verlust. Hauptquest kann nie dauerhaft scheitern. Keine verpflichtenden Kämpfe gegen 3 Gegner ohne Begleiter.
- Verletzte NPCs werden nicht dauerhaft ausgesperrt; Heilerin/Questgeber jederzeit über Lager-Rufpunkt erreichbar. Niedrige Clanbeziehungen verhindern nie die reguläre Versammlung.
- Jeder Pflichtinteraktionspunkt erhält mindestens einen freien, begehbaren Nachbartile. Wenn NPC oder Spieler durch technische Ausnahme unbetretbar gespeichert ist: deterministische Suche des nächsten legalen Punkts, Fehler im lokalen Debug-Log, keine Queständerung.

## 17.3 Tuning-Ziele und Simulationsprüfungen

| Metrik | Ziel bei Normal |
|---|---|
| Erste Maus im Tutorial | innerhalb von 3 Versuchen für neue Spieler, innerhalb von 30 s nach Instruktion für geübte |
| Fangrate nach Lernphase | ≥60 % der bewusst ausgelösten Jagdsprünge im passenden Kegel bei ruhiger Beute; keine RNG-Misses |
| Versorgung bei 5 eigenen Portionen pro Frühlingstag, 8 im Winter | über 10 Tage mindestens 90 % NPC-Tagesbedarf gedeckt, abgesehen von belegten Abwesenheiten; Puffer schwankt, kein permanenter Overflow |
| Spieler ignoriert Jagd 3 Tage | sichtbare Knappheit, Notaufgaben; Rückkehr zu normalem Zustand mit 2 aktiven Jagdtagen möglich (bei Start 20 Portionen, keine extremen Questbindungen) |
| Grenzmarker | ohne Spieler tendenziell 2–5 schwache Marker nach mehreren Tagen, mit 2–3 zusätzlichen Markierungen/Tag mittlere Sicherheit ≥60 |
| Kampf | 15–45 s Einzelkampf, 45–100 s Räuber-Setpiece; mit 2–3 Fehlern noch überlebbar aus vollem HP |
| Questentfernung | normale Tagesaufgabe 2–6 min inklusive Hin- und Rückweg |
| Tutorial | 30–40 min erstmalig; erfahrene Spieler können schneller sein |

Die Wirtschaft wird zusätzlich in einem headless Simulator über 20 Seeds × 80 Tage getestet: passives Spiel (0 Lieferung), Standard (Saisonmenge), starkes Spiel (+10/Tag), Ausfälle/Verletzungen, Regen-/Schneesequenz. Auswertung pro Tag: Zufluss, Verbrauch, Verderb, abgewiesene Portionen, Versorgung je NPC, Marker, aktive Events. Invariante: keine negativen Bestände, keine kostenlosen Doppelbuchungen, kein permanenter Deadlock. Tuning-Ziele sind Release-Playtest-Kriterien, keine Behauptung bereits gemessener Werte. Wenn Ziele verfehlt werden, zuerst NPC-Ertrag, Verderb, Marker-Abbau, Spawnrate und Telegraphen anpassen, keine Features entfernen.

---

# 18. Speichern und Laden

## 18.1 Speicherprinzip

3 lokale Slots, IndexedDB. Pro Slot `current` (letzter gültiger Save) und `previous` (vorheriger gültiger Save); Daten + Metadaten in einer Transaktion. Save-Format JSON mit `schemaVersion`, `gameVersion`, `slotId`, `saveId`, `parentSaveId`, `createdAt` (reale ISO-Zeit), `reason`, `payload`, SHA-256 über kanonisch serialisierten Payload (WebCrypto oder gebündelte deterministische Implementierung für Offline-Kontexte). Keine Authentizitätsbehauptung: Hash nur gegen Beschädigung. Kein Cloudsave, kein Account, keine Datenübertragung. App-Update darf gespeicherte Daten nicht löschen.

Autosave-Auslöser:
1. Nach Charaktererstellung vor T01.
2. Nach Tutorial-Checkpoints und Nachtwache (definierte Reihenfolge, atomar).
3. Nach jedem regulären Tageswechsel, sobald die neuen Tagesaufgaben und Zustände erzeugt sind (auch wenn draußen: nur wenn außerhalb Kampf und Gefahr; sonst pending bis sicher).
4. Nach Hauptquestabschluss und vor explizit gestarteten M06/M09-Setpieces.
5. Bei Rückkehr ins Lager nach ≥90 realen Simsekunden außerhalb und außerhalb Kampf, sofern seit letztem Save mindestens eine persistente Änderung (Zeit zählt).
6. Optional manuell über Pause, ausschließlich im sicheren Lager außerhalb Kampf/Setpiece/ungeklärter Wahl/aktive Aktion. Tooltip erklärt Sperre.

Autosave nie bei HP 0, laufendem Kampf, flüchtigem Trefferfenster, unmittelbar vor einem nicht geklärten Dialogentscheid oder ungeklärtem Zonenwechsel. Bei ausstehendem Autosave sichtbares neutrales Disk-Icon, nach erfolgreichem Commit „Gespeichert“ für 1 s. Save-Snapshot erst an stabiler Tickgrenze, keine fortlaufenden Teilobjekte. Mehrere Gründe im selben Tick zusammenfassen. Kein Autosave durch Pause allein oder App-Schließen. Letzter Speicherpunkt ist exakt der letzte erfolgreiche Commit. Browser-Schließung während Write belässt alten Save gültig.

## 18.2 Rollback und Import/Export

- Nach Tod kein Überschreiben des Slots, alle Laufzeitdaten verwerfen, aus `current` neu laden; RNG- und Ereigniszustände exakt. Kein Vorteil durch Todesreset. Wenn `current` nicht valide: `previous` mit Hinweis und Datum anbieten; wenn beide ungültig, Import oder Hauptmenü, nie automatisch neues Spiel auf demselben Slot.
- Export JSON für ausgewählten Slot, Dateiname `donnerclan_<name>_tag-<day>.json`, nur letzten gültigen Snapshot. Import prüft Größe (max 5 MB), Schema, Hash, IDs, Referenzen, Zahlenbereiche, Quest-/Rang-Invarianten und legale Position. Alte Version nur mit expliziter Migration und Backup; unbekannte neuere Version abweisen. Fehlertext konkret, originaler Slot unangetastet. Import in leeren oder bestätigten Slot; Einstellungen pro Gerät nicht überschreiben. Keine Ausführung importierter Strings, keine HTML-Einbettung.
- Speicherfehler (Quota, private Browserbeschränkung): nicht „Gespeichert“ behaupten, sichtbare Meldung, manuelles Exportieren des validierten stabilen aktuellen Runtime-Snapshots als Notexport erlauben (als solcher gekennzeichnet). Lade- und Export-Funktion auch offline. App beim ersten Start auf lokalem Speicherbedarf hinweisen, bei fehlendem IndexedDB klaren Gastmodus mit Export anbieten; kein stilles Wegwerfen.

## 18.3 Save-Inhalt

Persistieren: Uhr/Tag/Saison/Wetter/Wind, RNG-State und getrennte Streams, Charaktererstellung/Name/Rang/HP/STA/Hunger/Energie/Verletzung/Position, Skills/XP/Tageslimits/Ruf, Inventar/abgelegte Beute/Haufen/Verderbzeiten, NPC-Versorgung/Beziehung/Erinnerung/Position oder abstrakter Reiseplan/Status, Begleiter, Haufenbuchungen und Tagesbedarf, Population und relevante Beuteinstanzen, Kräuterspots, Marker und Clanbeziehungen, Questinstanzen/Objectives/Flags/Verarbeitungs-IDs, Events und Fristen/Cooldowns, erkundete POIs, Chronik/Erfolge/Statistik, Tutorialsperren und Checkpointgrund, Tagesberichte, aktiver Trackingmarker. Persistieren keine Canvas-, Sprite-, Audio-, DOM-, Timer- oder Pathfinding-Objekte; Pfade und Präsentation aus Daten rekonstruieren. Laufende Eingaben beim Laden auf neutral. `playedTime` zählt aktive Simzeit, nicht geschlossene App.

---

# 19. Technische Architektur und Datenverträge

## 19.1 Stack und Repository

TypeScript (strict), Vite, React für UI, Phaser 3 für 2D-Rendering/Szenen/Input-Brücke (alternativ eigener Canvas-Renderer nur wenn vor Implementation als konsistente Architekturentscheidung dokumentiert; Standard Phaser). Keine Backend-/Serverabhängigkeit. Vitest für Unit/Integration, Playwright für E2E, ESLint + TypeScript `noEmit`. Kompatible stabile Paketversionen auswählen und Lockfile einchecken; keine unaufgelösten Versionsbereiche für Kernwerkzeuge im produktiven Build. Node-Version in `.nvmrc` oder `engines` pinnen. Relative Assetpfade und Vite Base-Pfad für GitHub Pages/Unterverzeichnisse konfigurierbar. `npm ci`, `npm run dev`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run build`, `npm run preview` müssen dokumentiert und funktionsfähig sein.

PWA: Manifest mit Name, Shortname, Theme, 192/512 und maskable Icon, display standalone, scope/base korrekt. Service Worker per bewährtem Vite-PWA-Setup oder explizit versioniertem SW: alle Buildassets, Daten und Audio precachen, Navigation-Fallback auf Index, keine externe API/Font nötig. Nach erster vollständig erfolgreicher Onlineinstallation vollständig offline start- und spielbar. Bei neuer Version Hinweis, Reload nur nach sicherem Speichern/Bestätigen; alte Cacheversion erst nach erfolgreicher Aktivierung entfernen. Kein Timer, der im Hintergrund Spielwelt verändert. `navigator.storage.persist()` optional nach expliziter Nutzerinteraktion, kein Zwang. Dev-SW standardmäßig aus.

```text
src/
  app/                 # App shell, routing, settings, slot manager
  ui/                  # HUD, dialogs, maps, panels, accessibility, input hints
  game/
    core/              # pure fixed-tick engine, time, RNG, commands, events
    systems/           # movement, collision, hunting, combat, needs, clan, quests
    ai/                # prey FSM, NPC routines, companions, enemies, pathfinding
    world/             # zones, map graph, spawn, navgrid, time/weather, POIs
    presentation/      # Phaser scenes, camera, sprites, animation, audio, particles
    persistence/       # codec, validation, migration, IndexedDB, import/export
    content/           # typed data catalogs / German strings / dialog templates
    balance/           # all numeric tuning values in one typed config
  assets/              # original sprites, atlases, audio, licenses
scripts/               # asset generation, content validation, simulation CLI
public/                # manifest / install assets if not generated
 tests/                # unit, integration, scenario, e2e fixtures
```

No dependency from pure `core/systems/ai/world` to React, Phaser, DOM, WebAudio or IndexedDB. Rendering reads snapshots, sends commands; it never mutates simulation directly. React state is not a second simulation. UI subscribes to stable snapshots with selector/equality (e.g. useSyncExternalStore) at 5–10 Hz for numeric HUD, instant for modal/quest events; rendering interpolation at requestAnimationFrame. Commands dispatched at input, consumed in deterministic tick order. Pause flags are reference-counted/reason-set (`user`, `dialog`, `inventory`, `map`, `quest`, `background`, `death`, `transition`), world advances only if none. Presentation may still animate modals in pause.

## 19.2 Simulation tick and deterministic scheduling

Fixed 20 Hz (50 ms). Accumulate frame delta capped at 250 ms, max 5 catchup ticks/frame. No advance on background. For slow rendering, gameplay slows safely rather than silently skipping sim events. Movement/collision use stable entity IDs; sort relevant iterations by ID. Entity positions in tile units, deterministic arithmetic (integer ticks, clamp/round at defined boundaries; avoid float equality in quests). PRNG seeded, e.g. xorshift32 nonzero seeds, separate streams `world`, `prey`, `npc`, `quest`, `cosmetic` (cosmetic excluded from gameplay). Never `Math.random()` or `Date.now()` in gameplay systems. Real timestamp only for metadata. Headless sim uses same rules, can advance hour/day through scheduler without per-frame physics. Quest signals and scheduled callbacks synchronous within tick; no uncancelled setTimeout for gameplay.

**Tick order:** input commands → phase/legality guards → movement/collision → AI intent → attacks/hunt sweeps & damage → interactions/inventory transactions → state-changing events/quest consumption → time tick → process chronological scheduled boundaries (including at 06:00) → needs/marker decay/status thresholds → NPC/events cleanup → derived state/UI events → snapshot/autosave request. If player dies during damage or needs update, stop processing subsequent gameplay commands in that tick; no autosave. For simultaneous scheduled events use fixed priority: spoilage → previous-day deficit finalization → new season/day → NPC status recovery → weather → new daily needs → event/quest generation → NPC supply/consumption → notifications. At non-06:00 boundaries, supply before consumption, then event triggers. Sleep invokes scheduler for all crossed boundaries once and applies needs integrated over sleeping intervals; does not execute skipped physical actions. Tutorial clock and scripted nightwache follow explicit tutorial exceptions. Simtick increments only during active play or deliberate sleep advancement, never during menu.

## 19.3 Type contracts (minimum, TypeScript)

```ts
type Id = string;
type ZoneId = 'camp'|'sand'|'oak'|'creek'|'river'|'wind'|'pine'|'shadow'|'clearing';
type ClanId = 'thunder'|'river'|'wind'|'shadow';
type Rank = 'apprentice'|'warrior';
type Season = 'newleaf'|'greenleaf'|'leaffall'|'leafbare';
type Weather = 'clear'|'cloudy'|'rain'|'fog'|'snow';
type QuestStatus = 'locked'|'available'|'active'|'ready'|'completed'|'failed'|'expired';
type Vec2 = { x: number; y: number };
type Position = Vec2 & { zone: ZoneId };
type RngState = Record<'world'|'prey'|'npc'|'quest', number>;
type PreyKind = 'mouse'|'vole'|'squirrel'|'thrush'|'sparrow'|'rabbit'|'frog'|'shrew';
interface PreyItem {
  id: Id; kind: PreyKind; remainingPortions: number;
  caughtAtTick: number; spoilAtTick: number;
}
interface Appearance {
  baseColor: 'black'|'white'|'gray'|'silver'|'brown'|'ginger'|'cream'|'tortoiseshell';
  pattern: 'solid'|'tabby'|'patched'|'spotted'|'bicolor';
  patternColor: Exclude<Appearance['baseColor'],'tortoiseshell'>;
  leftEye: 'green'|'blue'|'amber'|'yellow'|'gray';
  rightEye: Appearance['leftEye'];
  furLength: 'short'|'long';
  body: 'slim'|'standard'|'stocky';
  ears: 'pointed'|'rounded';
  tail: 'short'|'standard'|'bushy';
  whiteMarkings: 'none'|'chest'|'paws'|'muzzle'|'chestAndPaws';
}
interface PlayerState {
  id: 'player'; prefix: string; apprenticeName: string; currentName: string;
  warriorName?: string; rank: Rank; appearance: Appearance;
  pos: Position; hp: number; stamina: number; hunger: number; energy: number;
  injury: 'none'|'bruised'|'wounded'; skills: Record<'hunt'|'combat'|'woods', SkillState>;
  reputation: number; prey: PreyItem[]; herbs: HerbItem[];
}
interface SkillState { xp: number; earnedToday: number }
interface NpcState {
  id: Id; role: string; clan: ClanId; pos: Position; relationship?: number;
  nourishment?: number; fedToday?: boolean; hp: number;
  injury: 'none'|'bruised'|'wounded'; activity: string;
  binding?: { kind: 'quest'|'companion'|'duty'|'event'; id: Id };
  memories: MemoryEntry[];
}
interface MarkerState { id: Id; clan: Exclude<ClanId,'thunder'>; pos: Position; freshness: number }
interface QuestInstance {
  id: Id; defId: Id; status: QuestStatus; stepIndex: number;
  objectives: Record<Id, number>; startedTick?: number; expiresTick?: number;
  bindings: Record<string, Id>; choices: Record<Id, string>;
  processedEventIds: Id[];
}
interface GameState {
  version: 1; tick: number; day: number; minuteOfDay: number;
  season: Season; weather: Weather; windDirection: number; rng: RngState;
  player: PlayerState; npcs: Record<Id, NpcState>; markers: Record<Id, MarkerState>;
  clanRelations: Record<Exclude<ClanId,'thunder'>,number>;
  freshKill: PreyItem[]; herbStock: number; quests: Record<Id, QuestInstance>;
  world: WorldState; events: EventState; stats: StatsState; chronicle: ChronicleState;
  tutorial: TutorialState; schedule: ScheduleState; settings: GameplaySettings;
}
```

`HerbItem`, `MemoryEntry`, `WorldState`, `EventState`, `StatsState`, `ChronicleState`, `TutorialState`, `ScheduleState`, `GameplaySettings` are expanded by implementers following sections above; no `any`. `minuteOfDay` and `day` derive from tick/calendar origin or are cross-validated caches; only one time authority. Position collision validated with zone map. HP and other real-valued attributes finite, no NaN/Infinity. IDs globally unique, monotonic per save (`nextId` saved), content IDs stable and distinct from instance IDs. Quest repeat instances use `defId + day + counter`. Quest event dedup bounded by quest lifetime; completed records retain summary rather than unbounded history. Stats count cumulative integer totals and first-event flags. All user strings rendered escaped.

Commands use discriminated unions (examples `MoveInput`, `SetSprint`, `SetCrouch`, `ToggleScent`, `AttackOrPounce`, `Dodge`, `Interact`, `ChooseDialog`, `AcceptQuest`, `DepositPrey`, `EatPortion`, `Mark`, `Sleep`, `Save`). All validate current state in simulation; UI disabled states alone are not authorization. Events include `eventId`, `tick`, `type`, typed payload. One authoritative mutation transaction per action. Event subscribers may enqueue follow-up commands, no recursive unbounded dispatch. Quest predicates use explicit target ID + state + actor; no completion by inspecting text. Rewards atomic with status transition. A single `preyItem.id` may exist in exactly one location (inventory, pile, ground, companion). Portion conservation checked in test/debug builds.

## 19.4 Content- und Kartenformat

Authoritative data in typed TS or JSON parsed via schema (e.g. Zod or explicit validator). `npcDefs`, `preyDefs`, `enemyDefs`, `zoneDefs`, `portalDefs`, `poiDefs`, `markerDefs`, `herbSpots`, `questDefs`, `eventDefs`, `dialogueDefs`, `achievementDefs`, `balanceConfig`. All labels referenced by locale keys, `de` complete, optional future locale only if complete. No gameplay branches based on German display string. Use tilemap JSON/Tiled export or own grids, layers: `ground`, `detail`, `collision`, `cover`, `water`, `foreground`, `spawnPoints`, `objects`, `nav`. Each portal reciprocal and validated; `spawnPoints` have habitat tags, clan ownership, legal approach. All 9 zones load on demand from cached local data. Procedural decorative variation seeded at asset/map generation, not runtime world layout. Original deterministic layout script may generate greybox and populate decorative props; final collision/paths explicitly validated.

## 19.5 Performance budgets and diagnostics

- Target 60 FPS on ordinary desktop/tablet, ≥30 FPS on representative mid-range Android in active play. 20 Hz sim target independent of rendering. Typical ≤40 active entities in a zone (Camp ≤17 cats + props; hunt ≤12 prey + actors), particles ≤150 visible. Ambient NPCs outside active zone no sprites or physics. Object pooling for effects, textures reused, no per-frame React state thrashing. Map render culling and tiled texture atlases. Initial compressed app/assets goal ≤15 MB, total offline cache ≤30 MB. No streaming dependencies. These are measurable release targets, not verified claims.
- Dev panel behind build flag (not normal settings): change day/weather, grant food, set marker, show hitboxes/navmesh, seed, spawn event, force quest step, view event log; disabled in production builds. Debug commands never persist to normal production slot unless using separate dev slot. No external telemetry; local counters and diagnostics export optional for testing. Save failures, path recovery and invalid data recorded locally with bounded ringbuffer.

---
# 20. Implementierungsreihenfolge und Tests

## 20.1 Arbeitsauftrag an Coding-Agents

Dieses Dokument ist die verbindliche Produktspezifikation. Implementiere ein fertiges Spiel, nicht nur einen technischen Demo-Screen. Lege zu Beginn `docs/IMPLEMENTATION_STATUS.md` mit einer nach Kapitelnummern und Content-IDs aufgeschlüsselten Checkliste an. Kennzeichne jede Anforderung als `pending`, `implemented`, `tested` oder `blocked`; eine UI, die nur einen Platzhalter zeigt, gilt nicht als implementiert. Triff fehlende lokale Detailentscheidungen selbst und dokumentiere sie in `docs/DECISIONS.md` mit Begründung. Änderungen an zentralem Scope, Spielregeln oder Zahlen müssen dort kenntlich gemacht werden. Keine externen Konten oder manuellen Asset-Downloads als Voraussetzung. Verwende die verfügbaren Tests und führe sie nach jeder Phase aus. Wenn mehrere Agents parallel arbeiten, ändere gemeinsam verwendete Datenverträge ausschließlich in einer abgestimmten Phase; jeder Agent besitzt klar definierte Module. Integriere alle Phasen in denselben Build, statt unabhängige Demos zu liefern.

## 20.2 Phasen und Gates

| Phase | Deliverables | Gate vor nächster Phase |
|---|---|---|
| 0 – Foundation | Repo, Scripts, App-Shell, Character-Creator-Datenverträge und UI-Grundgerüst, Build-/Content-Validator, Save-Grundformat, Basispalette | `npm ci`, typecheck, lint, test, build erfolgreich; README mit Startbefehlen |
| 1 – World & Input | 9 Greybox-Zonen, Portale, Navgrid, Playerbewegung, Kamera, Kollision, Interaktion, Touch, Karte, Pause | alle Zonen in beide Richtungen erreichbar; PC/Touch laufen; kein Inputleak bei Modal/Background |
| 2 – Simulation & Needs | Uhr, Jahreszeiten, Wetter, RNG, Schlaf, Hunger, HP/STA/Energie, Kräuter, Haufen, NPC-Verbrauch, Speichern/Laden | 80-Tage-headless-Simulation; Save-Roundtrip; Tod-Rollback; Tageswechsel/Sleep ohne doppelte Buchung |
| 3 – Hunt & Combat | 8 Beutearten, Geruch, Deckung, Fang, Inventar, alle Feind-Archetypen, Schaden/Dodge, Heilung | Jagd und alle Gegner mit Input testbar, keine Mehrfachtreffer, Flucht möglich |
| 4 – Living Clan | 29 NPCs, Routine, Begleiter, Beziehungen, Grenzen, Clanwerte, Versorgungseffekte, Events | NPC-Verfügbarkeit, 9 Marker, Begleittransfer, alle Events start-/auflösbar, keine negativen Bestände |
| 5 – Quest & Tutorial | vollständiger funktionaler Character Creator mit modularer Vorschau, Questengine, T01–T08 inkl. Namenswechsel, D01–D12, P01–P06, Dialogbibliothek, Ruf/Skills | Character Creator und Tutorial komplett spielbar aus leerem Slot; CC-01 bis CC-05 und jeder Tutorialschritt getestet; alle Quest-IDs validiert |
| 6 – Campaign | M01–M11, Setpieces, Versammlungen, Finale, Endlosmodus, Chronik und Erfolge | komplette Kampagne auf mindestens 3 Seeds über Headless/Scripted Integration sowie eine reguläre E2E-Strecke; alle alternativen Pfade |
| 7 – Final Presentation | finale Assets aller Zonen/Entitäten inkl. sämtlicher Character-Creator-Layer, UI-Polish, Animation, Audio, Effekte, Accessibility, PWA | keine Debuggrafik; mobile und Desktop-Visualchecks; alle vorgeschriebenen Assets vorhanden; offline startbar |
| 8 – Release QA | Balance-Simulation, Regression, browserübergreifende Tests, Storage/Import/Export, Performance, Dokumentation | Abnahmekriterien §21 erfüllt oder explizit dokumentierter Blocker; keine bekannte P0/P1-Fehler |

Die vertikale Spielbarkeit hat Vorrang: in Phase 3 existiert bereits ein kurzes spielbares Erlebnis, danach vollständige Systeme und Content. Phase 7 ersetzt kein fehlendes Gameplay. Bei Budgetengpässen optionale visuelle Variationen vereinfachen, nie die geforderten Grundanimationen/Questketten streichen. Kein Build behauptet Erfolg ohne ausgeführte Checks.

## 20.3 Automatisierte Pflichtprüfungen (Auswahl, nicht Obergrenze)

| Test-ID | Szenario | Erwartung |
|---|---|---|
| CC-01 | jede Gestaltungsoption einzeln, repräsentative Kombinationen und alle Pflichtanimationen | Vorschau/Portrait/Spielwelt identische Appearance, keine fehlenden Layer oder visuellen Überlagerungsfehler |
| CC-02 | leere/ungültige Namen, Unicode, vorhandenes Suffix, NPC-Kollision | korrekte Validierung; genau ein Schüler-Suffix; keine Slot-Erstellung bei Fehler |
| CC-03 | Würfeln, Reset, Zurück, Abbruch, Speicherfehler, Touch/Tastatur | nur vorgesehene Felder ändern sich; Entwurf bleibt bei Rückkehr/Fehler; keine ungewollte Slotmutation |
| CC-04 | Charakter speichern, laden, sterben, exportieren/importieren, Kriegerernennung | Aussehen und Vorsilbe unverändert; Name und Rang wechseln nur bei Ernennung; Checkpoint korrekt |
| CC-05 | zwei optisch verschiedene Katzen bei identischem Gameplay-Seed und identischen Eingaben | identische mechanische Werte, RNG, Kollisions- und Gameplay-Ergebnisse (Identitäts-/Darstellungsfelder ausgenommen) |
| SIM-01 | identischer Seed + identische Kommandos, zweimal ausführen | identischer Gameplay-State-Hash |
| SIM-02 | 06:00 überschreiten per Echtzeit bzw. Schlaf | gleiche fällige Scheduler-Ereignisse genau einmal, Schlafwerte gemäß eigener Regeln |
| SIM-03 | 24h / Saisonübergang / 40→41 | Kalender korrekt; Vollmondtermin Tag 10n; kein negativer Tick |
| SIM-04 | Menü öffnen / Browser verstecken für 2 min | Zeit, Verderb, Hunger und Marker unverändert; Inputs neutral |
| MAP-01 | alle Portale, beide Richtungen, mit Begleitern | legaler Spawn, keine Schleife, NPCs zusammen |
| MAP-02 | BFS/A* von Camp zu jedem Pflichtobjekt | erreichbarer Interaktionsradius und kein Corner-Cut |
| HUNT-01 | gegen Wind schleichend vs. Sprint zum selben Ziel | deterministischer niedrigerer Alert; Telegraphen vor Flucht |
| HUNT-02 | Sprung trifft, verfehlt, blockiert; Tasche voll | jeweils korrekte Kosten; einmaliges Fangereignis, Beute auf Boden bei voll |
| FOOD-01 | Kaninchen 3 Portionen; essen, ablegen, abgeben | Restportionen korrekt, genau eine Item-ID, keine Verdopplung |
| FOOD-02 | leerer/voller Haufen, Prioritäten, Direktversorgung | keine negativen Bestände, keine Verluste/Mehrfachmahlzeit |
| FOOD-03 | Beute an D gefangen, D+2 06:00 | überall gleichzeitig entfernt, Ledger korrekt |
| FOOD-04 | Jäger als Begleiter, verletzt, schwach | keine Doppelzählung; Reserve-Regel, Notfallhilfe nach Bedingung |
| COMBAT-01 | mehrere Overlap-Frames derselben Attacke | max 1 Treffer je Ziel; STA-/HP-Werte korrekt |
| COMBAT-02 | Dodge exakt im/unmittelbar außerhalb I-Frame-Fenster | nur echter Treffer außerhalb; Dodge-Erfolg für Story präzise |
| COMBAT-03 | Tod nach Schaden oder Hunger mit Pending-Save | kein Save mit HP 0; keine weiteren Aktionen in Tick |
| CLAN-01 | Regen, alle Marker, NPC-Runde, Wiederholungsmarkieren | Faktoren und Quest-/XP-Ausnahme korrekt |
| CLAN-02 | 1 Vorfall, warnen/verteidigen/ignorieren | Effekte einmal; Grenzen/Beziehungen geclampet; Ereignisfrist |
| NPC-01 | Questgeber auf Routine oder verletzt | Rückruf verfügbar, Quest abschließbar |
| NPC-02 | Begleiter ausgewählt, Questbindung kollidiert | eindeutige Bindung, sichere Suspension/Entlassung |
| NPC-03 | Freundschaftspunkte und Wiederholung desselben Gesprächs | Tagescap und Erinnerungen, keine Farming-Schleife |
| QUEST-01 | doppeltes Event, Laden vor/nach Questabschluss | keine doppelte Belohnung, progress nicht doppelt |
| QUEST-02 | alle 8 Tutorialquests, absichtliche Fehlversuche, Namenswechsel | kein Softlock; Name überall aktualisiert; Nachtwache Pflicht |
| QUEST-03 | Tagesauftrag abgelaufen, Hauptquest Rückzug | Tagesinstanz korrekt failed/expired; Hauptquest erneut lösbar |
| QUEST-04 | M03/M11 Vollmond verpassen, M06 Niederlage, M09 beide Optionen | Recovery und alternative Pfade erreichbar; Abschluss möglich |
| QUEST-05 | alle D/P/E/M-Templates mit passenden Fixtures | valide Voraussetzungen, physisch erreichbare Ziele, echte Dialoge, Terminalzustand |
| SAVE-01 | Export→Import→Load, alle relevanten Feldtypen | semantisch identischer Zustand, valider Hash |
| SAVE-02 | beschädigter Hash, ungültige IDs, Zukunftsschema, Quota-Fehler | kein Überschreiben des gültigen Slots; verständliche Fehler |
| SAVE-03 | Save A, Aktionen B, Tod | Zustand inklusive RNG, Quest, Namen, Welt exakt A; keine B-Reste |
| SAVE-04 | zwei zeitgleiche Saves, unterbrochener Write | atomare Reihenfolge; previous gültig; kein Zwischenstand |
| UI-01 | Tastatur, Maus und Multi-Touch, Menüs öffnen/schließen | keine stuck keys, keine versehentliche Aktion hinter Panel |
| UI-02 | 360×640, 640×360, 800×600, 1280×720, 1920×1080; UI 150 % | zentrale Tasten erreichbar, scrollbare Panels, keine abgeschnittenen kritischen Infos |
| UI-03 | Reduced Motion, Kontrast, Texttempo sofort | keine mechanische Benachteiligung; vollständige visuelle Telegraphen |
| PWA-01 | Produktionsbuild online vollständig installieren, offline reload | alle 9 Zonen, Audio, Saves, Tutorial und UI offline verfügbar |
| PWA-02 | Update mit vorhandenem Save | Save bleibt gültig, Update erst nach Bestätigung |
| CONTENT-01 | Validator alle IDs, Referenzen, Dialogschlüssel, Assets | 0 fehlende, 0 doppelte Definitionen, 0 unerreichbare Pflichtobjekte |

E2E-Szenarien auf Chromium und mindestens Firefox; Touch-Emulation plus manuelle Prüfung auf realem Android/iOS, wenn verfügbar. Wenn reale Geräte nicht verfügbar, als nicht verifiziert markieren, nicht als bestanden behaupten. Playwright nutzt Test-Clock/gezielte Testfixtures, aber mindestens eine E2E-Kette ohne direkte Quest-Fortschrittmanipulation (echte Aktionen) durch T01–T08, eine reguläre Jagd-/Grenzpatrouille und Tod/Load. Kampagne vollständig als Szenariotest mit echten Systemaktionen und beschleunigtem Kalender; Testhooks dürfen Zeit und Ausgangslage einstellen, nicht die geprüften Objectives direkt auf completed setzen. Mindestens eine manuelle vollständige Kampagne (oder als offener QA-Punkt kennzeichnen) für Erlebnisqualität und reale Spielzeit.

---

# 21. Release-Checkliste und Referenzen

## 21.1 Definition of Done

- [ ] Character Creator mit allen Optionen, Vorschau, Namen, Zufall, Reset, konsistenter Darstellung und Speicherung; CC-01 bis CC-05 bestanden.
- [ ] Neues Spiel → individuell benannte Schülerkatze → Mentorin → alle 8 Tutorialquests → passender Kriegername → Nachtwache → freie Welt vollständig funktionsfähig.
- [ ] 9 Zonen, 9 Grenzmarker, 18 Außen-POIs, 16 DonnerClan-NPCs, 12 fremde Clanvertreter, Tau, 8 Beutearten, Fuchs/Dachs, 4 Kräuterarten vollständig integriert.
- [ ] 11 Hauptquests, 12 Tagesaufgaben-Templates, 12 Event-Templates, 6 persönliche Geschichten, 12 Erfolge, regelmäßige Versammlungen und Endlosmodus tatsächlich spielbar, nicht nur in Daten vorhanden.
- [ ] Jagd, Echtzeitkampf, Patrouillen, Markieren, Begleiter, Beziehungen, NPC-Routinen und Ressourcenökonomie wirken auf denselben Zustand.
- [ ] Welt ändert Jahreszeit und Wetter; schlechte Versorgung und Grenzen erzeugen nachvollziehbare Aufgaben; alle Krisen reparierbar.
- [ ] Tod lädt letzten Speicherpunkt exakt, Spielstände überstehen Reload und Export/Import; keine negativen Ressourcen oder doppelte Questbelohnungen.
- [ ] Alle UI-Screens, Touch-Eingabe, Tastaturremapping, Skalierung, Hilfen und Reduced Motion umgesetzt.
- [ ] Fertige eigene Grafiken und Audio, klarer Feedbackstil, keine Platzhalter, keine externe API/Internetpflicht.
- [ ] Dokumentierte erfolgreiche automatisierte Tests, Build und Offline-Check; offene manuelle/Hardwareprüfungen separat genannt.
- [ ] Rechte und Attribution in `LICENSES.md` dokumentiert; Fanprojekt-Hinweis in Mitwirkenden; Veröffentlichung nur nach erforderlicher Rechteklärung.

## 21.2 Quellen und Designreferenzen

Offizielle Lore-Grundlagen (gelesen zur Orientierung; Spielregeln und Texte dieses GDD sind eigene Adaptionen):

- Warrior Cats Deutschland – Die Welt der Warrior Cats: https://www.warriorcats.de/welt-der-warrior-cats/
- Warrior Cats – Warriors: roles of the Clans: https://warriorcats.com/content/article/warriors-roles-of-the-clans
- Warrior Cats – What makes a Clan: https://warriorcats.com/content/article/what-makes-a-clan
- Warrior Cats – Warrior Code: https://warriorcats.com/content/article/warrior-code-2
- Warrior Cats – The revised Warrior Code: https://warriorcats.com/content/article/the-revised-code (nur Orientierung für Schutz-/Versorgungsprinzipien, keine vollständige Übernahme späterer Regeln in die alternative Waldzeitlinie)
- Warrior Cats – The forest map: ThunderClan: https://warriorcats.com/content/article/the-forest-map-thunderclan
- Warrior Cats – How Clan territory works: https://warriorcats.com/content/article/how-clan-territory-works-the-locations-of-the-clans
- Cattails: Wildwood Story – offizielle Website: https://cattailsgame.com/
- ClanGen – Projektseite: https://sablesteel.itch.io/clan-gen-fan-edit
- Stardew Valley und The Legend of Zelda: The Minish Cap – allgemeine Genre-/UX-Referenzen, keine übernommenen Assets, Regeln oder Leveldaten.

## 21.3 Status und Annahmen

Dieses Dokument spezifiziert das Spiel, nicht bereits ausgeführten Code. Alle Balancewerte sind Startparameter; die angegebenen Tests und Spielzeiten sind Ziele, keine gemessenen Resultate. Die PWA, klassische Waldzeitlinie, neue Figuren, Alterszielgruppe, Kampagnenumfang, Endlosmodus, Namenwahl aus drei Vorschlägen und Verzicht auf permanente NPC-Tode sind Designentscheidungen zur Umsetzung der Nutzeridee innerhalb eines realistischen Agenten-Projekts. Keine Zusage, dass ein einzelner Modellaufruf den gesamten Umfang fehlerfrei implementiert. Die Phasen, Datenverträge und Test-Gates ermöglichen iterative vollständige Umsetzung und überprüfbare Agentenarbeit.

---

## Genehmigte Änderungen nach v1.1

**O2 · Tutorial (freigegeben am 29.12.2026, betrifft §§3, 6 und 12).** Nach einem Bericht darf die Spielfigur wach bis zum Abend warten. Eine bereits versorgte Katze bestätigt das Futterangebot, ohne eine zweite Portion zu verbrauchen. Verlorene Lerngegenstände bleiben ersetzbar, auch bei angehaltener Uhr. Solange die Uhr steht, entsteht keine überschüssige Beute. Essen bei voller Sättigung ist nach ausdrücklicher Bestätigung möglich, um Platz zu schaffen. Begründung und Alternativen stehen im [Anforderungsreview](GDD_REVIEW.md).

**Drei Vorgaben des Auftraggebers (2. Januar 2027, betreffen §§4.1, 12.1, 15.2 und 19.5).** Kinder lernen das Spiel innerhalb der ersten Minute. Das Spiel stürzt nicht ab. Auf einem Android-Gerät der Mittelklasse läuft es stabil mit 60 Bildern pro Sekunde, statt mit mindestens 30 wie in §19.5.

Bei der Umsetzung daraus abgeleitet, Einspruch ist jederzeit möglich:

- **T01 beginnt mit einem Spiel statt mit vier Sekunden Bewegung.** Vor der Katze liegt ein Moosball. Sie stößt ihn dreimal an, schleicht ihm eine Sekunde lang nach und springt zweimal auf ihn. Danach geht es weiter wie bisher: Eschenstern, drei Orte, Birkenfeder. Kein Fehlversuch zählt, und wo der Ball liegt, kostet kein Sprung Ausdauer, bis die Lektion die Werte zeigt. Danach gilt das nur noch, solange der Ball das Ziel ist.
- **Jede Bedienung kommt mit ihrer Lektion.** Bis zur Namensgebung zeigt der Bildschirm nur die Aufgabe, den Weg zur Pause und das, was gerade gelernt wird, dazu eine Hand oder die Tasten selbst. Uhr, Karte, Beutel, Werte und die übrigen Knöpfe folgen, sobald eine Lektion sie braucht. Tasten, die jemand schon kennt, wirken von Anfang an.
- **Vom Titel ins erste Spiel genügen zwei Drücke.** Die Katze hat schon ein Aussehen und einen Namen. Beides lässt sich auf derselben Seite ändern, alles Weitere aus §4.1 steht hinter „Mehr einstellen“. Ein freier Platz wird ohne Frage genommen.

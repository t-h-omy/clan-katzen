# Nächster Schritt für Clan-Katzen

**[Prüfbericht zum ersten Tag öffnen](TEST_REPORT_02.md)** · [Masterprompt 02](MASTERPROMPT_02.md) ist mit K01 bis K12 umgesetzt: ein spielbarer erster Tag vom Erstellen der Katze bis zum erneuten Laden am zweiten Morgen. Einzelheiten stehen in der [Übergabe](COPILOT_HANDOFF.md). Seit dem 2. Januar 2027 gelten dauerhaft drei Vorgaben: in der ersten Minute erlernbar, keine Abstürze, stabile 60 Bilder auf einem Android der Mittelklasse. Die Durchsicht dazu ist abgeschlossen, K13 nicht begonnen.

Vor weiterer Programmierung stehen vier Dinge an:

1. **Spielprobe.** Eine Person, die die Bedienung nicht kennt, spielt den ersten Tag allein. Erst danach gilt K12 als abgenommen. Worauf zu achten ist, steht im [Prüfbericht](TEST_REPORT_02.md). Dort steht auch, wie sich die Bildrate am eigenen Handy ablesen lässt.
2. **Klang anhören.** Musik und Geräusche sind bisher nur gemessen, gehört hat sie niemand.
3. **Zwei Zahlen entscheiden.** Schleichen ist mit den Werten des GDD nie nötig, und der Vorrat des Clans erreicht abends nie den Normalwert. Beides beschreibt die [Übergabe](COPILOT_HANDOFF.md), geändert ist nichts.
4. **Auftrag für K13.** Ohne ihn geht es nicht weiter. Dafür werden auch die Entscheidungen O1 und O3 bis O5 gebraucht.

[Masterprompt 01](MASTERPROMPT_01.md) wurde auf Grundlage von `main` bei `d210eb0` abgeschlossen. Der Planungscommit `7a35d93` enthält den [Prüfbericht](REVIEW_REPORT.md), den [Umsetzungsplan](IMPLEMENTATION_PLAN.md) und die [Abnahmekriterien](VERTICAL_SLICE.md). Der [Fortschritt](../IMPLEMENTATION_STATUS.md) erfasst die spätere Umsetzung. Ein lokaler Commit ist in dieser Arbeitskopie verfügbar. Auf GitHub wird er erst nach dem Hochladen sichtbar.

## Entscheidungen

ADR 0001–0003 und O2 sind seit dem 29.12.2026 freigegeben. O1 und O3–O5 bleiben offen und werden ab K13 benötigt.

- **Technik** · Die [drei Architekturentscheidungen](../DECISIONS.md) sind angenommen. Sie beschreiben den technischen Aufbau, die Spielzeit und die Absicherung der Speicherstände.
- **Erster Tag** · [O2 im Anforderungsreview](../design/GDD_REVIEW.md) empfiehlt, nach erledigten Aufgaben bis zum Abend warten zu können. Bereits versorgte Katzen bestätigen das Futterangebot ohne doppelte Mahlzeit. Verlorene Lerngegenstände bleiben ersetzbar. Auch bei voller Tasche, vollem Vorrat oder angehaltener Uhr muss die Lektion lösbar sein. Die genauen Regeln und Alternativen stehen im Review. O1 und O3–O5 betreffen spätere Pakete.
- **GitHub** · Die [Prüfung der sechs offenen PRs](GITHUB_REVIEW.md) dokumentiert Konflikte und tatsächliche Testabdeckung. Für den Start in der vorhandenen Arbeitskopie muss keiner der sechs Vorschläge übernommen werden. Die [Veröffentlichungsregeln](DEPLOYMENT.md) gelten weiterhin.

## Ursprünglicher Startvorschlag

Wenn du die drei technischen Vorschläge und O2 übernehmen möchtest, genügt im Arbeitsbereich mit dieser Datei der folgende Auftrag.

> Führe docs/planning/MASTERPROMPT_02.md in t-h-omy/clan-katzen aus. Ich gebe die Architekturentscheidungen 0001–0003 und die Empfehlung O2 frei. Bearbeite K01 bis K12 selbstständig, prüfe die Ergebnisse und committe lokal. Stoppe vor K13. Kein Push, kein Merge und keine Veröffentlichung.

Der tatsächliche Auftrag vom 29.12.2026 erteilt diese Freigaben und erlaubt zusätzlich einen eigenen Zweig mit PR zur Prüfung. Die Vorbereitung eines öffentlichen Dokumentations-PRs und die Umsetzung des Spiels sind unabhängig voneinander möglich.

[Alle Dokumente](../README.md)

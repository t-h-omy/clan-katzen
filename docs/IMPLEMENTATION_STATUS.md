# Implementation checklist

K01–K12 are built and the first day can be played, K13 has not begun. On 2027-01-02 all of it was reviewed and revised against three standing demands of the owner: children learn the game within its first minute, nothing crashes, and a mid-range Android phone keeps 60 pictures a second. Scripts that read like an eight-year-old have run, sneaked and jumped after 44 to 48 seconds, no crash is known, and on a processor half as fast as the one here no picture would come late. Locally that day: 1,865 unit and integration tests, all 329 browser tests in Chrome, and 327 of 329 in Firefox, where the other two test Chromium itself. No child, no real phone and no Safari has tried it yet, see the end of the [handoff](planning/COPILOT_HANDOFF.md). The [test report](planning/TEST_REPORT_02.md) has the evidence. [Package and test trace](design/GDD_REVIEW.md) · [Catalog](design/CONTENT_SPECIFICATION.md) · [Delivery plan](planning/IMPLEMENTATION_PLAN.md) · [Gate status](planning/STATUS.md).

Use pending, implemented, tested or blocked per §20.1. K07–K12 are implemented and not yet tested in this sense: WebKit, the pinned browsers in CI and real devices have not run the game itself, and nobody who does not know the controls has played the day. Split a grouped row when statuses diverge. Link commits and evidence for any change of state. Each chapter inherits every subsection in its trace rows. The [catalog](design/CONTENT_SPECIFICATION.md) defines additional per-record validation for cast, maps, objects, prey and assets. Documentation review earns no implementation credit.

## Packages

| Package | Status | Evidence |
|---|---|---|
| K01 | tested | BUILD-01 locally on 2026-12-29: lint, boundaries, format, types, unit, both base paths in Chromium, Firefox and WebKit, strict remount. GitHub CI not yet observed. |
| K02 | tested | SIM-01 and CONTENT-01 locally on 2026-12-29: replay, snapshot continuation, phase and fact order, leases, bad references, balance against GDD and catalog tables. |
| K03 | tested | SAVE-01, SAVE-02 and the storage part of SAVE-04 locally on 2026-12-29: codec, damage, two generations, migration, import, export, two tabs, write barrier. Reload, tab race and tab close during a write in Chromium only. World triggers follow in K08, position recovery after map changes came with K06. |
| K04 | tested | Rig part of CC-01 and ART-01 locally on 2026-12-29: every option, option pairs, all slice poses in four directions, cell edges, eye sides, coat pairs, provenance. Contact sheets reviewed by the creating agent only. The canvas preview is first shown in a browser in K05, HUD comparison follows in K07. |
| K05 | tested | CC-02, CC-03 and the creator part of UI-01 and UI-02 locally on 2026-12-29 in Chromium, Firefox and WebKit, both base paths: names, separate rolls, reset, draft, cancel, full disk with retry, reload, export and import, guest mode, emulated touch, five sizes × four scales. Keyboard-only run skipped in WebKit. Screenshots reviewed by the creating agent only. No real devices, no screen reader. |
| K06 | tested | MAP-02 and CONTENT-01 locally on 2026-12-29: nine maps, 28 portal ends, walking routes from the camp to every point with room for the whole cat, 20/65 s limits, thorn bypasses, den escape, lure spacing, unseen prey spawns, recovery after a map change in local saves, strict import. Maps reviewed as images by the creating agent only. Not shown in the game before K07. |
| K07 | implemented | Movement, camera, map, pause and input. Locally on 2026-12-31: walking through all 28 passage ends of MAP-01, alone and with two companions, as unit test. UI-01, UI-02 and SIM-04 in Chrome and in the installed Firefox 162, UI-01 and SIM-04 also with software rendering: keys, clicks, several fingers, cancelled pointers, keys and stick in turn, windows, focus return, changed keys, two hidden minutes under nested pauses, all screen and text sizes. A click marks a farther discovered place, a right click on the map a place or a zone (GDD 5.1). Fixes and tests are recorded in the [handoff](planning/COPILOT_HANDOFF.md). Open: WebKit, the pinned browsers in CI, real devices, a screen reader. |
| K08 | implemented | Calendar, weather and active-play needs are implemented. Since 2026-12-30 sleep to dawn, the two-hour nap and rest until the gathering run at the player's den as one authorized session transition with a forecast, warnings about starving and a wake report. The day checkpoint saves at dawn after sleep and at the live 06:00 change, also outside the camp when vitals are safe, otherwise it stays pending. After death the screen names the last checkpoint and the active time lost, loads only the save it names, fades in gently and leads back or to the menu without saving. SIM-02, SIM-03 and a SAVE-03 subset pass as integration tests. A saved night, a fatal night, death and return also pass in Chrome and in the installed Firefox 162. Two review agents checked rules, saving and UX, their findings are fixed. The rest and death UI was viewed on desktop and emulated phone sizes in Chrome by the creating agent only. Tutorial nights follow the quest state since K11. Open: the remaining checkpoint occasions and the gathering itself (K21). |
| K09 | implemented | Since 2026-12-31 prey and herbs can be picked up, carried, dropped, eaten and handed in, the pile is visible in the camp, the sixteen cats eat at noon and in the evening, hunters come home twice a day, prey spoils everywhere at once, the healer gathers and treats, and the morning shows the report of the finished day. Every portion is booked once and every save is checked against its accounts. FOOD-01 to FOOD-04, save and death pass as unit and integration tests. BAL-01 for food ran over 20 seeds × 80 days for five policies and five control questions without a booking error. All targets are met except one outside the target of the GDD: with a hunter missing every third day the worst ten days of one seed bring 143 of 160 meals. A tuning finding is recorded for the owner: with the expected deliveries everybody eats, but the evening stock never reaches the normal value of 24, and the clan hears of low supplies on 70 % of the days. Locally on 2026-12-31: 835 unit and integration tests, all 99 browser cases in Chrome, 93 of 94 in the installed Firefox 162 (the last one waits for a click after a long press that only Chrome sends), 71 of 71 with software rendering and 32 of 32 with a wide font. Two review agents checked rules and UX, their findings are fixed. All 118 planted rule faults and 14 planted input faults are noticed by tests. Evidence is in the [handoff](planning/COPILOT_HANDOFF.md). Open: WebKit, the pinned browsers in CI, real devices, a screen reader. Since K11 the bag also fills by hunting. |
| K10 | implemented | Since 2026-12-31 the first lesson runs from the naming at the high rock to the saved report. The sixteen cats of the clan are visible with their own looks, posts, nests and seats, go to bed, get up, hunt outside and come home in time, and each of them has something to say for the time, the weather, the supplies, the state of the player and what it remembers. A portion can be given in a talk. An arrow leads to the next goal and gives way to the own mark, the questbook keeps goals, finished lessons and achievements, and help explains nine topics with the keys that are set. QUEST-01, QUEST-02 for T01, the sixteen meals, the bound mentor and the first report save pass as unit, integration and browser tests. Locally on 2026-12-31: 1141 unit and integration tests, all 120 browser cases in Chrome, 116 of 117 in the installed Firefox 162 (the last one waits for a click after a long press that only Chrome sends), 117 of 117 with software rendering and 67 of 67 with a wide font. Two review agents checked rules and UX, their findings are fixed, and the fixes were checked by the creating agent. All 183 planted rule faults and 28 planted interface faults are noticed by tests. Evidence is in the [handoff](planning/COPILOT_HANDOFF.md). Open: WebKit, the pinned browsers in CI, real devices, a screen reader. |
| K11 | implemented | Since 2027-01-01 the first day can be played from the new cat to the second morning. Living prey with suspicion, flight and trail, the jump with one contact rule for body, prey and wall, nose, wind, water, T02 with help after three misses, T03 in any sensible order, waiting for the evening, the first-catch checkpoint and the complete data of T04 work. HUNT-01, HUNT-02, FOOD-01 and QUEST-02 for the first day pass as unit, integration and browser tests. Locally on 2027-01-01: 1,442 unit and integration tests, all 203 browser cases in Chrome, 199 of 200 in the installed Firefox 162 (the last one waits for a click after a long press that only Chrome sends), 200 of 200 with software rendering and 149 of 149 with a wide font. The whole first day was played through in Chrome with two different cats. Three separate read-only reviews checked rules, operation and the corrections, their findings are fixed; the last corrections were checked only by the author. Tests notice 368 of 373 planted faults in rules and display, the other five change nothing a player could see. A tuning finding is recorded for the owner: with the start values of GDD §6.2 a cat gets within jumping distance of every species without sneaking. Evidence is in the [handoff](planning/COPILOT_HANDOFF.md). Open: WebKit, the pinned browsers in CI, real devices, a screen reader, players who have never seen the game. |
| K12 | implemented | Since 2027-01-01 the first day has sound, light and its last movements. Four pieces of music, three surroundings and 72 short sounds are built by the program, with mute and four sliders, and whatever is heard can also be seen. Dusk, night and dawn, moonlight on the own cat, sleep, washing, catch, slip and greeting are drawn, and from 360 × 640 px upright and 640 px of width on its side nothing that stays on the screen covers the own cat. SLICE-01, ART-01, CC-05 and SAVE-03 for the first day pass as unit, integration and browser tests, with the whole day from an empty slot played with the keyboard, with keys and fingers and with two thumbs. Locally on 2027-01-01 and 02: 1,702 unit and integration tests, all 240 browser cases in Chrome, 235 of 237 (the other two are for Chromium only) in the installed Firefox 162, 237 of 237 with software rendering and 165 of 165 with a wide font. The [test report](planning/TEST_REPORT_02.md) has the cases, measurements, nine separate read-only reviews and every gap. Open: a player who does not know the controls, somebody who listens to the sounds, WebKit, the pinned browsers in CI, real devices, a screen reader. |

## Requirements

A requirement is tested once all its packages are built and their tests have run. For the others the table names what the first day has of it, the tests that ran for that part and the packages that still follow. QUEST-02 ran for T01–T03, ART-01, PERF-01 and UI-03 for the first day, BAL-01 for food, HIST-01 for A01 and A05, COMBAT-03 for hunger, CC-04 without the warrior name.

| Chapter | System | Status | Built for the first day | Checked with | Open packages |
|---|---|---|---|---|---|
| 1 | VISION | pending | K12 | SLICE-01 | K25 |
| 1 | PILLARS | pending | K12 | SLICE-01 | K16 K28 |
| 1 | TONE | pending | – | – | K20 K26 K28 |
| 1 | RIGHTS | pending | K01 | CONTENT-01 | K15 K21 K26 K28 |
| 1 | SCOPE | pending | K02 | CONTENT-01 | K25 K28 |
| 2 | LOOPS | pending | K12 | SLICE-01 BAL-01 | K19 K25 K28 |
| 2 | FREEDOM | pending | K07 | SIM-04 | K17 K19 |
| 3 | WORLD | pending | K06 K07 | MAP-01 MAP-02 | K23 |
| 3 | ROUTE | pending | K07 | MAP-02 UI-01 UI-02 | K20 |
| 3 | CLOCK | pending | K08 | SIM-02 SIM-03 QUEST-02 | K18 K21 |
| 3 | WEATHER | pending | K08 | SIM-03 BAL-01 ART-01 | K13 K15 K26 |
| 4 | LOOK | pending | K04 K05 | CC-01 CC-05 | K26 |
| 4 | NAME | pending | K05 | CC-02 | K18 |
| 4 | DRAFT | tested | K04 K05 | CC-01 CC-03 UI-02 | – |
| 4 | IDENTITY | pending | K03 K05 | CC-04 CC-05 | K18 K25 |
| 4 | RANK | pending | – | – | K18 |
| 4 | GROWTH | pending | K10 K11 | QUEST-01 QUEST-02 BAL-01 | K14 K15 K18 K19 |
| 5 | INPUT | pending | K07 | UI-01 UI-02 | K20 |
| 5 | MOVE | tested | K07 K08 K09 | MAP-02 SIM-04 BAL-01 | – |
| 5 | FOCUS | pending | K07 K11 | UI-01 HUNT-02 | K14 |
| 5 | CAMERA | pending | K07 | UI-02 UI-03 ART-01 | K14 K26 |
| 6 | SCENT | pending | K11 | HUNT-01 SLICE-01 | K13 |
| 6 | ALERT | pending | K11 | HUNT-01 HUNT-02 | K13 |
| 6 | POUNCE | pending | K11 | HUNT-02 QUEST-01 | K13 |
| 6 | SPECIES | pending | – | – | K13 |
| 6 | POPULATION | pending | – | – | K13 K16 |
| 6 | CARRY | tested | K09 K11 | FOOD-01 FOOD-03 | – |
| 6 | PILE | pending | K09 | FOOD-01 FOOD-02 FOOD-03 FOOD-04 BAL-01 | K16 K19 |
| 7 | NEEDS | pending | K08 | SIM-02 COMBAT-03 BAL-01 | K14 |
| 7 | HEAL | pending | K09 | BAL-01 | K14 K16 |
| 7 | DEATH | pending | K03 K08 | COMBAT-03 SAVE-03 | K14 |
| 8 | STRIKE | pending | – | – | K14 |
| 8 | ENEMY | pending | – | – | K14 K23 K24 |
| 8 | HAZARD | pending | K06 | MAP-02 | K14 K17 |
| 9 | MARK | pending | – | – | K15 |
| 9 | DIPLOMACY | pending | – | – | K15 K21 |
| 9 | INCURSION | pending | – | – | K15 K17 |
| 9 | PATROL | pending | – | – | K16 K19 |
| 10 | CAST | pending | K10 | CONTENT-01 | K16 K21 |
| 10 | ROUTINE | pending | K10, daily rounds | own tests | K16 |
| 10 | BOND | pending | K10, talks and friendship | own tests | K16 K20 |
| 10 | PERSONAL | pending | – | – | K19 K26 |
| 11 | QUEST | tested | K10 | QUEST-01 | – |
| 11 | DAILY | pending | – | – | K19 |
| 11 | EVENT | pending | – | – | K15 K17 |
| 12 | TRAIN | pending | K10 K11 K12 | QUEST-02 SLICE-01 | K18 |
| 12 | LESSON | pending | K10 K11 | CONTENT-01 QUEST-02 ART-01 | K18 K26 |
| 13 | STORY | pending | – | – | K22 K23 K24 |
| 13 | MAIN | pending | – | – | K22 K23 K24 |
| 13 | SCENE | pending | – | – | K21 K22 K23 K24 |
| 13 | MEET | pending | – | – | K21 |
| 13 | ENDLESS | pending | – | – | K24 K25 |
| 14 | PLACES | pending | K06 K09 | CONTENT-01 MAP-02 | K19 |
| 14 | PREFIX | tested | K05 | CC-02 CONTENT-01 | – |
| 14 | TEXT | pending | K10 | CONTENT-01 UI-03 | K16 K20 K24 |
| 14 | HISTORY | pending | K10 | HIST-01 | K25 |
| 15 | ROUTES | pending | K03 K05 | UI-01 SAVE-02 SAVE-04 | K20 |
| 15 | HUD | pending | K07 K12 | UI-02 UI-03 | K20 |
| 15 | SCREENS | pending | K05 K12 | UI-01 UI-02 | K20 K25 |
| 15 | RESPONSE | pending | K12 | SLICE-01 UI-03 ART-01 | K20 K26 |
| 15 | ACCESS | pending | K05 K07 | UI-01 UI-02 UI-03 SIM-04 | K20 K26 |
| 16 | STYLE | pending | K04 K12 | CC-01 ART-01 | K26 |
| 16 | ASSETS | pending | K04 | ART-01 CONTENT-01 | K26 |
| 16 | JUICE | pending | K12 | ART-01 UI-03 PERF-01 | K14 K18 K26 |
| 16 | SOUND | pending | K12 | ART-01 | K26 K27 |
| 17 | PROFILE | pending | K02 K08 | HUNT-01 BAL-01 | K13 K14 K20 |
| 17 | RESCUE | pending | K08 K09 | FOOD-04 SAVE-02 | K13 K16 |
| 17 | TUNING | pending | K09 K12 | BAL-01 | K17 K28 |
| 18 | SLOT | pending | K03 K08 | SAVE-04 | K18 K23 K24 |
| 18 | ROLLBACK | pending | K03 K08 | SAVE-01 SAVE-02 SAVE-03 | K27 |
| 18 | SNAPSHOT | pending | K03 K08 | SAVE-01 SAVE-03 SIM-01 | K25 |
| 19 | STACK | pending | K01 K02 | BUILD-01 | K27 |
| 19 | STEP | tested | K02 K08 | SIM-01 SIM-02 SIM-03 SIM-04 | – |
| 19 | SCHEMA | pending | K02 K03 K10 | CONTENT-01 SAVE-01 QUEST-01 | every package adds its fields |
| 19 | PACKS | pending | K02 K06 | CONTENT-01 MAP-02 | K20 K26 |
| 19 | PERF | pending | K12 | PERF-01 | K26 K27 K28 |
| 20 | PROCESS | pending | K01 | BUILD-01 | K28 |
| 20 | GATES | pending | K01 K12 | BUILD-01 SLICE-01 | K28 |
| 20 | MATRIX | pending | – | – | K28 |
| 21 | RELEASE | pending | – | – | K28 |
| 21 | SOURCES | pending | – | – | K26 K28 |
| 21 | BASELINE | pending | – | – | K28 |

| Chapter | Content ID | Status |
|---|---|---|
| 10 | P01 | pending |
| 10 | P02 | pending |
| 10 | P03 | pending |
| 10 | P04 | pending |
| 10 | P05 | pending |
| 10 | P06 | pending |
| 11 | D01 | pending |
| 11 | D02 | pending |
| 11 | D03 | pending |
| 11 | D04 | pending |
| 11 | D05 | pending |
| 11 | D06 | pending |
| 11 | D07 | pending |
| 11 | D08 | pending |
| 11 | D09 | pending |
| 11 | D10 | pending |
| 11 | D11 | pending |
| 11 | D12 | pending |
| 11 | E01 | pending |
| 11 | E02 | pending |
| 11 | E03 | pending |
| 11 | E04 | pending |
| 11 | E05 | pending |
| 11 | E06 | pending |
| 11 | E07 | pending |
| 11 | E08 | pending |
| 11 | E09 | pending |
| 11 | E10 | pending |
| 11 | E11 | pending |
| 11 | E12 | pending |
| 12 | T01 | tested |
| 12 | T02 | tested |
| 12 | T03 | tested |
| 12 | T04 | pending |
| 12 | T05 | pending |
| 12 | T06 | pending |
| 12 | T07 | pending |
| 12 | T08 | pending |
| 13 | M01 | pending |
| 13 | M02 | pending |
| 13 | M03 | pending |
| 13 | M04 | pending |
| 13 | M05 | pending |
| 13 | M06 | pending |
| 13 | M07 | pending |
| 13 | M08 | pending |
| 13 | M09 | pending |
| 13 | M10 | pending |
| 13 | M11 | pending |
| 14 | A01 | tested |
| 14 | A02 | pending |
| 14 | A03 | pending |
| 14 | A04 | pending |
| 14 | A05 | tested |
| 14 | A06 | pending |
| 14 | A07 | pending |
| 14 | A08 | pending |
| 14 | A09 | pending |
| 14 | A10 | pending |
| 14 | A11 | pending |
| 14 | A12 | pending |

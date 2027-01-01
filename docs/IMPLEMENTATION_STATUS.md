# Implementation checklist

K01–K12 are under way. [Package and test trace](design/GDD_REVIEW.md) · [Catalog](design/CONTENT_SPECIFICATION.md) · [Delivery plan](planning/IMPLEMENTATION_PLAN.md) · [Gate status](planning/STATUS.md).

Use pending, implemented, tested or blocked per §20.1. Split a grouped row when statuses diverge. Link commits and evidence for any change of state. Each chapter inherits every subsection in its trace rows. The [catalog](design/CONTENT_SPECIFICATION.md) defines additional per-record validation for cast, maps, objects, prey and assets. Documentation review earns no implementation credit.

## Packages

| Package | Status | Evidence |
|---|---|---|
| K01 | tested | BUILD-01 locally on 2026-12-29: lint, boundaries, format, types, unit, both base paths in Chromium, Firefox and WebKit, strict remount. GitHub CI not yet observed. |
| K02 | tested | SIM-01 and CONTENT-01 locally on 2026-12-29: replay, snapshot continuation, phase and fact order, leases, bad references, balance against GDD and catalog tables. |
| K03 | tested | SAVE-01, SAVE-02 and the storage part of SAVE-04 locally on 2026-12-29: codec, damage, two generations, migration, import, export, two tabs, write barrier. Reload, tab race and tab close during a write in Chromium only. World triggers follow in K08, position recovery after map changes came with K06. |
| K04 | tested | Rig part of CC-01 and ART-01 locally on 2026-12-29: every option, option pairs, all slice poses in four directions, cell edges, eye sides, coat pairs, provenance. Contact sheets reviewed by the creating agent only. The canvas preview is first shown in a browser in K05, HUD comparison follows in K07. |
| K05 | tested | CC-02, CC-03 and the creator part of UI-01 and UI-02 locally on 2026-12-29 in Chromium, Firefox and WebKit, both base paths: names, separate rolls, reset, draft, cancel, full disk with retry, reload, export and import, guest mode, emulated touch, five sizes × four scales. Keyboard-only run skipped in WebKit. Screenshots reviewed by the creating agent only. No real devices, no screen reader. |
| K06 | tested | MAP-02 and CONTENT-01 locally on 2026-12-29: nine maps, 28 portal ends, walking routes from the camp to every point with room for the whole cat, 20/65 s limits, thorn bypasses, den escape, lure spacing, unseen prey spawns, recovery after a map change in local saves, strict import. Maps reviewed as images by the creating agent only. Not shown in the game before K07. |
| K07 | pending | Movement, camera, map, pause and input. Locally on 2026-12-31: walking through all 28 passage ends of MAP-01, alone and with two companions, as unit test. UI-01, UI-02 and SIM-04 in Chrome and in the installed Firefox 162, UI-01 and SIM-04 also with software rendering: keys, clicks, several fingers, cancelled pointers, keys and stick in turn, windows, focus return, changed keys, two hidden minutes under nested pauses, all screen and text sizes. A click marks a farther discovered place, a right click on the map a place or a zone (GDD 5.1). Fixes and tests are recorded in the [handoff](planning/COPILOT_HANDOFF.md). Open: WebKit, the pinned browsers in CI, real devices, a screen reader. |
| K08 | pending | Calendar, weather and active-play needs are implemented. Since 2026-12-30 sleep to dawn, the two-hour nap and rest until the gathering run at the player's den as one authorized session transition with a forecast, warnings about starving and a wake report. The day checkpoint saves at dawn after sleep and at the live 06:00 change, also outside the camp when vitals are safe, otherwise it stays pending. After death the screen names the last checkpoint and the active time lost, loads only the save it names, fades in gently and leads back or to the menu without saving. SIM-02, SIM-03 and a SAVE-03 subset pass as integration tests. A saved night, a fatal night, death and return also pass in Chrome and in the installed Firefox 162. Two review agents checked rules, saving and UX, their findings are fixed. The rest and death UI was viewed on desktop and emulated phone sizes in Chrome by the creating agent only. Tutorial nights follow the quest state since K11. Open: the remaining checkpoint occasions, the sleep presentation (K12) and the gathering itself (K21). |
| K09 | pending | Since 2026-12-31 prey and herbs can be picked up, carried, dropped, eaten and handed in, the pile is visible in the camp, the sixteen cats eat at noon and in the evening, hunters come home twice a day, prey spoils everywhere at once, the healer gathers and treats, and the morning shows the report of the finished day. Every portion is booked once and every save is checked against its accounts. FOOD-01 to FOOD-04, save and death pass as unit and integration tests. BAL-01 for food ran over 20 seeds × 80 days for five policies and five control questions without a booking error. All targets are met except one outside the target of the GDD: with a hunter missing every third day the worst ten days of one seed bring 143 of 160 meals. A tuning finding is recorded for the owner: with the expected deliveries everybody eats, but the evening stock never reaches the normal value of 24, and the clan hears of low supplies on 70 % of the days. Locally on 2026-12-31: 835 unit and integration tests, all 99 browser cases in Chrome, 93 of 94 in the installed Firefox 162 (the last one waits for a click after a long press that only Chrome sends), 71 of 71 with software rendering and 32 of 32 with a wide font. Two review agents checked rules and UX, their findings are fixed. All 118 planted rule faults and 14 planted input faults are noticed by tests. Evidence is in the [handoff](planning/COPILOT_HANDOFF.md). Open: WebKit, the pinned browsers in CI, real devices, a screen reader. Since K11 the bag also fills by hunting. |
| K10 | pending | Since 2026-12-31 the first lesson runs from the naming at the high rock to the saved report. The sixteen cats of the clan are visible with their own looks, posts, nests and seats, go to bed, get up, hunt outside and come home in time, and each of them has something to say for the time, the weather, the supplies, the state of the player and what it remembers. A portion can be given in a talk. An arrow leads to the next goal and gives way to the own mark, the questbook keeps goals, finished lessons and achievements, and help explains nine topics with the keys that are set. QUEST-01, QUEST-02 for T01, the sixteen meals, the bound mentor and the first report save pass as unit, integration and browser tests. Locally on 2026-12-31: 1141 unit and integration tests, all 120 browser cases in Chrome, 116 of 117 in the installed Firefox 162 (the last one waits for a click after a long press that only Chrome sends), 117 of 117 with software rendering and 67 of 67 with a wide font. Two review agents checked rules and UX, their findings are fixed, and the fixes were checked by the creating agent. All 183 planted rule faults and 28 planted interface faults are noticed by tests. Evidence is in the [handoff](planning/COPILOT_HANDOFF.md). Open: WebKit, the pinned browsers in CI, real devices, a screen reader. The naming has no sound and no own light at night yet (K12). K11 goes on from here. |
| K11 | pending | Since 2027-01-01 the first day can be played from the new cat to the second morning. Living prey with suspicion, flight and trail, the jump with one contact rule for body, prey and wall, nose, wind, water, T02 with help after three misses, T03 in any sensible order, waiting for the evening, the first-catch checkpoint and the complete data of T04 work. HUNT-01, HUNT-02, FOOD-01 and QUEST-02 for the first day pass as unit, integration and browser tests. Locally on 2027-01-01: 1,442 unit and integration tests, all 203 browser cases in Chrome, 199 of 200 in the installed Firefox 162 (the last one waits for a click after a long press that only Chrome sends), 200 of 200 with software rendering and 149 of 149 with a wide font. The whole first day was played through in Chrome with two different cats. Three separate read-only reviews checked rules, operation and the corrections, their findings are fixed; the last corrections were checked only by the author. Tests notice 368 of 373 planted faults in rules and display, the other five change nothing a player could see. A tuning finding is recorded for the owner: with the start values of GDD §6.2 a cat gets within jumping distance of every species without sneaking. Evidence is in the [handoff](planning/COPILOT_HANDOFF.md). Open: WebKit, the pinned browsers in CI, real devices, a screen reader, sound and night light (K12), players who have never seen the game. |
| K12 | pending | |

## Requirements

| Chapter | System IDs | Status |
|---|---|---|
| 1 | VISION, PILLARS, TONE, RIGHTS, SCOPE | pending |
| 2 | LOOPS, FREEDOM | pending |
| 3 | WORLD, ROUTE, CLOCK, WEATHER | pending |
| 4 | LOOK, NAME, DRAFT, IDENTITY, RANK, GROWTH | pending |
| 5 | INPUT, MOVE, FOCUS, CAMERA | pending |
| 6 | SCENT, ALERT, POUNCE, SPECIES, POPULATION, CARRY, PILE | pending |
| 7 | NEEDS, HEAL, DEATH | pending |
| 8 | STRIKE, ENEMY, HAZARD | pending |
| 9 | MARK, DIPLOMACY, INCURSION, PATROL | pending |
| 10 | CAST, ROUTINE, BOND, PERSONAL | pending |
| 11 | QUEST, DAILY, EVENT | pending |
| 12 | TRAIN, LESSON | pending |
| 13 | STORY, MAIN, SCENE, MEET, ENDLESS | pending |
| 14 | PLACES, PREFIX, TEXT, HISTORY | pending |
| 15 | ROUTES, HUD, SCREENS, RESPONSE, ACCESS | pending |
| 16 | STYLE, ASSETS, JUICE, SOUND | pending |
| 17 | PROFILE, RESCUE, TUNING | pending |
| 18 | SLOT, ROLLBACK, SNAPSHOT | pending |
| 19 | STACK | tested |
| 19 | STEP, SCHEMA, PACKS, PERF | pending |
| 20 | PROCESS, GATES, MATRIX | pending |
| 21 | RELEASE, SOURCES, BASELINE | pending |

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
| 12 | T01 | pending |
| 12 | T02 | pending |
| 12 | T03 | pending |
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
| 14 | A01 | pending |
| 14 | A02 | pending |
| 14 | A03 | pending |
| 14 | A04 | pending |
| 14 | A05 | pending |
| 14 | A06 | pending |
| 14 | A07 | pending |
| 14 | A08 | pending |
| 14 | A09 | pending |
| 14 | A10 | pending |
| 14 | A11 | pending |
| 14 | A12 | pending |

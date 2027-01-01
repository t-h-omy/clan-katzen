# Decision register

[GDD v1.1](design/GDD.md) governs product behavior. [Audit](design/GDD_REVIEW.md) records technical resolutions and rationale. The owner approved ADR 0001–0003 and recommendation O2 on 2026-12-29 in the assignment for K01–K12. O2 is the only adopted GDD amendment.

| Record | Decision | Status |
|---|---|---|
| [0001](adr/0001-runtime.md) | Strict TypeScript, headless rules, adapters and candidate compatible toolchain | Accepted 2026-12-29 |
| [0002](adr/0002-time.md) | Calendar versus action time, continuous contacts | Accepted 2026-12-29 |
| [0003](adr/0003-saves.md) | Two generations and stable commit barriers | Accepted 2026-12-29 |
| [O2](design/GDD_REVIEW.md) | Tutorial: awake wait to evening after the report, no second meal for a fed cat, recoverable lesson supply, surplus spawn limits while the clock is held, explicit eating at full hunger | Accepted 2026-12-29 |
| [O1, O3–O5](design/GDD_REVIEW.md) | Creek, markers, event offers and predator assistance | Awaiting owner, needed from K13 |
| [Publication](planning/DEPLOYMENT.md) | Explicit approval and rights clearance for distribution | Closed to publication |

For a new choice record the affected requirement, old and new behavior, alternatives, rationale, evidence, migration consequences, reviewer and status. Use the [ADR template](adr/0000-template.md) for consequential changes. Update GDD and changelog only with approval of product amendments.

## K09 · The worst fed cat eats first

| Field | Content |
|---|---|
| Requirement | [GDD §6.7](design/GDD.md) orders the common meals by priority and leaves ties open. [System rules](architecture/SYSTEMS.md) broke ties by ID. |
| Before | Priority cats, then injured cats, then all others, each group by ID |
| Now | The same groups. Inside a group the cat with the lowest nourishment eats first, the ID settles equal values. |
| Alternatives | ID alone. A start that moves on every day, which ignores who went hungry. |
| Rationale | With IDs alone the same cats miss their meal in every shortage. The last ones by ID are warriors, too weak cats do not hunt, and the pile shrinks further. |
| Evidence | `npm run sim`, 20 seeds × 80 days without any help of the player: 79.4 % of all meals instead of 34.1 %, the worst ten days bring 109 instead of 15 of 160 meals, no cat is ever too weak to hunt instead of 69 days per run. With the expected help nothing changes. |
| Migration | None. Saves carry the nourishment of every cat. |
| Reviewer and status | Technical tie-break by the creating agent, read by a separate review agent. Implemented 2026-12-31. The owner can still reverse it in `mealOrder`. |

## K09 · Smaller technical choices

| Gap | Choice | Reason |
|---|---|---|
| Which hunting ground and which priority belong into the save | Neither. The ground follows from the day, the priority from role and injury at the meal. | A stored copy could contradict its source, for example after an injury at 11:59. |
| Prey in a zone that nobody visits | It spoils and is booked like all other prey, at the same boundary. | GDD §6.7 counts from the day of the catch, whoever owns it. |
| Several pieces dropped at one spot | Each lies on the first free spot beside the others, always in reach. More than 64 per zone are refused. | They would hide each other, and the save stays small. |
| Pile in the world | One picture per three portions, at most 14, the oldest prey pale | Its state is visible without a panel. |
| Weather of a later day in the forecast | Counts as clear | The forecast must not reveal random numbers. |
| Key for the bag in key sets stored before | I, or the first free key if the player uses I for something else | No stored choice is overwritten, and no key does two things. |

## K10 · The naming of T01 counts during the first walk

| Field | Content |
|---|---|
| Requirement | [Objective register](design/CONTENT_SPECIFICATION.md), T01: move 4 s → leader confirms apprentice and mentor → three places → birch. Arrows mean ordered steps. |
| Before | Nothing, no quest existed. |
| Now | All steps stay in this order. Only the answer to the leader already counts while the first step still runs. |
| Alternatives | The leader refuses to speak before the fourth second, or asks a second time. |
| Rationale | The way to the high rock takes less than four seconds. Whoever walks straight to the leader would stand in front of a silent cat, and a decision must not be asked twice. |
| Evidence | `tests/unit/quests.test.ts` and `tests/integration/first-lesson.test.ts` play both orders. A separate review agent played 72 whole lessons with reloads in between. |
| Migration | None. |
| Reviewer and status | Technical choice by the creating agent, read by a separate review agent. Implemented 2026-12-31. |

## K10 · Smaller technical choices

| Gap | Choice | Reason |
|---|---|---|
| When a talk counts | With its last page. Broken off before, it changes nothing. | Friendship, memory and line order must not follow from a press that was meant for something else. |
| Which key answers a question | Enter, a click or a tap on the answer. E only turns pages. | E opened the talk and is easily held or pressed twice. |
| How to give a cat a portion | A second button on the last page of an everyday talk, only for fresh prey and only while the cat has not eaten | No own mode and no menu before every greeting. Prey that spoils the next morning still counts as fresh. |
| Whether a cat fed by hand also eats from the pile | No, it has had its meal of the day. | One meal per cat and day, as the accounts of K09 demand. |
| What happens to a report whose save fails | The report stands, the result page stays until the game is on disk or the player leaves for the main menu. | GDD §18.1 asks for a save after each lesson, and nothing already told may be taken back. |
| Which goal the arrow follows | The player's own mark, then the followed quest. F drops the own mark first. | Whoever marks a place wants to go there now. |
| Where the clan is before the routines of K16 | One post, one nest and, for ceremonies, one seat for each cat, in the content of the cat | The camp is never empty, and the routines only have to replace the posts. |
| Whether the position of a cat decides anything | No. Hunts, meals and the pile are booked as before. | The accounts of K09 stay independent of a blocked way. |
| Saves of earlier packages | On loading they get the lesson of their stage, earlier ones count as done (`src/app/slots/quest-defaults.ts`). | Nobody has to start over. |
| What follows T01 until K11 brings T02 | Free play up to 20:00, then the clock holds as in every unfinished training. The questbook says that the next lesson does not exist yet. | An honest end instead of a lesson that cannot be finished. |
| The mentor during T01 | Bound and waiting at her post, also at night | Architecture rule for quest cats, she must always be in reach. |
| Several news of the clan at once | One after another, 5 s each | A line with three of them takes longer to read and does not fit on small screens. |
| No room for the note about saving beside another message | A disk before that message stands for it | GDD §18.1 asks for a visible disk while a save is due, and no message may end up behind a button. |
| How often the bar of the first steps moves | In 20 steps instead of with each step of the simulation | GDD §19.5 forbids redrawing the display all the time. |

## K11 · What counts early in T02 and T03

| Field | Content |
|---|---|
| Requirement | [Objective register](design/CONTENT_SPECIFICATION.md): T02 follow → scent → sneak → catch → report, T03 return → deposit → offer → eat → talk → sleep. Arrows mean ordered steps. |
| Before | Nothing, neither quest existed. |
| Now | The steps stay in this order. In T02 scent and sneaking count from the start of their step, scent as soon as the nose finds something, the catch from the start of the quest. In T03 everything except the talk and the night counts from the start of the quest. |
| Alternatives | Everything only in its step. Everything from the start, which would skip the two lessons about scent and sneaking. |
| Rationale | Whoever catches the mouse before sneaking has a mouse, and a second one only for the protocol would be wrong. Scent and sneaking have to be tried where the mentor explains them. In T03 nobody shall bring, offer or eat twice because of an order that no rule of the clan demands. |
| Evidence | `tests/integration/first-day.test.ts` and `tests/integration/hunt-play.test.ts` play the day in the given and in other orders, with reloads before every step. |
| Migration | Saves from K05 to K10 get the fields of the hunt and, after T01, the quest T02 (`src/app/slots/hunt-defaults.ts`). |
| Reviewer and status | Technical choice by the creating agent, read by a separate review agent. Implemented 2027-01-01. |

## K11 · Smaller technical choices

| Gap | Choice | Reason |
|---|---|---|
| When another mouse comes | 1.5 s after the last one, while the lesson asks for a scent or a catch. In T03 only while no own fresh piece is in the bag or lies in any zone, and for the offer and the own meal only while the pile holds none. | O2 wants supply that is never lost for good and no surplus. |
| Where it comes | At the first or last stop of its round, at least five tiles away if one of them is | CONTENT_SPECIFICATION asks for a distance of five. The round is authored, so the mouse never appears in a wall. |
| How difficulty, aid and lesson act together | They multiply, the lesson with 0.6 | GDD §17.1 multiplies profile and aid and leaves the lesson open. |
| What “activate scent once” in T02 means | The nose has to be on and find something, prey or herb. It may go on while the cat walks. | Where the cat comes into the sand pit there is nothing to smell. Counting the key alone would teach nothing. |
| Misses that count for the help of the mentor | Only those in the sand pit during the step “Hunt” | A jump on the way, at home or before the lesson has explained the hunt says nothing about it. |
| How often the mentor offers help | After every third miss, once the cat has landed, with other words from the sixth miss on. The misses belong to the save, so loading changes nothing. | An offer, no interruption. Whoever still misses needs it again. |
| How long her panel ignores presses | 1.2 s instead of 0.4 s, and a cat that sneaks goes on sneaking | It comes unasked in the middle of a hunt, where the next jump may already be on its way. |
| Where the arrow leads during the hunt | To the prey until it is there and within five tiles, after three misses all the way. Without anything to eat left it leads back to the hunt. | Within five tiles the prey is in the picture on every screen, and finding it there is the lesson. |
| When the first catch is saved | With the catch itself, also if it comes before its step | GDD §12.1 wants a save after the first successful hunt. Saving with the step lost an early catch. |
| Pressing on an animal | Jumps in its direction, or says that it is too far away | GDD §5.1 names cats and things. A mouse that does not answer would look broken. |
| Tab and the keys of the game | Tab never leads to a button while the cat moves, whichever key changes the target, and every key of the game but Shift, which Shift+Tab needs, gives the focus back to the world | In a hunt the space bar would otherwise press a button. |
| Where a cat can drink | At every place with the sign of water: the pond in the camp and the crossing of the brook | GDD §7 names both. |
| Free jump without prey | 1.5 tiles | No document names a number. Shorter than a hunt, so nobody crosses the map by jumping. |
| A companion behind a closed passage | Comes home. In an open zone it waits where the player has left it. | In saves from K10 Birkenfeder can be out with the hunters when T02 begins, where nobody could fetch her. |
| News that nobody has read before a new day | Are dropped | The report of the morning says the same, and hunters of yesterday would confuse. |
| A saved jump that no longer fits the map | Is dropped when loading | No cat may land inside a wall. |
| A portion from the own bag for a cat with priority | Counts as the offer of T03 | The cat is fed, which is what the lesson is about. |
| How T04 exists before its rules | Complete data, every reference checked, marked `isAhead`: listed, never started, the clock holds at 20:00 of day 2 | MASTERPROMPT_02 asks for the definition, K14 and K18 bring marks and meetings. |
| To whom T04 is reported | Birkenfeder | The GDD names nobody, and she goes along. |
| Saving during a jump or a drink | Waits until it is over, by hand too | A loaded game never begins in the air. The catch itself is saved after the landing. |
| Where a smell comes from | The place within five tiles, farther away only the direction and a trail that lacks the last two seconds | GDD §6.1: no exact position from afar. |
| Key of the jump | Space only while the world has the focus. A click or tap in the display gives it back to the world, Tab does not. | Space also presses buttons. Whoever clicks the task away wants to go on playing. |
| Place of the sixth touch button | “Ziel wechseln” stays there until dodging exists (K14) | No button without an effect. |
| Aids that can be chosen | Hunt and aim assist, the combat assist comes with the fights | The same. |
| Answers that are not possible | Stay visible, locked, with their reason | The player learns what would be possible. |
| Where T03 begins to speak | On the last two pages of the report of T02 | The text of T03 in the content specification follows on that report. Two talks in a row with the same cat would be one too many. |
| The end of T03 | The report of the morning names the finished lesson and the next one | The lesson ends with the night, after which no cat waits for a report. |
| Waiting for the evening | Counts as time awake, hunger and energy fall as in play | Whoever only waits does not rest. |
| Empty bag at the pile | The panel says so, and the task leads back to the hunt | VERTICAL_SLICE asks for the way back. |
| Cats of other clans | Only the one that T04 needs is in the catalog | The others come with their meetings. |
| Where wind drifts through the air | Only in zones in which hunting is possible | It explains the hunt. In the camp it would only be restless. |
| How the world loses color while the cat follows its nose | A translucent haze over the picture | No filter over the whole picture, so slow devices keep their speed. |
| Trail points right at a visible animal | Are left out | They would hide the animal. |
| Prompt of the jump with touch | None, the paw lights up and shows the price | The words would hide the prey, and the paw is where the thumb is. |
| When a delivered piece glides to the pile | Once the panel is closed | Nobody would see it behind the panel. |
| Lower camera on small screens | Where one side is at most 480 px, the cat walks 40 px below the middle | The task box would hide prey in the north. |
| What the display learns about the world | Only which zones have been visited, not their animals | The map must not show prey, and the display must not be drawn again with every step of a mouse. |
| Prey without room after a change of a map | It is removed when loading | A mouse is no reason to refuse a save. |
| Errors in the browser tests | Any error that the page throws fails the test | A crash of the drawing went unnoticed in K10: a cat that had never been near stopped the picture at the next change of zone. |

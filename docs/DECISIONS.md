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

# Changelog

## Unreleased

- K07–K08 in progress: strengthened input, pause, map targets and save recovery. Added calendar, weather and active-play needs. Sleep, nap and rest until the gathering at the player's den with warnings before a harmful rest and a wake report, and a day checkpoint at dawn that waits while vitals are unsafe. The death screen names the last checkpoint and the lost play time, loads only the save it names and fades in gently. A quick second or held press no longer skips it or the wake report. The world map no longer collapses on small screens and opens where the cat is. Every panel ignores presses for its first 0.4 seconds, so a double click on the den no longer starts the night. The pause menu gives the focus back to the game even after a visit to the settings. The keyboard-only browser test no longer races the creator tab change. Full K07 acceptance, the day report, further checkpoint occasions and later packages remain open.
- K06: nine walkable maps, 14 portal pairs, collision, path finding, spawn visibility and a map validator. Local saves move a cat out of a changed wall, imports with such positions are refused.
- K05: main menu, character creation with live preview, name check, separate rolls, difficulty and review, first save, slot management with import and export, guest mode and display settings. The covered title canvas is hidden, which raised software-rendered menus from 18 to 61 frames per second.
- K04: original cats drawn by code from one rig, with all appearance options, nine poses, four directions and portraits, a reviewed table of visible coat pairs, a frame cache and [provenance](LICENSES.md).
- K03: three save slots with two generations each, checksum, strict parser, migration, import and export, guest storage and a write barrier in the session.
- K02: deterministic 20 Hz core with commands, facts, IDs and four random streams, balance configuration, content types with validator, state decoder and new-game factory.
- K01: toolchain with exact versions, app host with one frame driver, CI for both base paths and three browsers, CodeQL and npm Dependabot. CI no longer uploads the build, because artifacts of a public repository need rights clearance.
- Imported the planning archive and recorded owner approval of ADR 0001–0003 and tutorial amendment O2.

- Added [Masterprompt 02](docs/planning/MASTERPROMPT_02.md) for the first playable day and [reviewed six GitHub pull requests](docs/planning/GITHUB_REVIEW.md).
- Repository bootstrap and development governance.
- Completed the Masterprompt 01 planning review against the unchanged GDD v1.1. Added [requirements and open choices](docs/design/GDD_REVIEW.md), [architecture decisions](docs/DECISIONS.md), system and catalog contracts, UX and asset specifications.
- Defined the [first playable](docs/planning/VERTICAL_SLICE.md), implementation packages, verification and publication gates. Recorded [independent reviews and planning checks](docs/planning/REVIEW_REPORT.md). Game implementation and deployment remain pending.

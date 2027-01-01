# Verification

[Test plan and fixtures](TEST_PLAN.md) · [Executed planning checks](../planning/REVIEW_REPORT.md) · [Executed checks of the first day](../planning/TEST_REPORT_02.md)

| Folder | What runs there |
|---|---|
| `tests/unit` | Rules, content, saves, drawing, sound and single windows without a browser. `world-scene.test.ts` runs the real scene on a stand-in for Phaser (`tests/fixtures/phaser.ts`). |
| `tests/integration` | The real game from the first step on, with a browser only where the page is drawn. `first-day.test.ts` plays the lessons and their fault branches, `acceptance.test.ts` has CC-05 and SAVE-03. |
| `tests/e2e` | The production build in a browser, steered with keys, clicks and fingers. `slice.spec.ts` plays the whole first day, `display.spec.ts` looks on hundreds of screens for anything that covers the own cat, so it keeps no trace of a failure, only the name of the screen. `ear.ts` recognises every sound that leaves the page. Two files need the dev server. |
| `tests/fixtures` | Running games and saves at every point of the first day. |

`npm test` runs the first two, `npm run build` and `npm run test:e2e` the third. A run on your own computer keeps a trace and a picture of every failure in `test-results`. The CI records no trace, because it may not upload one ([rights](../planning/DEPLOYMENT.md)).

[Documentation index](../README.md)

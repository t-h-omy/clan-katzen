# ADR 0001 · One browser runtime with pure rules

Status — accepted by the repository owner on 2026-12-29 for K01–K12.

## Context

[GDD §19](../design/GDD.md) requires local deterministic play, German DOM controls, canvas performance and headless simulation. The initial source README is illustrative.

## Decision

Use the GDD tree and [one coordinator](../architecture/ARCHITECTURE.md) in strict TypeScript. Inject validated catalogs and isolate Phaser 3, React and storage behind core ports. Use ESM, bundler resolution, explicit DOM and Node project boundaries, noEmit, no unchecked indexed reads, and no global event bus. Build local offline packs with Vite and an explicit worker to control activation and cache ownership.

Official documentation observed 2026-12-29 gives these candidate lines. Resolve and pin **exact** mutually compatible patches and type packages in K01, including the Node 24 patch, npm version and lockfile. No packages installed or compatibility test claimed.

| Candidate | Compatibility assessment |
|---|---|
| Node 24 + Vite 8.4 | Keep repository Node major, still [LTS](https://nodejs.org/en/about/previous-releases). Meets [Vite requirements](https://vite.dev/guide/) on its [regular patch line](https://vite.dev/releases). Check plugin-react peer range before pinning. |
| React and react-dom 19.3 | Match [current stable line](https://react.dev/versions) and types, test strict remount cleanup. |
| Phaser 3.90.0 | Pin the [3.x release](https://phaser.io/download/release/v3.90.0) per product contract. [Latest stable](https://phaser.io/download/stable) was 4.3.0. Treat a major upgrade as a separate review of rendering, input, types and mobile behavior. Check maintenance and advisories at scaffold. |
| TypeScript 6.0, ESLint 10 | [TypeScript](https://www.typescriptlang.org/) advertises 7.1. Prefer one compiler within [typescript-eslint's documented range](https://typescript-eslint.io/users/dependency-versions/) below 6.1 and supported ESLint major. Node 24 meets [lint requirements](https://eslint.org/docs/latest/use/getting-started). Revisit if peer support changes. |
| Vitest 5.1, Playwright 1.66 | [Vitest patch line](https://vitest.dev/releases) and [engine requirements](https://vitest.dev/guide/) fit Vite 8 and Node 24. [Playwright notes](https://playwright.dev/docs/release-notes) and [platform matrix](https://playwright.dev/docs/intro) support current Node 24 patches on supported Ubuntu. Match browser binaries to package. |

## Alternatives

A custom renderer expands mobile/input maintenance. Phaser physics as authority would couple replay to rendering. A worker thread adds synchronization cost before measurement. Reconsider only with profiler evidence.

## Consequences

One client bundle, explicit adapters, typed decoder and worker maintenance. Recheck all package metadata and advisories before adopting. Resolve conflicting peers within supported lines, never force dependency resolution or silence type checks.

## Validation

K01 builds both bases and runs a strict remount smoke, headless import test and browser startup. K27 verifies offline updates on the production artifact. See [test plan](../testing/TEST_PLAN.md).

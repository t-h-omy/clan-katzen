# Asset provenance

One row per asset or generated family, required before import by the [asset manifest](docs/art/ASSET_MANIFEST.md). Checksums are SHA-256. A test compares them with the current generator, so update the row together with the art.

## CAT: player and clan cats, portraits

| Field | Value |
|---|---|
| Revision | 1 |
| Creator | Drawn by code written for this project by Claude, commissioned by @t-h-omy |
| Source | `src/game/presentation/cat/{palette,pose,render}.ts`, no imported pictures or third-party material |
| Created | 2026-12-29 |
| License | None granted yet. The repository has no license, the owner decides |
| Redistribution and derivatives | Original work for this repository. Release needs the owner's clearance |
| Transformations | Rendered at runtime from code. Review sheets: `node scripts/assets/contact-sheets.ts` |
| Attribution | None required |
| Review | Self-review by the creating agent on 2026-12-29. Owner review open |
| Approval scope | Development only, no publication |
| Source checksum | `39c924d5217adac5e9c6ecaa439b497535775cb56c8ae35dbf7df8a76b3de656` |
| Output checksum | `e64f27dbaf2691cd4802175656783d0af98a67b134837fe091aba1571d7f6350` |

`node scripts/assets/cat-checksums.ts` prints both checksums. The output covers the default cat in all poses and directions and one portrait per option.

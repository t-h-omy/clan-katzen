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

## WORLD: ground, scenery, prey and herbs

| Field | Value |
|---|---|
| Revision | 2: prey and herbs added |
| Creator | Drawn by code written for this project by Claude, commissioned by @t-h-omy |
| Source | `src/game/presentation/world/{noise,ground,sketch,props,things}.ts`, no imported pictures or third-party material |
| Created | Ground and scenery 2026-12-29, prey and herbs 2026-12-31 |
| License | None granted yet. The repository has no license, the owner decides |
| Redistribution and derivatives | Original work for this repository. Release needs the owner's clearance |
| Transformations | Rendered at runtime from code. Review sheets `world-props` and `world-things`: `node scripts/assets/contact-sheets.ts` |
| Attribution | None required |
| Review | Self-review by the creating agent on 2026-12-31. Owner review open |
| Approval scope | Development only, no publication |
| Source checksum | `dfedb0e483f58ce30fefe2628a139cbbf9c2e1244f68478cbeed46003bb7b9a1` |
| Output checksum | `9016df2fc95326b1fde88f7cf16fba73045ede7f925c24c6761817af143af7d7` |

`node scripts/assets/world-checksums.ts` prints both checksums and the one of the icons. The output covers a floor with all grounds, every piece of scenery in all variants, and prey and herbs fresh and old.

## ICONS: symbols of the game screen

| Field | Value |
|---|---|
| Revision | 2: symbols for the bag and for prey that spoils soon |
| Creator | Written as vector paths for this project by Claude, commissioned by @t-h-omy |
| Source | `src/ui/game/icons.tsx`, no icon set or third-party material |
| Created | 2026-12-29, extended 2026-12-31 |
| License, rights and scope | As for the world pictures |
| Review | Self-review by the creating agent on 2026-12-31. Owner review open |
| Source checksum | `6a4f8676646e132b38b5fc1f2e65fe0128f20f2d4ff7bc1014e31b13736723a4` |

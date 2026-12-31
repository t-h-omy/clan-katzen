# Asset provenance

One row per asset or generated family, required before import by the [asset manifest](docs/art/ASSET_MANIFEST.md). Checksums are SHA-256. A test compares them with the current generator, so update the row together with the art.

## CAT: player and clan cats, portraits

| Field | Value |
|---|---|
| Revision | 2: kits added, grown cats unchanged |
| Creator | Drawn by code written for this project by Claude, commissioned by @t-h-omy |
| Source | `src/game/presentation/cat/{palette,pose,render}.ts`, no imported pictures or third-party material |
| Created | 2026-12-29, kits 2026-12-31 |
| License | None granted yet. The repository has no license, the owner decides |
| Redistribution and derivatives | Original work for this repository. Release needs the owner's clearance |
| Transformations | Rendered at runtime from code. Review sheets: `node scripts/assets/contact-sheets.ts` |
| Attribution | None required |
| Review | Self-review by the creating agent on 2026-12-31. Owner review open |
| Approval scope | Development only, no publication |
| Source checksum | `cc79868766457e705cd75963e5aea7aff0a2bfd8a9bbaf34da04685d153e417b` |
| Output checksum | `5df244b3463488fe58e25021b9504519cf8bf9dfefc6d3b68542eff5abbbb8a7` |

`node scripts/assets/cat-checksums.ts` prints both checksums. The output covers the default cat as a grown cat and as a kit in all poses and directions, one portrait per option and one of a kit. The sheets `cast-1` and `cast-2` show all 16 cats of the clan.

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
| Revision | 3: symbols for both ranks and for folding the task |
| Creator | Written as vector paths for this project by Claude, commissioned by @t-h-omy |
| Source | `src/ui/game/icons.tsx`, no icon set or third-party material |
| Created | 2026-12-29, extended 2026-12-31 |
| License, rights and scope | As for the world pictures |
| Review | Self-review by the creating agent on 2026-12-31. Owner review open |
| Source checksum | `26bdab93432449c5a56c87a89143177b4910660cffb8dbcca81636ac53e99c23` |

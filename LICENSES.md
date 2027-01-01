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

## WORLD: ground, scenery, prey, herbs and signs

| Field | Value |
|---|---|
| Revision | 3: living mouse and the signs of the hunt added |
| Creator | Drawn by code written for this project by Claude, commissioned by @t-h-omy |
| Source | `src/game/presentation/world/{noise,ground,sketch,props,things,critters,signs}.ts`, no imported pictures or third-party material |
| Created | Ground and scenery 2026-12-29, prey and herbs 2026-12-31, living mouse and signs 2027-01-01 |
| License | None granted yet. The repository has no license, the owner decides |
| Redistribution and derivatives | Original work for this repository. Release needs the owner's clearance |
| Transformations | Rendered at runtime from code. Review sheets `world-props`, `world-things` and `world-critters`: `node scripts/assets/contact-sheets.ts` |
| Attribution | None required |
| Review | Self-review by the creating agent on 2027-01-01. Owner review open |
| Approval scope | Development only, no publication |
| Source checksum | `d740a82d37a6e63caf52d2fb6b7960cf7bdf3b049f525b0768dbf89bada4d988` |
| Output checksum | `770f0070bb907c60e6c6d3f319cdef752c16075d5ad5fa7560b86e54767a32de` |

`node scripts/assets/world-checksums.ts` prints both checksums and the one of the icons. The output covers a floor with all grounds, every piece of scenery in all variants, prey and herbs fresh and old, and every picture of living prey. Signs such as the arc of a jump, scent, wind and marks are drawn anew for every frame, so only the source stands for them.

## ICONS: symbols of the game screen

| Field | Value |
|---|---|
| Revision | 4: nose, wind, scents and a ring for interacting added |
| Creator | Written as vector paths for this project by Claude, commissioned by @t-h-omy |
| Source | `src/ui/game/icons.tsx`, no icon set or third-party material |
| Created | 2026-12-29, extended 2026-12-31 and 2027-01-01 |
| License, rights and scope | As for the world pictures |
| Review | Self-review by the creating agent on 2027-01-01. Owner review open |
| Source checksum | `c4a0a1c2ae75e68b0b8cb5fc76b35b2318b52c19ee5c30f6784d891539c54480` |

# Asset provenance

One row per asset or generated family, required before import by the [asset manifest](docs/art/ASSET_MANIFEST.md). Checksums are SHA-256. A test compares them with the current generator, so update the row together with the art.

## CAT: player and clan cats, portraits

| Field | Value |
|---|---|
| Revision | 3: a greeting and turning ears added, everything else unchanged. Since 2027-01-02 the same pictures are painted three times as fast |
| Creator | Drawn by code written for this project by Claude, commissioned by @t-h-omy |
| Source | `src/game/presentation/cat/{palette,pose,render}.ts`, no imported pictures or third-party material |
| Created | 2026-12-29, kits 2026-12-31, greeting and ears 2027-01-01 |
| License | None granted yet. The repository has no license, the owner decides |
| Redistribution and derivatives | Original work for this repository. Release needs the owner's clearance |
| Transformations | Rendered at runtime from code. Review sheets: `node scripts/assets/contact-sheets.ts` |
| Attribution | None required |
| Review | Self-review by the creating agent on 2027-01-01. Owner review open |
| Approval scope | Development only, no publication |
| Source checksum | `02e192b3a67fd9279c2290ea52efc43fd1c40e894b411d3ff7dc13c483c68a75` |
| Output checksum | `42c131092ac8ae89f4e9f9bf361de65fe6a153b0ae40c03ee1d8673dac751a54` |

`node scripts/assets/cat-checksums.ts` prints both checksums. The output covers the default cat as a grown cat and as a kit in all poses and directions, one portrait per option and one of a kit. The sheets `cast-1` and `cast-2` show all 16 cats of the clan.

## WORLD: ground, scenery, prey, herbs, signs and light

| Field | Value |
|---|---|
| Revision | 4: light of the day, moonlight on the own cat, prints, falling leaves, and ground and wood beside each map added. Since 2027-01-02 the same floor comes in pieces, and signs are drawn from triangles alone |
| Creator | Drawn by code written for this project by Claude, commissioned by @t-h-omy |
| Source | `src/game/presentation/world/{noise,ground,sketch,props,things,critters,signs,light,moon,glow,footfall,body,brush}.ts`, no imported pictures or third-party material |
| Created | Ground and scenery 2026-12-29, prey and herbs 2026-12-31, living mouse, signs and light 2027-01-01 |
| License | None granted yet. The repository has no license, the owner decides |
| Redistribution and derivatives | Original work for this repository. Release needs the owner's clearance |
| Transformations | Rendered at runtime from code. Review sheets `world-props`, `world-things` and `world-critters`: `node scripts/assets/contact-sheets.ts` |
| Attribution | None required |
| Review | Self-review by the creating agent on 2027-01-01. Owner review open |
| Approval scope | Development only, no publication |
| Source checksum | `b8d779295b8dc232aae1084cdc7bb06a1945e361e8f868a8daff3e48e3a52227` |
| Output checksum | `e03baded8e9895979cbbe30a0368e6eef8b0c083df741f78bc47b0f9fe759be8` |

`node scripts/assets/world-checksums.ts` prints both checksums and those of the icons and the screens. The output covers a floor with all grounds, every piece of scenery in all variants, prey and herbs fresh and old, and every picture of living prey. Signs such as the arc of a jump, scent, wind and marks are drawn anew for every frame, and so are prints, leaves, fireflies and the light of the day. The moonlight is a line that follows from the picture of the cat. Only the source stands for them.

## ICONS: symbols of the game screen

| Field | Value |
|---|---|
| Revision | 5: a dice for a random name and a random cat added |
| Creator | Written as vector paths for this project by Claude, commissioned by @t-h-omy |
| Source | `src/ui/game/icons.tsx`, no icon set or third-party material |
| Created | 2026-12-29, extended 2026-12-31, 2027-01-01 and 2027-01-02 |
| License, rights and scope | As for the world pictures |
| Review | Self-review by the creating agent on 2027-01-02. Owner review open |
| Source checksum | `47f693559dc7d64bb569266edc12f12dab85a259610c3cc298acd5bf349d09ae` |

## SCREENS: title picture and maps

| Field | Value |
|---|---|
| Revision | 1: forest behind the menu, small and large map. Since 2027-01-02 the small map keeps its picture outside the graphics card |
| Creator | Drawn by code written for this project by Claude, commissioned by @t-h-omy |
| Source | `src/game/presentation/title-scene.ts`, `src/ui/game/{Minimap,WorldMap}.tsx`, no imported pictures or third-party material |
| Created | 2026-12-29, maps extended 2026-12-31 |
| License, rights and scope | As for the world pictures |
| Review | Self-review by the creating agent on 2027-01-01. Owner review open |
| Source checksum | `a34c43996f5d3e81887606ea005a916e370a395408836d99b5697958fb91e076` |

## SOUND: music, surroundings and short sounds

| Field | Value |
|---|---|
| Revision | 1: four pieces of music, three surroundings, 72 short sounds |
| Creator | Composed as notes and built as sound by code written for this project by Claude, commissioned by @t-h-omy |
| Source | `src/game/presentation/sound/{tape,instruments,score,effects,ambience,library}.ts`, no recordings, samples, imported notes or third-party material |
| Created | 2027-01-01 |
| License, rights and scope | As for the world pictures |
| Transformations | Rendered from code in a worker of the browser when the game needs it, 24 kHz. Pictures of all sounds and WAV files for listening: `node scripts/assets/sound-sheets.ts <folder>` |
| Attribution | None required |
| Review | Measured and seen as pictures by the creating agent on 2027-01-01, which cannot listen. Nobody has heard them yet. Owner review open |
| Source checksum | `bc270cc3213905f4120810b941764d5ded5e0f53231c7fa023d586aa342b2894` |
| Output checksum | `0eb85fbf07d378ea07a576a07886ec296a6a17aeaecb932cc53c13772e3a93d0` |

`node scripts/assets/sound-checksums.ts` prints both checksums. The output covers all 79 sounds with the 16 bits of a sound file.

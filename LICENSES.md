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
| Revision | 5: a ball of moss in eight pictures, the board with „DU“, the arrow on the ground and flying moss added. Before it the same floor in pieces, and signs from triangles alone. Later the same day bushes and ferns moved onto the exact line of their row, their pictures are unchanged |
| Creator | Drawn by code written for this project by Claude, commissioned by @t-h-omy |
| Source | `src/game/presentation/world/{noise,ground,sketch,props,things,critters,ball,signs,light,moon,glow,footfall,body,brush}.ts`, no imported pictures or third-party material |
| Created | Ground and scenery 2026-12-29, prey and herbs 2026-12-31, living mouse, signs and light 2027-01-01, ball of moss 2027-01-02 |
| License | None granted yet. The repository has no license, the owner decides |
| Redistribution and derivatives | Original work for this repository. Release needs the owner's clearance |
| Transformations | Rendered at runtime from code. Review sheets `world-props`, `world-things`, `world-critters` and `world-ball`: `node scripts/assets/contact-sheets.ts` |
| Attribution | None required |
| Review | Self-review by the creating agent on 2027-01-01. Owner review open |
| Approval scope | Development only, no publication |
| Source checksum | `68034eada9a8052306d73f72421759cbae4d4c659ea6e661b24a17df1f7391a4` |
| Output checksum | `bdb12a9448a5645f0228386705a7ea0784893359c467910c44321f2569735ec4` |

`node scripts/assets/world-checksums.ts` prints both checksums and those of the icons and the screens. The output covers a floor with all grounds, every piece of scenery in all variants, prey and herbs fresh and old, every picture of living prey, and each turn of the ball of moss. Signs such as the arc of a jump, scent, wind, the board with „DU“ and marks are drawn anew for every frame, and so are prints, leaves, fireflies and the light of the day. The moonlight is a line that follows from the picture of the cat. Only the source stands for them.

## ICONS: symbols of the game screen

| Field | Value |
|---|---|
| Revision | 6: a hand that shows how to pull the stick added. Before it a dice for a random name and a random cat |
| Creator | Written as vector paths for this project by Claude, commissioned by @t-h-omy |
| Source | `src/ui/game/icons.tsx`, no icon set or third-party material |
| Created | 2026-12-29, extended 2026-12-31, 2027-01-01 and 2027-01-02 |
| License, rights and scope | As for the world pictures |
| Review | Self-review by the creating agent on 2027-01-02. Owner review open |
| Source checksum | `14cc6d70910a55d137405730b7ae32f54b33362a84fe52a6f7ce18cbdeba14cb` |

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

# Planned asset manifest

Quantities are minimum production requirements, zero files delivered in planning. [Art contract](ART_DIRECTION.md) · [catalog](../design/CONTENT_SPECIFICATION.md) · [rights gate](../planning/DEPLOYMENT.md) · [test evidence](../testing/TEST_PLAN.md).

| Key family | Release minimum and contract |
|---|---|
| cat.part | 3 builds × 2 lengths, 2 ear shapes, 3 tails, 8 base textures, 5 patterns, 7 solid pattern palettes, 5 markings, 5 eye colors independently per side. 29 named NPC looks + player, shared rig, matching head portraits for all 30. |
| cat.pose | N/E/S/W × (idle 4, walk 6, run 6, crouch 4, pounce 5, attack 5, dodge 4, eat 4, mark 4, sleep 2, groom 4, hurt 2, sit 2, retreat 4) = 224 logical frames per base sequence set. All required layers address every applicable frame. Mirror only after anatomy test. |
| prey | 8 silhouettes × idle/walk/flee/caught × 4 directions × 2–4 frames, ≥256 logical cells. Bird escape distinct. |
| predator | fox and badger × idle/walk/run/telegraph/strike/retreat/hurt × 4 directions × 3–6 frames, ≥168, plus leap/area variants with matching tells. |
| tile | grass, soil, sand, leaves, snow, shallow water, deep water, stone, path, marsh each ≥4 variants (≥40), transition edges additionally ≥4, four seasonal palettes. |
| prop | ≥40 distinct reusable sprites. Allocate 8 trees, 6 shrubs/ferns, 4 roots/rocks, 4 reeds/fungi, 4 nests/pile states, 6 herbs/moss/feather, 4 markers/signs, 4 camp landmarks, one ball of moss in 8 turns for the first lesson. Collision and cover metadata per instance. |
| ui | ≥32 original vectors. Allocate 4 vitals, 3 clock, 5 weather, 4 roles, 3 quest, 3 marker, 6 actions, 2 inventory, map and achievement. Plus any distinct required hints, contrast masks, 192 and 512 install icons and maskable variant. |
| illustration | 1 title, 6 personal stills, 1 finale plus seasonal transition compositions. No generated likeness of protected characters. |
| fx | four scent shapes, two alert levels, attack arc, strip, cone, circle, wind, dust, leaves, snow, rain, fog, friendship, impact, deposit and marker wave. Reuse atlases, ≤150 visible particles. |
| music | 5 original seamless loops for camp, forest, night, danger, ceremony/finale, plus seasonal cues and mentor reprise. |
| sfx | 25 named minima covering the ≥24 requirement. Four steps (soil, grass, stone, snow), sneak, sprint, leap, hit, dodge, catch, miss, scent, mark, rain, wind, water, birds, owl, three cat calls, menu, quest, success, warning. Add growl, swipe, rustle and bond cues for feedback. |

## Production and sign-off

1. K04 art owner makes original vector masters and frame anchors with deterministic repository generators or hand-authored PNGs. K11 supplies lesson prey, K12 the slice pack, K13–K25 each new entity, scene and sound with its package. K26 audits the whole library. No service, manual download or network token needed to rebuild.
2. Before import require a provenance row per key or homogeneous generated family with ID, revision, creator, source path/URL, creation date, license and version, evidence of redistribution/derivative rights, transformations, attribution text, reviewer, approval scope and source/output checksums. Bind generator outputs to input records. Track in future LICENSES.md and credits. Unknown rights block inclusion and publication, even for free assets. Original fan artwork still needs separate setting clearance.
3. Build from checked-in masters. Validate dimensions, poses, mask overlap, anchors and unique stable atlas IDs. Pack with edge padding, deduplicate identical frames, separate shared from zone-specific packs, verify generated hashes on repeat build. Author original loops/effects locally, trim loop points, normalize without clipping, provide tested browser-decodable formats. Record encoded bytes and decoded peaks.
4. Proposed transfer budget ≤5 MB app/data, ≤10 MB graphics, ≤13 MB audio, ≤2 MB shell/other offline. Precache complete build ≤30 MB, first usable screen ≤15 MB compressed. Measure actual headers and cache entries. Reduce decorative variants, share masks and compress loops before cutting any required content.
5. Reject missing IDs, unreadable poses, foot sliding, clipping, silhouette confusion, muddy scaling, loop clicks or absent cues. Review contact sheets, in-game footage and silent/reduced-motion parity. Optional asset failures can use approved in-pack equivalents, never debug blocks. Required missing assets fail build, runtime critical failure pauses with retry. Rights review covers setting, names, title and text in addition to assets.

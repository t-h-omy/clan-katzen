# Art, sound and response

Design targets for [GDD §16](../design/GDD.md). See the [production inventory](ASSET_MANIFEST.md), [interface](../ux/UI_UX_GUIDELINES.md), [slice](../planning/VERTICAL_SLICE.md) and [visual tests](../testing/TEST_PLAN.md). No assets or rights are implied by this plan.

## View and shape language

Use a fixed three-quarter overhead view, soft stepped contours, short clusters of pixels for fur and negative space between legs. Keep head, ears, shoulder and hip movement distinct, spine flex on run, hind-leg compression before pounce, paws land on contact. Silhouette and posture carry intent before texture. No blood or explicit death pose. Use 32 px tiles, cats about 24×32 logical px with tail overflow. Feet anchor depth sorting by y then ID. Keep tile silhouettes distinct from walkable shadows. Paint raised root edges, deep water rim, dry crossings and warning tracks. Walkable cover moves, trunks stay solid. Cut canopy alpha to 0.30 over player or relevant target. Dens stay open.

Camp sand/gold with warm bounce, Oak fern green, Pine cool needles, Creek/River blue-green with broken highlights, Wind dry grass, Shadow muted violet-grey. Clearing uses four recognizable crowns. Swap foliage and ground palettes and small details across bloom, dense leaf, falling leaf and snow, preserving nav geometry. Grade dawn/dusk/night with luminance floor under actors, winter dusk 16:30–18:30. Clear/cloudy value shifts, diagonal rain, low fog and snow settle over five seconds. Keep icons, tells and wind direction above weather. No color-only hostility.

Default 24×13.5 tiles at 16:9. Zoom 0.85/1/1.2, bound follow offset and apply the [conservative visibility rule](../architecture/SYSTEMS.md), clamp at map limits, follow with 120 ms time constant, ≤1.5 tiles forward, no rotation. Motion ease 80 ms cosmetic only. Snap on transfer/load. Use nearest-neighbour with aligned screen-space edges at integer scale, pre-rasterized higher-density edges and consistent pixel snapping for fractional zoom. Test pans at all three zooms. Shake never changes pointer conversion or hit testing.

## Cat compositor

One authored pose sheet per compatible part and shared frame manifest. Define pelvis/root, chest, head, both eyes, ear bases, tail socket and four paw anchors in local pixels. Bake matching back and front occlusion masks. Depth order far legs/tail behind → silhouette for body and coat length → base or two-tone tortoiseshell → pattern clipped to coat → white markings → near legs, face, ears and front tail using matching masks → anatomical eyes → optional contrast rim. Keep attachment seams beneath overlaps. West mirrors east only with left/right anatomy and asymmetric markings remapped. South is front. For diagonals use nearest cardinal with horizontal tie, preserve logical eight-way facing.

Cache composited frames by appearance hash, rig revision, direction, pose and frame. Reuse shared indexed masks and palette lookup, never precompute the Cartesian product. Pin visible actors, evict least-recently-used unused textures. Preview uses the world compositor at native and enlarged size, portrait uses matching head layers, consistent side-specific eyes. Regenerate dirty layers locally by next paint. Never change collision for stocky/long fur. Proposed swatch acceptance requires visible non-solid boundaries against every affected base tone, including tortoiseshell. Use a two-tone seam where needed, disallow indistinguishable pairs with reason, ensure every palette remains usable. Version an 8×7 reviewed compatibility table, reject identical single tones, review both tortoiseshell tones at native size, bypass only for solid and use only legal pairs in randomization. Check all options and pairwise extremes in motion.

K04 implements this contract with one rig drawn by code instead of authored pose sheets. Depth comes from the rig, so no occlusion masks are baked, and west is rendered rather than mirrored. The reviewed table is `COAT_PAIRS` in `src/game/core/creator.ts`: identical colors, black with brown, and white, silver and cream among each other are disallowed as too close. Tortoiseshell also excludes black, brown and ginger, which merge with one of its two tones.

K10 adds the cats of the clan to the same rig: 16 fixed looks in `src/game/content/npcs.ts`, all distinct at native size, elders and warriors from the same options as the creator. Kits use a smaller body with a large head and short legs. Resting poses are sitting, washing, sleeping and eating. A triangle in amber with an ink border floats above the cat with whom the quest goes on, a shape of its own beside the ring of the current target.

K11 adds living prey and the signs of the hunt. All eight kinds are drawn by code in `src/game/presentation/world/critters.ts`, standing, walking, fleeing and sitting up, in four directions. Signs are drawn in `signs.ts` as amber shapes with an ink border: dots and an arc for the jump, one exclamation mark for an animal that listens, two orange ones leaning apart for one about to run. Dots mark the smell of prey, leaves that of herbs, small arrows around the cat their direction. Pale streaks drift where the air carries every scent. The world loses some color while the cat follows its nose. Less motion stops what flutters and freezes, every sign stays.

## Interface tokens

System sans-serif, body 16/24 CSS px, dialogue desktop 18/26, titles 24/30. Space scale 4/8/12/16/24, radius 8, 2 px icon strokes on 24 grid, two-layer 3 px focus rim. Opaque bark #20271F, parchment #FFF4DC, amber focus #FFD56B on bark, ink #17241E on parchment. HP heart, stamina bolt, hunger prey, energy moon each have icon, number and label. Bar colors on bark with explicit text outside. Separate high-contrast variants. Scent dots for prey, triangles for foreign, leaves for herbs, star for quest. Check text contrast and outline against real scenery, including snow.

## Feedback score

All timings use presentation time except gameplay durations controlled by the session. On command acknowledge press next paint, acceptance or rejection by next committed tick, timed outcomes only on completion. No anticipated success before mutation. Keep tells and decision affordances at full strength under budget pressure. One-shot cues deduplicated by fact ID.

| Moment | Visible response | Sound and duration |
|---|---|---|
| Walk/run/sneak | alternate paws, bend grass, dirt/snow ≤6 particles/s, lower body and slow tail in sneak | contact-synced material steps, softer crouch and music duck, stop on halt |
| Scent, alert | desaturate and draw symbol trail over 150 ms, head turn and two-stage attention icon | air onset, warning only on thresholds |
| Pounce | coil, launch, stretch then land, 4–8 leaves and label on success, small dust slip on miss | soft catch, 60 ms presentation freeze and 500 ms feedback, miss thump 300 ms |
| Attack/dodge | readable cone or strip, pose and icon before impact, edge direction even behind HUD, clean evade rim and two dust trails | growl then swipe, whoosh 200 ms, damped hit 45 ms visual stop and ≤2 px shake |
| Delivery/mark | after atomic deposit animate piece to taller stack 350 ms, mark wave synchronized to 1.2 s completion | rustle/purr, separate marker cue |
| Social | ears/tail and bond glyph on tier change, 5–10 gather at high rock, light and name/rank held legibly | warm chime, original motif and group mews, promotion 8–12 s |
| Vigil, season, finale | moon and three observations, season illustration and leaf change, actual history montage | wind/owl 30 s vigil, 3 s seasonal motif, mentor reprise 15–25 s finale |

After 8 s idle allow grooming/ear motion, interrupt immediately. Reduced motion removes stop, shake, flash, auto preview and camera sweep, substitutes static rim and icons, lowers particles and shortens vigil to 5 s plus decisions. Skips never dismiss choices. Haptics optional, supported devices and explicit opt-in only.

## Mixer

After first gesture unlock local audio. Resolve ceremony/finale over danger over night over camp/forest, crossfade music 1.5 s, hold danger until aggro ends. Pause/duck world buses under menus, suspend on blur and resume on gesture if required. Preserve device master, music, effects, ambience and mute. Limit 16 SFX including environmental accents. Coalesce repeated steps and evict oldest low-priority ambience before warnings. No silent loss of visual equivalent. A denied audio context shows a quiet retry affordance and leaves gameplay operable. Preview music and sound assets require original authorship or verified rights.

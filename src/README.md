# Source

Layers follow the [runtime architecture](../docs/architecture/ARCHITECTURE.md). `npm run lint` rejects upward imports and cycles.

- `app` composes everything: canvas host, routes, the way back of the browser (`visits.ts`), input, slots, preferences
- `ui` React screens
- `game/core`, `world`, `ai`, `systems` pure rules without DOM, React or Phaser
- `game/content` catalog and German text
- `game/persistence` codec and IndexedDB
- `game/presentation` Phaser, the only frame driver

# Scripts

Version project automation and validation scripts here. Document commands and dependencies in root README. All of them run with Node alone.

| Path | Purpose |
|---|---|
| `validate.ts` | Links, removed addresses and content, `npm run validate` |
| `maps/` | Pictures of all maps with their points for review |
| `assets/` | Review sheets of all drawn pictures, pictures and WAV files of all sounds and the checksums in [LICENSES.md](../LICENSES.md) |
| `sim/` | BAL-01 for the food of the clan with the rules of the running game, `npm run sim`. Five policies and five control questions, 20 seeds × 80 days each, in under ten seconds. It prints portions, meals, the stock in the evening and how often the clan hears that supplies run low. It fails on any booking error and only reports missed targets. |

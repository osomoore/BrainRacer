# JBQ Garden — job specs

Specs live here so job prompts stay short: point the agent at the job id and this file.

---

## I1 — Import a planner layout from Settings and re-terraform the island

**Tier:** Sol (architecture, save compatibility, restricted files).
**Branch/worktree:** its own, off `feature/garden-art`.

### Goal

Add an **Import garden layout** entry to the Settings menu that accepts a layout JSON exported by
`tools/garden/island-planner/`, rebuilds the island terrain from it, and **keeps the player's progress on
every question tile**.

### The layout file

Produced by the planner's Export / Copy JSON. Shape:

```
{ format: 'jbq-garden-island-v1', seed, settings:{…}, effectiveSeed,
  stats:{ questions, plazas, home, water, lakes, inlets, land },
  cells: [ {q, r, type, …} ] }
```

`type` is one of `question` (plus `region`, `questionId`, `points`), `plaza` (plus `region`), `home` (plus
`homeCenter:true` on the middle tile), `lake`, `inlet`. There are **no other tile types** — that is the
point of the exercise. A valid file has 576 question tiles with unique `questionId`s, 30 plazas (one per
region), 7 home tiles, every region contiguous.

### The hard part: identity

The new layout puts each question somewhere completely different. Progress must therefore be carried by
**question id, not by coordinate**.

- Preserve per-question state — planted/stage (`wild|seedling|young|mature`), `wiltedFrom`, watering
  progress, colour index, seed-ready — keyed by question id, and re-attach it to wherever that question
  now lives.
- A question in the save but absent from the file: drop it, and report how many.
- A question in the file but absent from the save: it starts fresh.
- Colour indices are stored as indices and must survive unchanged.

### What cannot survive, and what to do about it

- **Gardener position**: the hex may not exist, or may now be water. Reset to the home centre.
- **`kind:'entry'` (trailhead) and `kind:'decoration'` tiles**: these are the "empty" tiles the user does
  not want. They do not exist in the layout file and must not be synthesised. Their removal is a goal of
  this job, not a side effect.
- **Unlocked regions**: keep by region id.
- Anything keyed to a coordinate that no longer exists.

### Rules

- Import is **explicit and destructive to terrain** — confirm before applying, and say plainly that the
  land is being reshaped while plants are kept.
- Validate the file before touching the save: wrong `format`, bad counts, a non-contiguous region or a
  duplicate coordinate must be refused with a plain message a parent can act on. Never half-apply.
- Audience is kids 5–9: plain wording, no jargon, text sized like the rest of the HUD.
- Keep existing saves loadable. If the state shape must change, it changes additively and old saves still
  open.
- No `Math.random` in generation. Seeded only.
- Pure logic stays Phaser-free and gets Vitest tests next to the source.

### Files

Owns `apps/garden/world.ts`, `apps/garden/storage.ts`, and the Settings entry in
`apps/garden/GardenPlayScene.ts`. `rules.ts` and `questions.ts` are orchestrator-owned — propose diffs,
do not edit.

### Verify

- Vitest: import a planner file over an existing save and assert every question's state is preserved by
  id, counts are right, no `entry`/`decoration` tiles remain, and a malformed file is refused without
  mutating the save.
- `npm run typecheck` and `npm test` both pass.
- Screenshot the imported island in game at 1920×1080.

### Scope of an import

**Per-profile** (confirmed by the user 2026-12-02). Importing a layout reshapes the island for the
profile doing the import; other profiles on the device keep their own islands and progress untouched.

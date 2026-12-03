# JBQ Garden — job specs

Specs live here so job prompts stay short: point the agent at the job id and this file.

## Working alongside the garden work happening on `dev`

Another agent (Codex, in the `C:\Users\osomo\Projects\BrainRacer` clone) also works on the garden and
pushes to `dev`. Both tracks run in parallel; neither pauses. That only stays clean if every job here
follows these rules:

1. **Rebase before specifying, and before launching.** `git fetch origin` and rebase the feature branch
   onto `origin/dev` first. A spec written against stale files produces unmergeable work — this already
   cost one full HUD job and one import job, both thrown away.
2. **Read the current files in the worktree.** Never trust line numbers, method names or data shapes
   quoted from an older session, including from these specs. The specs describe intent; the code is the
   truth.
3. **Keep file scope narrow and explicit.** Conflicts have been confined to `GardenPlayScene.ts` and
   `GardenHudScene.ts`; jobs that stay out of those files have merged without incident.
4. **Land small and often.** Long-lived garden branches are what diverge.

## Job launch protocol (applies to every agent job, not just the garden)

Two agents sharing one checkout is how work gets clobbered. On 2026-12-03 an art session and this
orchestrator were both writing into `.worktrees/garden-phaser`, and a `git add -A` swept the art
session's in-flight files into an unrelated commit. The rules that prevent a repeat:

1. **One worktree per job, created fresh.** Use the helper, which fetches first so a job can never be
   specced against a stale tree, links the `node_modules` junction, and refuses if the path or branch is
   already taken:
   ```
   node tools/newJobWorktree.mjs <job-id> [--base origin/dev] [--port 52xx]
   ```
2. **Every worktree carries `.agent-owner`** naming the job that owns it (git-excluded, never committed).
   Tell each agent: read it first and stop if it names a different job.
3. **Commit explicit paths. Never `git add -A`** in a worktree another agent can reach.
4. **Never `git stash`** — the stash is shared across every worktree in the clone.
5. **One port per job**, stated in the prompt, stopped when the job ends. In use so far: 5192/5193 the
   play servers, 5173 the default dev server, 5201–5204 recent garden jobs.
6. **Removal order matters:** `cmd /c rmdir <worktree>\node_modules` BEFORE `git worktree remove`.
   Removing a worktree with the junction in place destroys the real `node_modules`.

---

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

### Identity — mostly already solved, verify before building anything

**Read the current `rules.ts`, `world.ts` and `storage.ts` first.** The garden was substantially reworked
in commit `78af07e` (which also added `walkways.ts` and `navigation.ts`), and an earlier attempt at this
job was thrown away for building against the pre-rework files.

As of that rework, `GardenState.plants` is keyed by **question id** (`state.plants[q.id]`), so per-question
progress — state (`wild|seedling|young|wilting|mature`), kind, variety, colour, watering counts,
`seedReady` — already survives a re-terraform without remapping. Confirm this still holds, then keep it
simple: do not rebuild what is already correct.

- A question in the save but absent from the imported file: drop it, and report how many.
- A question in the file but absent from the save: it starts fresh.

### Layout-keyed state, which does NOT survive

`GardenState` also carries fields tied to the old map. Each needs an explicit decision, and the job must
state what it did:

- **`position`** (a `"q,r"` string): the hex may not exist or may now be water. Reset to the house.
- **`paths`**: stored hand-edited paths. Path editing is being removed and walkways are generated, so
  these must be cleared on import, not carried over.
- **`decorations`**: keyed by tile. Clear or remap deliberately; do not leave stale keys.
- **`unlocked`**: region ids, not coordinates — keep as is.

### Tile kinds

Current kinds are `'question' | 'house' | 'land' | 'decoration'`. **`kind:'land'` tiles are the "empty"
tiles the user does not want** — they walk to them and nothing opens. A planner layout contains only
question, plaza, home and water, so after an import there must be **no `land` tiles at all**. Removing
them is a goal of this job, not a side effect. Map the planner's `plaza` onto whatever the current code
calls a plaza tile, and its `home` tiles onto the house.

`GardenWorld` is `{ tiles, edges, origin, newQuestionIds }` and `GardenEdge` carries
`{ a, b, water, bridge, stream, walkway? }`. The import has to produce a coherent edge set too — water
edges where the layout says water, and walkways regenerated for the new land, not copied from the old.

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

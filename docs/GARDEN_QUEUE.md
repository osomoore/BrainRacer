# JBQ Garden — queued jobs (written 2026-12-04)

Promote these into `docs/GARDEN_JOBS.md` on the garden branch once GA2's commit lands and the
worktree is free. GA2 (dev maturity art + plant atlas consistency) is in flight on Codex right now;
do not start GA3 until it commits — never two Codex write jobs in one checkout.

---

## GA3 — ship the user's map as the default for everyone (do next)

**User's instruction:** "for now just have everyone start with my map."

Today, a profile with no stored layout falls through to `generateGardenWorld`, which emits
`kind:'land'` tiles — the empty walk-there-nothing-happens tiles the user has rejected. The rule is
that every plot must be a question, an area feature, the hut, or water.

**The map** (validated 2026-12-04, all checks pass):
`C:\Users\osomo\Downloads\jbq-garden-2-cclcmqrw-2 (1).json` — also staged in this session's
scratchpad as `garden-layout-cclcmqrw-2.json`. Commit it into the repo as part of this job; the
Downloads path is not durable.

- `jbq-garden-island-v1`, seed `cclcmqrw/2`, 659 cells, 31 regions.
- 576 `question`, 30 `plaza`, 7 `home`, 25 `lake`, 21 `inlet`.
- All 576 question ids match `src/data/jbq.json` exactly — 1:1, no duplicates, no points mismatches.
- 7 home cells with `homeCenter:true` on `(-2,-2)` and all six required neighbours present, so
  `validateGardenLayout` passes.

**The change:** when a profile has no stored layout, build the world from this bundled layout
instead of calling `generateGardenWorld` for tiles. In `GardenPlayScene.init` that is the
`layout ? gardenWorldFromLayout(...) : generateGardenWorld(...)` branch.

Notes for whoever does it:
- `gardenWorldFromLayout` *already* calls `generateGardenWorld` internally (`world.ts:176`) purely to
  source native plant species per question id. That stays — only the tile set changes, so no `land`
  tiles reach the map.
- Prefer importing the JSON as a module over putting it in `public/`. The whole point of GA1 was
  cutting request count, and a module import costs zero requests. ~97 KB, compresses well.
- Add a test asserting the bundled layout passes `validateGardenLayout` against `jbq.json`, so a
  future question-data change can't silently break every new garden.

**Wipe all existing saves as part of this job.** The user decided 2026-12-04: "Wipe all saves/maps
when this goes out. I'm the only one out here for a while now." So there is no migration to write
and no re-terraform concern — every profile starts fresh on the bundled map.

How: bump `GARDEN_PLAYERS_KEY` in `apps/garden/storage.ts:9` from `jbq.garden.players.v1` to
`jbq.garden.players.v2`. Planner layouts are stored *inside* each profile's save as
`state.plannerLayout` (`storage.ts:149-153`), not under a separate key, so one constant change
discards gardens and maps together. Note this is distinct from the in-save format version `v: 2`
(`storage.ts:48`) — do not confuse the two. Leave the old key unread; do not write a migration.

---

## GA4 — in-app random map generator (someday, not now)

**User's instruction:** bring the web page map maker into the app as a "generate a random map"
button/interface, shown at first login for an account in JBQ Garden, and also reachable from the
settings menu. It randomly chooses the generator's values and makes a map. The user keeps clicking
until they see one they like.

The generator already exists as a standalone tool: `tools/garden/island-planner/` (plain HTML +
`engine.js` + `topics.js`, opens from disk, no server). The work is to bring `engine.js` into the app
as a module and wrap it in an in-game screen, rather than rewriting the generation logic.

Sketch, to be specified properly when it comes up:
- Randomize the planner's settings (aspect, coast, lakes, inlets, seams, connect) within sane bounds
  rather than exposing sliders — the user wants "click until I like it", not a control panel.
- Show a preview of the island, a "keep this one" and a "try another" action.
- On accept, write the layout for that profile through the existing per-profile layout storage, the
  same path the Settings import already uses.
- Entry points: first login for a profile that has no garden yet, and the settings menu.
- Audience is kids 5-9: the preview and the two buttons must read at a glance, UI text >= 40 px.

This supersedes GA3 as the default-map story once it lands, but GA3's bundled map stays as the
fallback for profiles that never pick one.

# Math Stunt Racer — handoff for the next session (2026-11-30)

Read this first, then `docs/STUNT.md` (design, every decision the user made, code map, the four redesign passes).
This page holds only what a fresh session needs on top of that: where things are, what is unverified, what is open,
and how the user wants us to work.

## Where things are
- **Branch:** `feature/stunt` (from `dev`). Everything is merged into `dev` and live on GitHub Pages (last deploy
  2026-11-30, merge `1ece867`). `feature/stunt` == `dev` content for the stunt app.
- **App:** `apps/stunt/` (page `stunt.html`), launcher tile "Math Stunt Racer" (BETA) in `shared/hub.ts`.
  Shares only assets (Race Shop car rig via `apps/workshop/art`, Workshop audio, shared UI/input) and profiles.
  Never reads other apps' progress; other apps never import from `apps/stunt`.
- **Green at `1ece867`:** typecheck clean; full `npm test` passes (stunt alone: 141 tests); `npm run build` passes.
  `npm run e2e` has NOT been run for the stunt app (no stunt e2e spec yet).
- **Also on dev this session (outside the app):** launcher build info moved into an "i" popup; build stamps removed from
  the Brain Racer and Workshop title screens (the store Workshop keeps its stamp: no chooser there).

## Cleanup to do
- [ ] **Delete the merged branch `fix/build-info-chooser-only` on GitHub.** It is fully merged into `dev`
  (`git merge-base --is-ancestor origin/fix/build-info-chooser-only origin/dev` is true); the cloud session's git proxy
  refused the remote delete. Either the user deletes it on GitHub (repo → Branches → trash icon), or a session that can
  runs `git push origin --delete fix/build-info-chooser-only`. The local branch is already gone.
- [ ] **No other leftovers:** no stunt `pkg/*` worktrees or branches remain (`git worktree list` shows only the main
  checkout); no dev servers are running. Keep it that way: remove each worktree (unlink `node_modules` first) and delete
  its branch right after merging.

## Not verified yet (do this first)
The last round (smooth bumps, start-height camera, packed 5-panel tracks, gate jump through the goal, chained runs with
GO / Run all) shipped on the user's request BEFORE a visual playtest. A Sonnet QA agent was started and hit the usage
limit before doing anything. Re-run it (prompt idea below) or check by hand:
1. Easy, wrong answer: car hits the gate wall mid-air, debris falls into the pit, car rebuilds at the panel start.
2. Easy, correct answer: car flies THROUGH the gate, lands in the bowl, drives into panel 2 and crashes at its unset gate;
   aim moves to panel 2; "Run all" button appears.
3. Run all on panel 2 (pad Y / key 1 / key 0): car restarts at panel 1, passes it, crashes at panel 2.
4. Starter (ground-level gates) still chains into the next panel.
5. Split screen (`?play=2`) with gate jumps; gate controls not overlapping.
6. A panel with `bumps`: three smooth hops, no shaking.
7. Gate-jump ART: the exit wall standing over the pit, the opening, the pit and the landing bowl were drawn by art code
   that predates gate jumps — likely needs an art pass (wall down into the pit, target/hoop look on the opening,
   chasm look, bowl reads as track, next panel's entry wall right after the bowl).
Useful hooks: `window.__stuntPanes[0]` (`mode`, `flow`, `legs`, `geoms`, `hud.eqState`), `pane.action('up'|'down'|
'left'|'right'|'confirm'|'topFace')`. Headless Chromium here is software GL (~8–20 fps): wait on state, not time.

## Open items (user-facing)
- Performance on the TV box / phones after all the trackside effects (bunting, flags, animated props, particles).
- Garage to choose unlocked parts (today a new unlock goes straight onto the car).
- ComfyUI export/paint script for `allStuntArtJobs()` (registry + `public/art/stunt/manifest.json` loader are ready).
- Portrait phone mode (layout is pane-rect based; not wired).
- Stunt e2e spec (title → profile → level → aim → run → crash/pass) under `tests/e2e/`.
- Greater/less-than problem kind (`compare`): extension point documented in `apps/stunt/logic/problems.ts`.

## How the user wants us to work
- Work on `feature/stunt` (or a short `fix/*` branch from `dev` for changes outside the app). Push the branch freely
  (a stop hook asks for it). **Merge into `dev` and push only when the user says so in that message** ("push to dev").
  The auto-mode classifier blocks dev pushes otherwise. Never `git reset --hard` on `dev`; use `--ff-only`.
- Use sub-agents for grunt work (user asked repeatedly, "wisely"): Sonnet for art/QA packages, Haiku for small isolated
  edits. Each in its own worktree under `.worktrees/<pkg>` with a `node_modules` symlink, disjoint file ownership,
  one commit, no push; orchestrator merges and removes the worktree. Shared helper scripts live in the session
  scratchpad (`shot.cjs` = screenshot + page errors; recreate if the scratchpad is gone).
- Kids 5–9: big readable text (≥ 40 px), comic crashes, no scary content. Pass/fail is decided by pure logic before the
  animation; the physics sim (`logic/run.ts`) only acts it out, and the layout is planned around the car's flights
  (no hidden forces).

## Key files
| What | Where |
|---|---|
| Tunables (levels, track lengths, physics, camera, HUD) | `apps/stunt/config.ts` |
| Track generator / problems / place-value entry | `apps/stunt/logic/{generator,problems,numberEntry}.ts` |
| Ground shapes, launches, gate jump | `apps/stunt/logic/{features,styles,geometry}.ts` |
| Physics sim + layout planner | `apps/stunt/logic/run.ts`, `planLayout` in `geometry.ts` |
| Camera framing | `apps/stunt/logic/camera.ts` |
| Game flow (legs, GO / Run all) | `apps/stunt/play/flow.ts` |
| Pane (panels, run playback, finish) | `apps/stunt/play/Pane.ts` |
| HUD (equation states, gate controls) | `apps/stunt/hud/AnswerHud.ts` |
| Track art, texture registry (ComfyUI-ready) | `apps/stunt/art/**`, `apps/stunt/art/textures.ts` |
| Car rig wrapper + crash | `apps/stunt/art/car/` |

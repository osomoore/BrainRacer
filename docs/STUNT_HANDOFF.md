# Math Stunt Racer — handoff for the next session (2026-11-30, round 5)

Read this first, then `docs/STUNT.md` ("Fifth pass" is the current design; older sections are history).

## Where things are
- **Branch:** `feature/stunt`, pushed. NOT merged into `dev` (merge only when the user says "push to dev").
- Green: `npx tsc --noEmit` clean, `npm test -- apps/stunt` 239 tests pass. No stunt e2e spec yet.
- Checked in headless Chromium (software GL): full tracks on all three levels (wrong answer crash, retries, pass,
  finish, vehicle + part unlock, last track saved), hub, garage, replay (list + run), split screen. No page errors.
  Chained legs hand over exactly at shared gates (no backward motion except inside loop-the-loops).

## Not verified yet
- Real pads/keys hold-to-repeat, touch hold, TV box / phone performance, projector legibility.
- Garage inside a real split pane on a pad; garage layout at 960 px wide.
- Label placement on tall subtraction jumps (label near the arc) and end label vs. HUD buttons at low zoom.
- Booster/bouncer look on the night theme; last panel has no props after its end gate.

## Open items
- Stunt e2e spec (`tests/e2e/`), ComfyUI paint script for `allStuntArtJobs()`, portrait phone mode, more problem kinds.
- `StuntCarOptions.fitHeight` is now ignored (could become optional in `core/runtime.ts`).
- Cleanup: merged branch `fix/build-info-chooser-only` still on GitHub (delete via GitHub → Branches).

## How the user wants us to work
- Work on `feature/stunt`, push it freely; merge into `dev` only on "push to dev".
- Sub-agents (Sonnet for packages, Haiku for small edits) in `.worktrees/<pkg>` with a `node_modules` symlink;
  `.gitignore` now ignores the symlink (an agent once committed it and the merge wiped the real node_modules).
- Kids 5–9: big text (≥ 40 px), comic crashes. Pass/fail decided by pure logic; the sim only acts it out.

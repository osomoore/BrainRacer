# Number Ranch — handoff

**New session? Start here, then `docs/NUMBER_RANCH.md` (design + decisions 1-12) and
`docs/NUMBER_RANCH_3D.md` (the three.js move + decisions 13-15).**

Number Ranch is app #6: a Western math game for kids 5-9. Ride horses, lasso numbered wild
horses, assemble arithmetic equations, spend the points in town. Built 2026-12-19/20.

## State as of 2026-12-20

**Renderer is three.js. 2D is abandoned for the game world.** Phaser remains only for the
title, setup and admin screens, and is torn down when play starts.

Shipped to `dev`: stage 1 (riding, split-screen rotated cameras, circle collision), the
arithmetic core, stage 2 (wild horses, targeting, lasso, tug-of-war, corral, equations,
scoring, town stub, admin panel), the art pipeline, and the 3D horse lab (`b22cfd46`).

On `feature/number-ranch-3d`, not yet merged at the time of writing: the three.js migration
(`548f524a`), then menu-keyboard fix + in-game settings overlay + corral moved to the bottom
(`721f8493`), then fullscreen + launcher tile.

## The one architectural rule that matters

**All gameplay rules live in `apps/numberranch/logic/`, Phaser-free and three.js-free.**
`play/` and `hud/` are a thin view over them. This is what made swapping Phaser for three.js a
view-layer change instead of a rewrite — it was maintained deliberately through two stages
before the swap, and it paid off. Do not let a rule migrate into a renderer file.

`logic/ranch.ts` is the simulation and owns wander AI, separation steering, horse numbers,
spawning and answer supply. `shared/horse-renderer/` holds the renderer, shared by the game
and the lab (`horse-sandbox.html`) so the lab stays a usable performance testbed.

## What is NOT built

- **Town and shop.** Points accumulate and the town only unloads the corral. No hats, lassos,
  saddles or faster mounts — the entire progression half of the original spec.
- **Horse variety and world richness** — the user's chosen next stage (2026-12-20). The
  renderer already supports per-instance palette, markings and proportions, so breed/colour
  variety with magnificence scaling is largely config. Then biomes, canyons, rivers and fords,
  oases, day/night lighting, bison and stagecoaches.
- **Audio.** No soundtrack, hoofbeats or capture feedback. Pipeline exists: `npm run audio:render`.
- **Touch controls.** Deferred at the 3D migration; pad and keyboard work.
- **ONN measurement.** Never taken with 3D. The lab's ~56 FPS is an RTX 3060; the box is a
  Mali-G310 that manages 19-28 FPS at two views in *2D*. Quality knobs exist as the hedge:
  F9 during play opens horse model, scenery density, shadows, labels, render resolution,
  animation rate, camera angle and zoom, plus an FPS/frame/triangle/draw-call readout.
- **Join flow (NR-C)** in `docs/NUMBER_RANCH_JOBS.md` — superseded while Phaser menus stay.

## Known loose ends

- The F9 settings overlay may collide with the global F9 admin chord in
  `shared/input/deviceInput.ts`. Unverified.
- The settings overlay appears to be keyboard-only; no controller button was found, which
  matters because the ONN is a controller-and-TV device.
- Stale worktrees and branches awaiting cleanup: `codex/horse-sandbox-{assets,controls,models}`
  (scratch, contents already merged) and the merged `feature/number-ranch`,
  `feature/number-ranch-play`, `art/number-ranch`.
- The top-down 2D horse sprites are obsolete after the 3D move. The **profile** art is still
  used, in the DOM corral bar (`apps/numberranch/art/profiles`).

## Working notes

- Run tests scoped: `npm test -- apps/numberranch shared/horse-renderer`. A bare
  `node scripts/vitest.mjs run <path>` is wrong — the wrapper injects `run`, so the argument
  becomes a filename filter and silently runs a subset.
- Deploy is automatic: any push to `dev` triggers `.github/workflows/pages.yml`.
- Codex did most of the building. It has repeatedly finished jobs without committing, and has
  once run read-only while reporting findings — always verify work on disk (`git log`,
  `git status` in the worktree) rather than trusting the job report.

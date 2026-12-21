## BrainRacer testing scope

Before running checks, identify the game, feature, and directly affected shared callers. Run only the unit files or browser specs that cover that scope, in the task checkout on its branch. Use a whole-game filter when the work spans that game. Skip repo-wide test suites and unrelated games. Use a scoped typecheck when one is available. A shared typecheck does not expand the unit or browser test scope. The driver and all subagents use the same scope.

For Number Ranch, pass the affected files to `npm test -- <test-path>` and `npm run e2e -- <spec-path>`. For work across Number Ranch, use `npm test -- apps/numberranch` and `npm run e2e -- numberRanch`.

If the user says to skip tests or retesting, follow that instruction for the driver, subagents, and integration. For a fast-forward of already verified code, confirm the tested commit and inspect the integration diff. Use Git checks when the user requests a merge without retesting.

# BrainRacer — agent conventions

Top-down 2-player co-op racer for kids 5–9 with picture/word/math question breaks.
**Start here:** `docs/STATUS.md` (current behavior, how to test, tunables) → `docs/NEXT.md` (backlog + how the orchestrator/sub-agent/Codex workflow runs). `docs/PLAN.md` is the original design (STATUS supersedes it where they differ).

Codex or another agent driving instead of Claude? Read `AGENTS.md` too (driver-specific differences).

## Branches and checkouts

Start each task on its own branch, usually from `dev`. Test and commit in the assigned checkout. Give each parallel writer a separate worktree, an agreed file scope, and separate server ports. Get explicit user approval before merging. Push only with separate authorization. See `AGENTS.md` and `docs/NEXT.md` for the checkout procedure.

**Clean up after merging.** Once a branch is merged into `dev` and checked (`git merge-base --is-ancestor <branch> dev`), remove its worktree and delete its branch in the same session: unlink the `node_modules` junction first (`cmd /c rmdir <worktree>
ode_modules`), then `git worktree remove --force <worktree>`, then `git branch -D <branch>` (`-d` compares against the checked-out branch, so it can refuse a merged branch). Don't leave finished `pkg/*`, `feature/*`, `fix/*` or `docs/*` branches or worktrees behind. Also stop any dev server you started. Leave other agents' branches and worktrees alone (e.g. Adventure Workshop's `feature/workshop` and `pkg/ws-*`). Branches deleted by mistake can be recovered from the reflog or the tip SHA you noted.

## Delegation

Use at least one subagent on repository work and verification tasks whenever subagents are available and the user has not opted out. Give each agent a bounded assignment, file ownership, a checkout, and the checks allowed for the task. A read-only review or scan works for changes with closely coupled files. The driver reviews the results and owns integration. Codex-led sessions follow the model selection in `AGENTS.md`.

## Stack
TypeScript (strict) · Vite · Phaser 3.90 (Matter physics) · Tone.js · Vitest · Playwright. Node 24, Windows.

**New BrainRacer games start in Phaser.** A request for a web game describes where it runs. Build its title, profile flow, game world, HUD, and play menus as Phaser scenes using the existing games as the interaction reference. HTML serves the launcher, page shell, and shared browser utilities. Before building out a new game, get a playable Phaser scene working and check its touch and controller presentation. Use another presentation stack only when the user explicitly chooses it.

## Commands
- `npm run play` — local web (5192) and store Workshop (5193) with hot reload. Add `-- --built` for production previews.
- `npm run dev` — dev server (http://localhost:5173 = game launcher; Brain Racer is `/racer.html`; query strings like `?race=1` / `?dev=` on the root forward to it). Dev scenes: `?dev=<FileName>` for any `src/scenes/dev/<FileName>.ts`.
- `npm run audio:render` — re-render `public/audio` (Ogg Opus sfx/music + manifest) after changing sounds/music (needs ffmpeg + Edge; a Vitest guard fails when the audio sources changed and the files are stale).
- `npm run typecheck` · `npm test` (unit) · `npm run e2e` (Playwright, builds first) · `npm run assets` (regenerate `src/data/scenes.json` + copy PNGs to `public/scenes/`; run once after cloning).
- Use `npm test`, not `npx vitest` directly: the wrapper fixes a Windows drive-letter-case bug.
- Playwright: use Edge (`channel: 'msedge'`) for the real GPU; the bundled headless shell is software-rendered and very slow.
- Systems auto-register: any class exported from `src/systems/*System.ts` implementing `GameSystem` (no-arg constructor, optional `static order`).

## Rules
1. **Contracts are orchestrator-owned. Do not edit** `src/core/types.ts`, `src/core/events.ts`, `src/core/race.ts`, `src/core/services.ts`, `src/core/assetKeys.ts`. If you need a change, stop and put the proposed diff in your final report. `src/config/gameConfig.ts`: you may ADD keys in your package's section only.
2. **Only edit the paths your package owns** (listed in your task). New dev/test scenes go in `src/scenes/dev/<YourName>.ts` (default export = Scene class, scene key = file name).
3. **Systems communicate only via `bus`** (`src/core/events.ts`) and the shared `RaceContext` (`src/core/race.ts`). Never import another system's module.
4. **No `Math.random` in gameplay/generation**: use `Rng` from `src/core/rng.ts` (seeded). UI-only cosmetic jitter may use Math.random.
5. **Tunables go in `gameConfig.ts`**, not magic numbers.
6. **Pure logic stays Phaser-free** (`src/challenge/`, `src/world/gen/`, rules in systems) and gets Vitest tests next to the source (`*.test.ts`).
7. Textures come from `TEX` keys (`src/core/assetKeys.ts`). Everything faces +x at angle 0; +y is down.
8. Input only via `services.input`, audio only via `services.audio` (`src/core/services.ts`).
9. Body ownership: every Matter body sets `body.plugin.owner` (`BodyOwner` in `src/core/race.ts`).
10. Screen is 1920×1080 logical, shown on monitors and projectors: UI text ≥ 40 px for gameplay info, high contrast.
11. Audience is kids aged 5–9. No violence or scary gore; crashes bounce, nothing gets destroyed except comic "squash" / "poof".
12. For code changes, run typecheck unless the user requests no verification or retesting. Use the active-task testing scope at the top of this file. Subagents commit on their assigned worktree branches. The driver merges and pushes with explicit user authorization for each action.
13. Image labels come ONLY from `images/scenes/manifest.csv` (via `src/data/scenes.json`, mapped through `src/data/wordAliases.json`). Ignore `images/scenes/*.txt`.
14. No word popups on screen (POW!, BUMP! …): only score numbers ("+1"), the dino ROAR, banners/indicators. HUD filters `ui:popup` to `/^[+-]\d/` or ROAR.
15. Performance: never draw rounded rects/paths in a live `Graphics` (re-triangulated every frame per camera). Bake to textures. World objects render in 2 rotated cameras; per-player-only objects use `ctx.camera.showOnlyTo(obj, player)`.

## Final report format (sub-agents)
Files changed · tests added · how to see it (`?dev=...`) · known gaps · proposed contract changes (if any) · what a human should check by hand.

## Worktree setup (sub-agents)
0. Worktrees are created manually by the orchestrator under `.worktrees/<pkg>` (see `docs/NEXT.md`). Work only inside yours, with absolute paths. **Never delete or replace the `node_modules` junction**: it links to the real one, and removing a worktree with it in place wipes the main `node_modules`.
1. If `node_modules` is missing in your worktree, link the main one (PowerShell): `cmd /c mklink /J node_modules C:\Users\osomo\Projects\BrainRacer\node_modules`. Do not `npm install` new packages without listing it as a proposed change.
2. `npm run assets` (copies scene PNGs to `public/scenes/`). **Never run `git stash`**: the stash is shared by every worktree, so you can pop another agent's work.
3. Visual check: start `npm run dev` in the background (or `npx vite --port <free port>`), then
   `npx playwright screenshot --viewport-size=1920,1080 --wait-for-timeout=4000 "http://localhost:5173/?dev=<Scene>" shot.png` and view the PNG. Iterate until it looks good. Don't commit screenshots.

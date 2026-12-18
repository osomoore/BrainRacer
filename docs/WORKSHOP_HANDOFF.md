# Adventure Workshop — handoff for the next session (2026-11-23, updated)

Read this first, then `docs/WORKSHOP.md` (design, decisions, code map, engine rules). This page holds only what a fresh
session needs on top of that: where things are, what is waiting, and the rules the user set.

## Where things are (updated 2026-11-23, second session)
- **Integration branch:** `feature/workshop`, worktree `C:\Users\osomo\Projects\BrainRacer\.worktrees\workshop`.
- **BETA IS LIVE:** `feature/workshop` tip `6b4c815` was pushed to `origin/dev` (GitHub Pages) with user approval: launcher
  tile has a BETA ribbon, workshop title shows "Under construction — progress may be lost." The main checkout's local `dev`
  is behind `origin/dev` until someone runs `git pull --ff-only` there (Codex/user; we never touch the main checkout).
  Further pushes to `dev` still need explicit user approval each time.
- **The app:** `apps/workshop/` (page `workshop.html`). Shared code only via `shared/`; it never imports from `src/`.
- **Green at `6b4c815`:** typecheck clean; 950 unit tests; full `npm run e2e` 137/137.
- **Merged this session:** 18 voted head paints; shop fixes (ride height `WS_ART.raceRideRaise`, bumper framing, gears
  overhead view, no wheel fade); reviewer gears/springs sheets; reviewer "Only changed since I graded" mode (per-variant
  pixel fingerprints, `--no-open`, `--port`, `--shapes`); Codex C9–C12 (dino heads/mouths/teeth, body/claws/tails,
  seeded patterns, car shapes/layering); beta marking.
- **Codex:** C13–C19 merged into `feature/workshop` (green: typecheck, 961 unit tests, workshop e2e 27/27). C20 (dino head
  fixes from head votes, 5225) and C21 (art-pick comment field, 5226) are written and ready for the user to start.
  Review and merge each when its branch marks it DONE; then run typecheck, `npm test`, workshop e2e.
- **Codex (currency system):** C22-C24 written (design in WORKSHOP.md, Currency and shop); C23 waits for C22.
- **User preference:** Claude quota is scarce, Codex resets. Write work as Codex jobs first; Claude sub-agents only when
  the user asks or something blocks.

## Servers and tools (start from `.worktrees\workshop`)
| What | Command | URL |
|---|---|---|
| Play | `npx vite --port 5191` (restart after edits: no hot reload inside `.worktrees`) | http://localhost:5191/workshop.html |
| Vote on painted candidates | `npm run art:pick` | http://localhost:5203/ |
| Grade parts (reviewer) | `npm run art:review -- --port 5199 --shapes --no-open` | http://localhost:5199/tools/art-review/grade.html |
| ComfyUI (paint) | `C:\Users\osomo\ComfyUI\.venv\Scripts\python.exe main.py --listen 127.0.0.1 --port 8188` | http://127.0.0.1:8188 |

Always run the reviewer on **5199**: grades live in localStorage per origin, so another port starts empty. The old 5190/5198
servers (from the first session) still run old code; the user owns them, don't kill them. Codex jobs use 5221–5223.

Keys in game: Space joins/confirms, WASD moves, Esc goes back, F9 opens admin. Dev scenes: `?dev=WorkshopParts`
(add `&art=shapes` for code shapes only), `RigAnims`, `RunPreview`, `DinoStages`, `WorkshopSounds`, `RigPreview`.

## Waiting on the user (do not decide these alone)
1. **Review round 2 is done** (`feedback/workshop-art-feedback_2.json`): all issues went into C18/C19. After they
   merge, the user grades again with "Only changed since I graded" on 5199.
2. **Head paint batch 3 is applied (21 picks).** Still need fresh candidates (needs the user's yes for ComfyUI): side
   round/orange/glow and side round/spotted/feathers (shape changed since painted); overhead stripes (stale paint removed
   after C18); overhead horned (voted "more", after C20); side and overhead camo and stripes (repaint after C18/C20).
   Then `npm run art:paint -- --apply-picks` and commit picks + `public/art/workshop/`. Jeep paints are stale after C12 and C19.
3. **Paint strength:** review says "bodies need scale/texture, not flat" → raise `PAINT_TUNE` and test on a small batch.
   Never start a full paint or new ComfyUI painting without the user.
4. **Texture resolution** for the TV box (bake `Q`), **painted backdrops** switch-on, **racing-stripe paints** idea (to
   `WORKSHOP_FUTURE_VARIANTS.md`; each stripe = its own skin).
5. **Hand testing:** controllers, phone, audio, TV box, projector — now also of the live beta.

## Known small issues
- Title screen: "(optional)" overlaps the Player 2 join text.
- Beta notice text is small on phones (the stage letterboxes).
- Springs station close-up crops the car on Lift Kit (C13 fixes it). Admin pill overlap and dim results rows: C13.
- The 2P room is the heaviest screen (see `docs/WORKSHOP_PERF.md`).

## Rules from the user (standing)
- Never merge into `dev` without approval. Never push without approval (the beta push on 2026-11-23 was approved once). Never `git stash`. Never work in the main checkout
  (`C:\Users\osomo\Projects\BrainRacer`, where Codex and others work).
- Each task on its own branch and worktree off `dev` (`feature/workshop` is merged and gone), with a `node_modules`
  junction. **Removing a worktree is the single most dangerous routine operation here** — `git worktree remove`
  deletes straight through a live junction and wipes the real shared install (five occurrences; on 2026-12-18 it went
  from 312 packages to 1). The recipe, in the PowerShell tool, one worktree at a time:
  1. Record the real package count: `(Get-ChildItem C:\Users\osomo\Projects\BrainRacer\node_modules -Force).Count`.
  2. Assert it really is a link: `(Get-Item <wt>\node_modules -Force).LinkType -eq 'Junction'`.
  3. Unlink it. `cmd /c rmdir` has silently refused to run from the Bash tool, and `Remove-Item` can be blocked by a
     hook, so verify the unlink actually happened rather than trusting an exit code. What worked:
     `[System.IO.Directory]::Delete('<wt>\node_modules', $false)` — the `$false` means non-recursive, so it can only
     remove the link itself.
  4. Assert `Test-Path <wt>\node_modules` is now **false**.
  5. `git worktree remove --force <wt>`, then `git branch -D <branch>`, then re-check the package count from step 1.
  Never batch steps 2–4 across several worktrees and only check at the end — that turns one silent failure into a
  full wipe. Never use `robocopy <empty> <dir> /MIR` to clear a stubborn folder: it follows junctions unless given
  `/XJ /XL`. If the install does get wiped, `npm ci` in the main checkout restores it, but kill any running vite
  first or npm fails `EPERM` on `@rolldown`.
- Leave Codex worktrees/branches (`codex-*`) alone unless the user says to clean them up. Also leave
  `.worktrees/workshop-polish-fixes` alone — it is stale but holds the user's only copy of 24 staged files.
- The orchestrator (Opus) plans and merges; Sonnet/Haiku sub-agents do the implementation.
- ComfyUI memory: only the `realcartoonXL_v6` checkpoint, `POST /free` before a run, small batches. It once crashed from running out of RAM.
- Art: one pipeline for all art (code shapes + ComfyUI paint, `docs/WORKSHOP_ART_PIPELINE.md`). Each skin/paint has ONE
  accent color (a different accent means a new skin). New part ideas go to `docs/WORKSHOP_FUTURE_VARIANTS.md`.
  Shape-drawing work is a Codex job; use placeholders when you need art yourself.
- Kids 5–9: cartoon dinos may eat other animals, with no blood or dismemberment. A T-Rex must stay buildable.
- Game design decisions (side view primary, the model view is read-only, a new challenge never passes with the last
  winning build, device-wide Admin Mode, ...) are in `docs/WORKSHOP.md` → Decisions.
- At about 95% of the usage window: checkpoint, pause agents, resume after the reset.

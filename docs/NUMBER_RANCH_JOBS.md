# Number Ranch — queued Codex jobs

Ready to launch when Codex's 5 h window resets. Both jobs branch from the tip of
`feature/number-ranch` **at launch time** (do not pre-create the worktrees — they would go
stale against later commits).

Launch checklist, per `~/.claude/skills/codex-delegation`:
1. `node ~/.claude/scripts/codex-limits.mjs` — confirm OK, not EXHAUSTED.
2. Create the worktree, then link `node_modules` with `cmd /c mklink /J <worktree>\node_modules C:\Users\osomo\Projects\BrainRacer\node_modules`. **Never delete that junction** — removing a worktree with it in place wipes the real `node_modules`.
3. `cd` to the job's worktree in the *same* Bash call as the codex-companion `task` command, and start the prompt with the forwarder line naming that absolute path.
4. Pin the model explicitly (`--model`); an unpinned job silently runs at the Sol ceiling.
5. Check the job json's `"cwd"` right after launch; cancel and relaunch if it names another checkout.

NR-A and NR-B have no file overlap and can run at the same time. NR-C waits for NR-B because
it touches the same `shell/` files.

---

## NR-A — art (ComfyUI)

**Worktree:** `.worktrees/nr-art`, branch `art/number-ranch`, off `feature/number-ranch`.
**Model:** `gpt-6.2-sol` (artwork and shape work is where Sol earns its keep).
**Scope:** `art-src/numberranch/**`, `art-candidates/numberranch/**`, `apps/numberranch/art/**`, plus any new generation script under `tools/` or `scripts/art/`. Nothing else.

Read `docs/NUMBER_RANCH.md` first — the whole decision log, especially decisions 3 and 10.

Produce **bold flat cartoon** art: thick outlines, flat saturated colour, minimal texture,
high contrast. It must read on a projector at distance and still be legible when a horse is
small on screen. Two hard constraints from the design:

- **The number on a horse is gameplay-critical** and must stay legible down to ~48 px. Design
  the horse so the number has a clear, high-contrast place to sit that is not broken up by
  markings.
- **Bodies are circles** (decision 3) and **radius scales with the number** (decision 10), so
  silhouettes must look right at a range of sizes, and a high-numbered horse should look
  genuinely more magnificent — not merely scaled up.

Deliver: horse variants across breed, colour and markings; the rider and the spinning lariat;
grass, desert and rock terrain tiles; rocks, cactus and cliff faces; and incidental western
props. Generate these as **art candidates for the user to vote on** — the user does all
visual judgement, so do not self-select a single winner, and do not spend effort on
screenshot verification. Follow the existing art-candidate conventions in this repo
(`tools/art-pick/`, `art-candidates/`) rather than inventing a new review flow.

Commit once on `art/number-ranch`. Do not push, merge or switch branches.

---

## NR-B — gameplay stage 2

**Worktree:** `.worktrees/nr-play`, branch `feature/number-ranch-play`, off `feature/number-ranch`.
**Model:** `gpt-6.2-sol`, `--effort high` (this is the architecturally dense half of the game).
**Scope:** `apps/numberranch/**` and `docs/NUMBER_RANCH.md`. Nothing else.
**Must not edit:** `src/core/types.ts`, `src/core/events.ts`, `src/core/race.ts`, `src/core/services.ts`, `src/core/assetKeys.ts`, `shared/hub.ts`, `apps/launcher/**`. Propose diffs in the final report instead.

Read `docs/NUMBER_RANCH.md` first — it is the contract, and every numbered decision in it is
settled. Stage 1 is already built and its riding feel is user-approved: do not redesign the
rider, the camera rig or the collision layer. Build on these existing seams:

- `logic/collision.ts`: `resolveCircleCircle` (position-only push-apart — deliberately no
  per-frame speed bleed, because that felt sticky), `resolveCircleSegment`, and
  `SpatialGrid<T>` with `nearestN(x, y, n)` for targeting.
- `logic/rider.ts`: `stepRider` with commanded `speed` as authoritative state and `vx`/`vy` as
  realized velocity. Reuse this model for horse movement.
- `play/RideScene.ts`: `resolveCollisions(dt)` is the single per-frame collision pass; horses
  slot in as another `MovingCircle[]`.
- **`logic/arithmetic.ts` and `logic/equation.ts` are already written and tested** — operand
  ranges, subtraction auto-ordering, answers, the scoring bands, operand pools and their
  two-player union, answer decoys, and the whole fill-as-you-catch equation state machine
  (`catchHorse`, `releaseLast`, `corralFull`, `unloadCorral`, `bankedPoints`). **Do not rewrite
  or re-derive these rules.** Wire the Phaser side to them: spawn horses from `unionPools`,
  feed tamed horses to `catchHorse`, spawn the answer plus `decoysFor` on a `locked` outcome,
  and go to town on `corralFull`.

Build:

1. **Wild horses.** Seeded wander/graze/flee AI modelled on `src/entities/animalAI.ts` (pure,
   Phaser-free, Vitest-covered). Separation steering among themselves; hard collision only
   against riders and a roped horse (decision 4). Numbers assigned per decision 10 from the
   union of both players' operand ranges. Higher number = faster and larger radius.
   **Budget ~50 simultaneously simulated horses** with distance culling and numbers baked to
   textures — the target TV box runs 19-28 FPS at two views and every horse draws once per
   camera. No rounded rects or paths in a live `Graphics`.
2. **Targeting.** Right-stick flick between highlighted candidates over
   `SpatialGrid.nearestN`; tap-to-target on touch. This is new code — no twin-stick or
   flick-select precedent exists in the repo. Reuse `applyDeadzone` and the `PadMap` axis
   abstraction from `src/input/`.
3. **Lasso and tug-of-war** — the signature mechanic, specced in its own section of the design
   doc. The rope attaches and the horse bolts; a tug bar fills while the rider stays inside a
   close radius and drains outside it; the horse is tamed when it fills, and the rope snaps and
   the horse escapes if it empties. Higher-numbered horses pull harder and need a tighter
   follow. The rope is visual plus a distance check and does not collide with terrain. Every
   threshold and rate goes in `config.ts` — the user will tune these by feel.
4. **Corral and equations.** Fill-as-you-catch (decision 1): each tamed horse drops into the
   next slot, `[a] [op] [b] [=] [?]`, and a third catch that is not the answer bounces out with
   no penalty beyond the lost catch. A release control pops the most recent horse. Operands
   auto-order for subtraction so answers are never negative (decision 5). Once operands lock,
   spawn or re-tag the answer horse just outside the player's view with near-miss decoys
   (decision 2) so every equation is completable. Per-player corral, confined to that player's
   viewport via `showOnlyTo`.
5. **Scoring** exactly per the decision 8 table — banded by the larger operand, from the
   operands and never the answer. Do not "improve" the multiplication payout.
6. **Town stub.** Unloads the corral and banks points. No shop, no equipment — that is later.
7. **Admin screen** hosting the corral-capacity slider (decision 11, default 5 equations),
   reached from the existing F9 / LT+RT+Start chord, gated by `shared/adminGate.ts`.

Keep pure logic Phaser-free with Vitest tests next to the source. Seeded `Rng` from
`src/core/rng.ts` for all gameplay and generation; `Math.random` only for cosmetic UI jitter.
Gameplay text >= 40 px. Tunables in `config.ts`, never inline magic numbers. No word popups
(decision: score numbers only). Placeholder art is fine — NR-A is generating the real art in
parallel.

Done criteria: `npm run typecheck` and `npm test` pass. One commit on
`feature/number-ranch-play`, staged by path (not `git add -A` — other agents share this repo).
Never `git stash` (the stash is shared across worktrees). Do not push, merge or switch
branches. Do not start a dev server or take screenshots — the user does visual checks.

Use lower-tier sub-agents for mechanical edits, test runs and searches; keep the top model for
design. At about 90% of your usage window, commit WIP, write a "Resume from here" note, and
stop.

Final report: files changed · tests added · how to see it (`?dev=...` / `?play=1`) · known gaps
· proposed contract changes · what a human should check by hand.

---

## NR-C — shared join flow (after NR-B)

Replace the stage-1 setup panel with the common join flow the other apps use, including real
profile picking and in-game renaming (decision 7). Stunt's JoinCard/FocusGroup/LetterPicker
stack is typed against Workshop's `PaneAction`/`WorkshopAudio` runtime; that coupling must be
untangled rather than worked around. Touches `shell/` and probably `shared/`, so it cannot run
beside NR-B.

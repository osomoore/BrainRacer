# Number Ranch jobs

## Active implementation plan

### Town progression

Independent tasks cover the per-profile stable and shop rules, trip horse tracking and gameplay modifiers, and the touch/controller town panels. The driver integrates these with the existing depot, preserves independent shopping in shared-camera play, adds visible gear to the riders, and verifies the production phone flow before publishing.

### Shared view and phone controls

The driver owns the ride scene, compact number badges, Graphics settings, browser checks, and deployment. The touch simulation, north-up camera and movement limit, and mobile sidebar are assigned to three GPT-6 Luna agents in separate worktrees. The phone path is tap to chase, tap Lasso, and repeated Pull taps. Two controllers share a camera with capped zoom and a regroup cue. Verify both paths on a production build before publishing to dev.

The earlier terrain branch started from `dev` at `7a465742`. The driver owns art direction, contracts, and integration. Lower-tier agents take bounded work in separate checkouts with disjoint code ownership.

### First playable slice

The task branch contains horse appearance, grassland, dry terrain, and an east canyon. The driver authored the appearance catalog and sandstone treatment. A GPT-6 Luna agent generated the canyon layout and wired the terrain to the shared renderer in an isolated worktree. The handoff records the Edge checks.

1. **Horse appearance.** The driver owns the 3D appearance catalog and game wiring. Use a stable visual slot per horse number and identity so nearby horses remain distinguishable and higher numbers look grander through their proportions, mane, and tail. Keep shape variation within the scale of the existing collision footprint. Preserve one horse batch and the lab's existing load path. Leave matching portraits and their review for a follow-up.
2. **Biomes and canyon.** Delegate seeded terrain generation and the render adapter as one bounded change. Start with the central grassland and outer dry terrain, including a rideable canyon with walls backed by the existing segment colliders. Keep the town and spawns accessible. Use the existing ground mesh and cliff batch to limit draw calls. Own `logic/worldGen.ts` and its tests, the `WORLD` section of `config.ts`, `play/RanchWorld.ts`, and any optional terrain input in `shared/horse-renderer/pasture.ts`. The horse batch and `play/ride.ts` belong to the driver.
3. **Integration and playtest.** Verify repeatable layouts and safe spawn routes, horse identity when batch slots move, readable number labels, and the solo and split-screen loop from lasso through town. Check Graphics and the horse lab in the browser. Compare draw calls with the current pasture and record any physical-device checks still pending.

### Follow-on slices

- **Water and landmarks.** Add a river with clear, traversable fords and oasis landmarks after deciding how banks interact with riders, horses, and answer-horse spawning.
- **Lighting.** Add a day/night cycle with a consistent light direction and readable number labels. Check projector contrast and the two-view cost.
- **Moving scenery.** Add bison and stagecoaches after defining their routes and interactions with the herd and riders.
- **Art and device review.** Match portraits to pasture horses and measure the ONN in one and two views with the Graphics presets.

## Earlier jobs

NR-A delivered the art pipeline and provisional portraits. NR-B delivered the riding, herd, lasso, arithmetic, and corral loop. NR-C proposed replacing setup with a shared join flow and was superseded when Phaser menus were retained. The three.js world and current menu behavior are recorded in [the migration decisions](NUMBER_RANCH_3D.md).

### Archived NR-A, NR-B, and NR-C briefs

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
**Scope:** `art-src/numberranch/**`, `art-candidates/numberranch/**`, `apps/numberranch/art/**`, `tools/art-pick/**`, plus any new generation script under `scripts/art/`. Nothing else.

Read `docs/NUMBER_RANCH.md` first — the whole decision log, especially decisions 3, 10 and 12.

Style: **bold flat cartoon** — thick outlines, flat saturated colour, minimal texture, high
contrast. It must read on a projector at distance and still be legible when a horse is small
on screen.

### Hard constraints

- **Everything is drawn top-down.** This is an overhead game (decision 12). Terrain, rocks,
  cactus, cliffs, the rider, props and the horses' world sprites are all viewed from above —
  not side-on, not three-quarter. Image generators default heavily to side and three-quarter
  views, so this needs active prompting and a rejection pass; a beautiful side-view rock is a
  failed asset.
- **Each horse also needs a profile view that matches its top-down sprite.** Same breed,
  colour, markings and tack, recognisably the same animal. The profile is what appears in the
  corral bar, the equation slots and town, where a top-down horse is unreadable as a
  character. The world sprite stays top-down; the profile is UI only.
- **The number on a horse is gameplay-critical** and must stay legible down to ~48 px. Design
  the horse so the number has a clear, high-contrast place to sit that markings do not break up.
- **Bodies are circles** (decision 3) and **radius scales with the number** (decision 10), so
  silhouettes must work across a range of sizes, and a high-numbered horse must look genuinely
  more magnificent — not merely scaled up.

### Volume

Generate **one image per asset, not four variants.** Cut from 4x on 2026-12-19: with a
possible three.js view layer ahead, top-down art may be thrown away, so volume on variants is
wasted effort right now. The picker therefore becomes a review-and-approve tool rather than a
vote between candidates — the user still reviews everything and can reject, but there is no
fave to pick.

**Order the work so the durable parts land first.** The user is considering an eventual
three.js view layer (see the design doc) — view only, mechanics unchanged. If that happens,
top-down world sprites are the assets that get replaced, while the horse **design sheet**
(each design's breed, colour, markings and tack, as a written reference) and the **profile
views** stay useful, because the corral bar and equation slots remain 2D UI either way. So:
settle the design sheet, then the profiles, then grind the top-down variants. Keep candidate
paths and the picker renderer-agnostic — no Phaser-specific assumptions baked into the
pipeline.

Lots and lots of horses. Cover the number range 1-144 as **six magnificence tiers** — 1-9,
10-19, 20-39, 40-69, 70-109, 110-144 — with **at least 4 distinct designs per tier** varying
breed, colour and markings, so roughly 24+ horse designs. Each design needs **one top-down
world sprite and one matching profile** — about 48 horse images, down from ~192 before the
variant cut. Breadth of recognisably different horses matters far more than polish on any one.

Also deliver, all top-down, one image each: the rider and the spinning lariat; grass, desert
and rock terrain tiles (tileable); rocks, cactus and cliff faces; and incidental western props.

### Picker

The repo already has one: `tools/art-pick/server.mjs` is a dependency-free local server with
per-game modes (`--world`, `/garden/`, `/birthdays/`) that serves `art-candidates/` and
reads/writes a `picks.json`. **Add a Number Ranch mode to it** rather than building a second
tool — serving `art-candidates/numberranch/` and writing `apps/numberranch/art/picks.json`,
with an `npm run art:pick` style entry point. Follow the existing structure and port
conventions in that file.

With one image per asset there is nothing to vote between, so the picker is a review-and-approve
tool: the user walks the whole set and flags anything to regenerate. For horses it must show
**the top-down and the profile side by side** so they can confirm at a glance that both depict
the same animal — that pairing is the main thing needing human eyes.

Do not spend effort on screenshot verification of your own output — the user reviews via the
picker. Commit once on `art/number-ranch`. Do not push, merge or switch branches.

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

**Every gameplay rule must live in `logic/`, Phaser-free, with `play/` and `hud/` as a thin
view layer over it.** No rule may live inside a Scene. This is not style preference: the user
is considering an eventual three.js view layer (view only, mechanics unchanged), and stage 1
already holds to this separation, so regressing it would be expensive to undo.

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

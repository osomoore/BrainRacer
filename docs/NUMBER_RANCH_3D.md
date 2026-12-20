# Number Ranch — move to the three.js renderer

Number Ranch is moving from Phaser 2D to the three.js renderer proven by the horse rendering
lab (`apps/horse-sandbox`, `docs/HORSE_RENDERING_SANDBOX.md`). **2D is abandoned for the game
world.** Decided by the user 2026-12-20 after the overnight lab came out well: 139 horses at
60 FPS in 7 draw calls, versus a 2D budget of ~50 horses each drawn once per camera.

This is a **view-layer change only**. Every gameplay rule already lives in
`apps/numberranch/logic/` as pure Phaser-free code — rider, collision, horse AI, lasso,
targeting, ranch, arithmetic, equations — and none of it changes. That separation was
maintained deliberately through stages 1 and 2 for exactly this move.

## Decisions (user, 2026-12-20)

13. **three.js is the renderer for the game world; Phaser is gone from gameplay.** The lab's
    approach carries over wholesale: one instanced geometry and material per model, a shared
    pose atlas (16 poses per gait in a half-float texture) sampled per horse, instanced
    scenery batches, soft instanced contact shadows with no shadow-map pass, and a 2D overlay
    for labels that skips overlaps.
14. **Phaser menus stay, and are torn down when play starts.** The existing `TitleScene`,
    `SetupPlayerPanel` and `AdminPanel` are reused as-is rather than rewritten; the Phaser
    game is destroyed on entering the pasture and re-created on returning. The **in-game HUD
    — corral bar, equations, score, tug bar — is DOM**, not Phaser. Rationale: a full-screen
    Phaser canvas compositing over the three.js canvas for the whole play session is a real
    per-frame cost on the Mali-G310 TV box, where the budget is 33 ms; a DOM overlay is
    GPU-composited and costs nothing comparable. Menus pay no per-frame cost because they are
    not alive during play. This also supersedes the queued NR-C join-flow job for now.
15. **Quality stays switchable rather than gated on a TV-box measurement.** The ONN has not
    been measured with 3D and the lab's numbers are from an RTX 3060, so the horse model
    (Field 168 / Field 300 / KernelCAD / Quaternius), scenery density, shadows, labels, render
    resolution, animation rate, camera angle and zoom distance must all remain adjustable at
    runtime. The default model is deliberately undecided — pick it from ONN data later.

In the pasture, **F9** or **Start** opens Graphics. With a controller, use up and down to
move between controls, left and right to change a setting, and B to close. The Graphics
overlay shares its settings and renderer metrics with the horse lab.

## What carries over from the lab

The lab's renderer modules are the foundation, not a reference to copy from. Extract the
reusable pieces (`horseAssets`, `horseBatch`, `poses`, `pasture`, `fieldModels`) into a shared
location both the lab and the game import, and refactor the lab to use it so it keeps working
as a performance testbed. Do not fork the code into two diverging copies.

The lab's own `herd.ts` is demo-only: wild horses in the game come from `logic/ranch.ts`, which
already owns wander AI, separation steering, numbers, spawning and supply.

## Scope of the first push to dev

The full stage 2 loop, rendered in 3D, working on **pad and keyboard**: riding, the wild herd,
targeting, lasso, tug-of-war, corral, equations, scoring and the town stub. Touch can follow.

The horse **profile** art generated for the corral bar and equation slots is still correct and
should be used — those stay 2D UI. The top-down horse sprites are now obsolete.

## Testing note

Run the suite with `npm test`. Do **not** invoke `node scripts/vitest.mjs run <path>`: the
wrapper already injects `run`, so extra arguments are consumed as filename filters and quietly
run a subset. A full run is 296 files / 2637 tests.

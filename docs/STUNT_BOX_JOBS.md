# Stunt box fixes (2026-11-30): Codex job specs

Integration branch `fix/stunt-box` (off `dev`). Each job runs in its own worktree/branch off `fix/stunt-box`.
Follow AGENTS.md (budget and helper rules, at most one e2e spec, no screenshot loops). Stunt code is `apps/stunt/`;
design in `docs/STUNT.md` ("Fifth pass"). Pass/fail stays decided by pure logic; the sim only acts it out.
Done for every job: `npx tsc --noEmit` clean, `npm test -- apps/stunt` green, new/changed pure logic has Vitest tests.
Do only what the job says: no extra features, art, wording or rules.

Background: on the user's onn TV box (Android WebView, Mali GPU, about 2 GB RAM) the stunt game locks up totally:
single player after several panels before the track ends, and 2 players right after the second player joins.
Logic is fast (900 tracks stress-tested, worst 90 ms on PC). Leading suspect: memory. Ground art is baked into
1024-px-wide canvas chunks filled with dirt from the track down to ground level, every panel stays built until the
track ends, and the ground canvases alone estimate at 70-250 MB per track per pane (held as canvas + GL texture).

## SB-A: pit under every shared gate
Today each panel ends: flat, small gate kicker (lip 0.37 units), jump through the exit gate opening (wheels 0.2 units
over the opening floor), land on the next panel's entry flat at the same height. The ring sits right on the ground, so
the kid can check the answer against the ground at the gate instead of the numbers.
- Under every shared gate (and the last panel's gate before the finish), the ground stops at the gate kicker's lip and
  only resumes at the landing on the far side: a pit (a `ground.gaps` entry, drawn like the other pits). No ground
  under the opening or next to it on either side.
- The car's flight still passes through the middle of the opening when the answer is right and lands on the far side
  at the same height (tangent, no slam), so chained legs hand over exactly as now (`handover`, `RunPlan.exit`).
- Wrong answers still hit the wall as now. The wall below the opening continues down into the pit (a pillar), so a
  too-low or too-high opening is still a wall hit; crash debris falls into the pit (`Pane.debrisFloor` and any code that
  assumes ground in front of the gate).
- Live-ramp panels (operator/operand asks) keep fixed walls while the answer changes.
- Files: `apps/stunt/logic/geometry.ts`, `logic/styles.ts` (gateShape/gateGround), `logic/run.ts` if needed,
  `config.ts` (STUNT_GEOM gate keys only), `art/panel/ground.ts` (pit drawing only), `art/panel/walls.ts`,
  `play/Pane.ts` (`debrisFloor` only), their tests.
- Tests: every gate has a gap whose range covers [lip, landing] around the shared wall, for all levels over many
  seeds; a correct run passes and lands on the next panel; a wrong opening hits the wall.

## SB-B: Debug switch on the pick-a-track hub + on-box error/memory readout
- Hub (`Pane.openPick`): a small "Debug" toggle button (>= 120 px tap target, works with pad/keys in the hub's grid
  navigation). Its on/off state is device-local (localStorage, not the profile save, not synced). Default off.
- When on: a small overlay in each pane's HUD camera corner (text >= 32 px is fine here, it is for grown-ups) showing
  FPS, live texture count and the total pixel memory of canvas textures (MB, sum of w*h*4 of `scene.textures` canvas
  entries), JS heap if `performance.memory` exists, panels built, and the last error.
- Always (debug on or off) install a global catcher for `window.onerror` and `unhandledrejection` in the stunt app.
  When debug is on, an error shows as a red box with the message and the first lines of the stack, readable from the
  couch. Also catch an exception thrown inside the Phaser game step (an uncaught throw in the RAF callback stops the
  loop and looks like a total freeze), so the error box can show it.
- WebGL context lost (`webglcontextlost` on the game canvas) is recorded the same way ("GPU context lost").
- Files: new `apps/stunt/hud/DebugOverlay.ts` (+ pure helpers with tests, e.g. `apps/stunt/hud/debugInfo.ts`),
  `play/Pane.ts` (hub button + overlay hookup only), `shell/game.ts` / `main.ts` (error hooks), `config.ts` (a new
  `STUNT_DEBUG` section only).

## SB-D: shorter tricks; the full panel fits a 2-player pane
- Shorten the tricks a lot: no long triple hops (`bumps` becomes one or two small hops), shorter loop/hoops/gap/
  bounce/water/mud/snow/hill/dip/kicker pieces, shorter landing run-outs where safe. Keep every trick still readable
  and still physically correct (the layout planner keeps the car landed before the next piece).
- 2 players use the same number of tricks per panel as 1 player (`tricksNarrow` = `tricks`).
- Target: at the 2-player aim framing (pane 960 x 1080, `frameAim`), the whole panel from entry wall to exit wall,
  including all tricks and the up/down math transition, fits on screen at a zoom no lower than `STUNT_PLAY.minZoom`,
  for every level and the worst case over many seeds and answers (live ramps included).
- Files: `apps/stunt/logic/features.ts`, `logic/generator.ts` (only if needed), `logic/camera.ts` (only if needed),
  `config.ts` (STUNT_GEOM trick keys, STUNT_LEVELS tricks), their tests. Do not touch gate geometry (SB-A owns it).
- Test: the fit target above over all levels, many seeds, every possible answer.

## SB-C (after A and D merge): cut ground-art memory
- Bake only a band around the track (strip, shadow, kicker/checker marks, chevrons) instead of dirt down to ground
  level; fill the dirt below with tile sprites / shared textures. Keep rule 15 (no live Graphics paths).
- Free panels the car has passed (keep the current panel, the one before it and the next one built); rebuild them on
  demand for Run all / Replay without a visible hitch where possible.
- Report before/after canvas-texture memory for one 1P and one 2P track (using the SB-B readout numbers or the same sum).

## SB-E: fast track generation (no physics in the fit search)
Measured (PC, Advanced): `generateTrack` median 20 ms, worst 370 ms; planning the 5 final panels from scratch only
13-30 ms. The cost is `fitPanel` (generator.ts): every candidate runs `panelGeometry` -> `planLayout`, which simulates the
whole panel for every possible answer (operand asks: ~20) for up to 14 rounds. The box is ~10x slower than the PC.
- Landing table: the extra flat each piece needs after it (its landing overhang: the car is back on its wheels and has
  rolled `recoverPx`) is a property of the piece, not the panel: kick zones set the launch speed, so a piece's flight
  does not depend on what came before. Compute it once per piece (each feature; each math style per height delta,
  and the gate) by simulating that piece alone on flat ground, using the worst case over the entry speeds the car can
  arrive with where the piece is speed-dependent. Memoize it in a module-level table (lazy, per unitPx), not per
  panel.
- `planLayout` uses the table (spacer after a piece = its overhang), with no iterative whole-panel simulation rounds.
  Live-ramp panels take the max over every possible delta from the table. Walls still never move while the answer
  changes.
- `fitPanel` checks width with the same arithmetic (`buildGeometry` with the table layout), with no `simulate` calls per
  candidate, so what the generator accepts is exactly what play builds.
- Keep: same panel fit target (SB-D test), every landing test (cars landed `recoverPx` before every next piece and the
  gate kicker, for every answer), SB-A gate pits.
- Done: `generateTrack` makes no `simulate` calls once the table is warm (test with a counter or spy, not a timing
  assert). Report generate/plan timings (median and worst over 200 seeds per level) before and after.
- Files: `apps/stunt/logic/geometry.ts`, `logic/generator.ts`, `logic/features.ts` / `logic/styles.ts` (only to expose
  per-piece data), `logic/run.ts` only if needed, `config.ts` (STUNT_GEOM only), tests. Do not touch art or play files
  (SB-C is editing them).

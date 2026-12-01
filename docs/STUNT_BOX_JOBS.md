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

# Round 2: user feedback after testing (2026-11-30 evening)

## SB-F: gate chasm centred on the gate (after SB-E)
SB-A put the pit from the gate kicker's lip to the touchdown point, and the touchdown edge sits right next to the wall,
so the kid still sees exactly where the ground (and so the answer height) is.
- The chasm extends well out on BOTH sides of the gate opening, left and right, with the gate centred in it.
- Look: not the dark square pit (that reads as the water/pit trick). It is the dip between two adjacent hills: the
  ground before the gate rounds down over a crest into the chasm with a small launch lip, and the far side rises out of
  the chasm in a rounded hill shoulder; the chasm bottom is out of view or a soft dark valley, not hazard stripes.
- The flight launches from the lip, passes through the middle of the opening and touches down tangent on the far
  hill's top at the arrival height, far enough past the gate that the landing edge doesn't sit next to the wall.
- Keep: shared gates, handover, fixed walls for live ramps, wrong answers hit the wall, debris falls into the chasm,
  the SB-D fit target and landing tests (re-tune with SB-E's landing table if needed).
- Files: `logic/styles.ts` (gate shape), `logic/geometry.ts`, `logic/run.ts` if needed, `config.ts` (gate keys),
  `art/panel/ground.ts` + `art/panel/walls.ts` (gate chasm look), `play/Pane.ts` (`debrisFloor` only), tests.

## SB-G: 2 tricks per panel, every hop is a real hop (after SB-E)
SB-D shrank the launch tricks so much that some (the small kicker/bumps) give the car basically no air.
- 2 tricks per panel, in 1P and 2P (`tricks` and `tricksNarrow` = 2).
- Every launching trick (kicker, bumps, hill, gap, hoops, bounce) gives a real, visible hop: set a minimum air time and
  peak height in config and test it for every launch trick. Use the room freed by the third trick to lengthen them.
  A trick that can't give a good hop in the space is not used.
- Keep the SB-D fit target (whole panel fits a 960-px pane at `minZoom`) and the landing tests.
- Files: `logic/features.ts`, `logic/generator.ts`, `config.ts` (STUNT_LEVELS tricks, STUNT_GEOM trick keys), tests.
  Don't touch gate code (SB-F).

## SB-H: HUD and course labels
- The math numbers drawn on the course (start number, the ramp's operation label such as "+5", the end number at the
  opening) are drawn at double their current on-screen size. Keep them clear of each other and of the track.
- Go and Run All move to the bottom-left corner of the pane (today they can cover the opening's +1/-1 adjustment under
  the exit gate). Check 1P and both 2P panes.
- The little flag-shaped value markers (the badges/plates with a pointer at a height): near height 20 they cover the
  track run. Place them higher so they never cover the track or the car's path (they may sit above the course top).
- Files: `hud/AnswerHud.ts`, `art/panel/labels.ts`, `art/panel/plate.ts`, `art/panel/panelView.ts` (label placement only),
  `config.ts` (STUNT_HUD / STUNT_ART label keys), tests. Don't touch play/Pane.ts or geometry.

## SB-I: finish card
- The finish card gets a "Replay All" button (replays the track just finished, as the hub's Replay does), next to
  Next track and Tracks; pad focus/badges work as on the other cards.
- A newly unlocked part or vehicle is NOT put on the car automatically any more (today `finish()` calls
  `car.setModel(carModel(save))` with the new part equipped, and `finishTrack` may equip it). It is advertised on the
  card instead ("New part: Red paint! Try it in the Garage"). The save still unlocks it.
- Files: `play/Pane.ts` (finish card only), `logic/save.ts` (`finishTrack` only), tests.

## SB-J: bug: changing paint on the sports car turns it into the normal car
- Repro: Garage, pick the sports car, change paint: the car shown (garage preview and on the track) becomes the
  normal car. `save.vehicle` and `carModel()` look right, so look at the rig/art (paint layer drawn from the stock
  body, mergeModel, painted textures keyed without the body, etc.). Fix the root cause for every vehicle and paint.
- Files: `art/car/*`, `garage/*` as needed (and the Workshop rig only if the cause is there; say so), tests.

# Math Stunt Racer — design and build guide

Fourth app in the family, next to Brain Racer, Adventure Workshop and Adventure World (`stunt.html`, code in
`apps/stunt/`). A toy race car drives through a chain of side-view panels. Each panel is one addition or subtraction
problem: the car enters at the height of the first number, a ramp carries it up or down by the second number, and the
player sets the opening in the exit wall to the answer. A right answer lets the car through to the next panel. A
wrong one smashes the toy car into the wall and its parts bounce everywhere. The player fixes the answer and tries
again. Finish every panel to complete the stunt track.

Branch: `feature/stunt` (from `dev`). Started 2026-11-30. **New session? Start with `docs/STUNT_HANDOFF.md`.**

## Status (2026-11-30)

Playable end to end: title/join (1–2 players) → profiles → level pick (per pane) → panels one at a time with the
place-value dials → crash (car breaks apart, rebuilds) or pass (next panel) → finish card (stars, a new cosmetic part
goes straight on the car) → next track. Split screen with 2 controllers/keyboards works (each pane its own track,
camera, HUD; compact controls at half width). Checked in headless Chromium only (software GL, ~24 fps): real pads, TV
box, phone touch, audio by ear and projector legibility are still to check. Not done yet: garage (choose parts),
launcher tile (needs approval), e2e test, ComfyUI export/paint script for `allStuntArtJobs()`, portrait phone mode.

## Decisions (user, 2026-11-30)

- **One panel at a time.** Set one answer → launch → watch → next panel.
- **Not linked to other apps' progress.** Stunt Racer shares **assets** (Race Shop car art via `buildRig`, Workshop
  audio, shared menu UI) and **profiles** (`shared/profiles.ts`) only. It never reads the Workshop or World saves,
  never uses the player's Race Shop build. Its own cars and cosmetic unlocks live in its own save.
- **Existing apps are not affected.** Stunt Racer imports from `apps/workshop/` and `shared/` read-only and never
  edits them. Only repo-level additions: `stunt.html` and one Vite input entry. The launcher tile
  (`shared/hub.ts` `GAMES`) is added only when the user approves.
- **Platforms:** PC and set-top box with controllers (1–2 players, side-by-side split screen, 960×1080 per pane);
  keyboard for development; mobile = 1 player, touch, landscape (the shared mobile shell). Layout code works in any
  pane rectangle (a split pane is already portrait-shaped), so a portrait phone mode can be added later without new
  layout logic.
- **Fun features are math-neutral.** A panel may hold any number of stunt features (loop, snow drift, water splash,
  hoops…) *before* the math ramp. A feature always starts and ends at the same height, so "loop, then +5" works
  and decorations never change the next value.
- **Place-value entry (user, 2026-11-30).** A target number is entered by changing the **tens and ones digits
  independently**: left/right selects the place, up/down changes that digit (no carrying between places); the
  opening (or the ramp, in `operand` panels) jumps by 10 or by 1. Touch: a ▲/▼ pair under each digit. With heights
  below 10 only the ones digit is shown. Level ranges are `0–9` or `0–19`, so every digit combination is a valid
  height (later `0–99` the same way).
- **Painted art later (user, 2026-11-30).** Track art will be repainted with the user's local ComfyUI. Every stunt
  texture is a named job in one registry (`apps/stunt/art/textures.ts`) with a code-drawn fallback; painted PNGs in
  `public/art/stunt/` + `manifest.json` (same format as the Workshop pipeline, `docs/WORKSHOP_ART_PIPELINE.md`)
  replace them at runtime with no code change. Geometry, ruler numbers and labels stay code-drawn on top.
- **Zoom and pan.** Each pane's camera zooms out to fit big height differences and pans up/down to follow the car.
- **Extensible.** New problem kinds (greater/less-than comparisons later), new ramp styles, new features and new
  themes are registry entries, not edits to the core.
- **Workflow:** orchestrator (Opus) owns contracts and integration; Sonnet/Haiku sub-agents build packages in
  their own worktrees with disjoint file ownership (same process as `docs/NEXT.md`).

## Stunt-track redesign (user, 2026-11-30, second pass)

- **Scale:** fixed camera, `STUNT_CAMERA.unitsPerScreen` (24) height units per pane height; heights 0–19 always fit
  with ground below for the controls. The view pans along the track and rises only for high tracks or big air.
  Smaller car (`carFitUnits` 0.8), gate gap one number tall (`openingUnits` 1.15).
- **No bottom bar:** equation floats at the top; big `+10 / −10 / +1 / −1` (or `+ / −`) buttons and GO sit in the
  ground right under the gate and follow it (`hud/AnswerHud.ts` `placeUnderGate`). Pads/keys: left/right picks the
  place, up/down changes it.
- **Stunt motion = physics sim** (`logic/run.ts`): fast cruise, leaves the ground over crests and kicker lips,
  ballistic flight, bounces on hard landings, loops, bounce pads; deterministic fixed step. Fun features
  (`hill`, `dip`, `gap`, `bounce`, `loop`, `hoops`, `water`, `snow`, `mud`) are ground profiles that start and end
  at the same height. Ramps are smooth S-curves (`curve`) or solved jumps (`jump`); no stairs in play.
- **Worked backward from the gate:** the exit run is a landing platform at the arrival height; jump kickers set the
  exact speed that lands the car on it; past `settleFrac` no more bounces, so the car always meets the gate on its
  wheels at the answer height (tested over every level × 25 seeds × right/wrong answers).

## Third pass (user, 2026-11-30)

- **Packed, narrow panels:** the generator packs stunts into `STUNT_GEOM.panelWidth` (3500 px), so at the start the
  1P camera shows the whole panel (car and gate). Split-screen panes keep a minimum zoom and pan from car to gate.
- **Layout planned around the flights (no hidden forces):** every launch (hill, kicker, hoops, gap, jump ramp) is
  solved from its lip speed; the ground after the lip follows the flight (chord under the arc, then a landing ramp
  that starts at the arc's slope), so the car touches down tangent and rolls on. `planLayout` simulates each panel
  and adds flat track only where the car would still be airborne before the next piece or the gate.
- **Water / mud** are sunken pools in the ground (`stunts.pools`); the art fills them in front of the car.
- **Equation:** big and centered at panel start, then a giant faint title above the track while aiming, then pulled
  to the front at the end of a run (green check / red cross + shake).
- **Launcher:** build info moved into a small "i" popup.

## Fourth pass (user, 2026-11-30)

- **Bumps** are chained mini-launches (each lands tangent on its own downslope): no early hit on the third bump.
- **Camera:** the bottom edge starts `STUNT_CAMERA.belowStart` (8) units under the start height and only goes lower
  for the gate (plus its control band) or a dip; less dirt on screen.
- **No empty stretches:** shorter run-in / tails / landing platform; the generator keeps filling the width budget
  with short stunts (repeats allowed, never back to back). Every track is 5 panels.
- **Gate jump (Easy and up, `style: 'gatejump'`):** the panel ends in a kicker whose arc passes THROUGH the gate
  opening in mid-air (wheels `gjClear` above the arrival floor, coming down at >= `gjSlope`, horizontal speed capped)
  and touches down in a bowl after the gate; the bowl and `nextOriginX` come from the true answer so the layout
  never moves while the player adjusts. A wrong height hits the wall mid-air; debris falls into the pit.
  Starter keeps ground-level gates (`curve`).
- **Chained runs:** a pass keeps driving into the next panel (an extra leg that usually crashes at the unset gate;
  never a miss). Then GO = this panel only, Run all (pad Y, keys 1/0) = every solved panel from the start. Panels stay
  built side by side; the sim carries speed from one leg to the next (`simulate(..., { startSpeed })`).
- **Exact launches:** every kicker hands the car its solved launch velocity at the lip, so planned landings are hit.

## Fifth pass (user, 2026-11-30) — supersedes older sections where they differ

- **Levels:** `starting` = Starting Stunts (1–10, find the result), `mid` = Mid Math (1–20, result), `advanced` =
  Advanced Tricks (1–20, find the OPERAND). + and − everywhere, no zero in any equation. Mid/Advanced: at least two of
  the three values in 10–20 and the start or the result always in 10–20 (`STUNT_LEVELS.band`). Other kinds deferred
  (`operator` kept in the registry, unused).
- **Entry:** one +1 / −1 pair (pad/keys up/down), hold to repeat (`play/hold.ts`, `STUNT_HUD.hold`). The place-value
  entry (`numberEntry.ts`) is kept for bigger numbers later; gameplay uses `stepEntry`.
- **Panel:** entry flat → tricks → MATH TRANSITION (start → result, `panel.mathAt` tricks before it) → tricks → flat →
  gate kicker → jump THROUGH the target opening → lands on the next panel's entry flat at the same height. Exactly 3
  math-neutral tricks per panel (2 on narrow/split panes), panel as short as its pieces. Two baselines only (start and
  result); trick ground stays within 0.75 units of its baseline. Transition styles: `curve` (|d| ≤ 2), `jump` (launch
  up / lip, drop-off and catch ramp down), `booster` (speed strip + steep ramp), `bouncer` (pad onto a ledge).
- **Shared gates, continuous motion:** `nextOriginX = exitWallX`; each leg of a chained run starts from the car state
  the previous leg handed over at the gate (`simulate(..., { startState, final })`, `RunPlan.exit`). Sim lands on a
  wheel, levels the pitch before touchdown, seats wheels (no ground penetration).
- **Art:** no rulers; faint height lines; three big labels (start value at the start height, `+ n` under an addition /
  `− n` above a subtraction transition, ending value on the target opening, moving with it). One theme per track.
- **Vehicles:** one constant world scale (`STUNT_CAR.worldScale`); accessories stick out, the body never shrinks.
  Van at start, sports car after a Mid Math track, pickup after an Advanced Tricks track. One visible cosmetic part per
  finished track, shared by every vehicle (`UNLOCK_ORDER` in `logic/save.ts`; no bodies or invisible parts).
  Garage (`apps/stunt/garage/`) on the hub: pick vehicle, equip parts. Save v2; older saves are wiped (beta).
- **Replay:** the last finished track only (`save.lastTrack`, rebuilt from seed/level/tricks + answers). Hub → Replay:
  the list of all equations, then one run over the track showing each equation as its panel is driven.

## Core idea: height is the number line

- Heights are integers `0..maxHeight` (per level). One unit = `STUNT.unitPx` world pixels (design 90 px).
- Panel `n` exit height = panel `n+1` entry height, so the track is a running total (a random walk the generator
  keeps inside `0..maxHeight`).
- Every panel shows a **ruler** (numbered ticks) on the entry and exit walls. Labels are counter-scaled against the
  camera zoom so they stay ≥ 40 px on screen.
- The opening's **floor** is the answer height; the gap is `STUNT.openingUnits` tall. The car's wheels ride the
  path line, and the car is scaled to fit `STUNT.carFitUnits` (< openingUnits) whatever its Race Shop parts, so
  cosmetics never change the math.

## Panel anatomy (left → right)

```
| entry wall |  run-in  | feature | feature | … |  math ramp (+b / −b)  | run-out | exit wall (opening) |
   ruler        flat      net 0      net 0           style-dependent                 ruler + opening
```

Segments: `entry` (flat at `start`), zero or more `feature` (net height 0), exactly one `math` (start → arrival),
`exit` (flat at arrival, ends at the wall). Later panels may chain several math segments ("+3 then −1"); the
type already allows it.

## Problem kinds (registry: `apps/stunt/logic/problems.ts`)

Each kind defines what the player adjusts, the choices, and how an answer becomes an **arrival height** (where the
car actually goes) and an **opening height** (where the gap is). Pass = arrival equals opening.

| Kind | Shown | Player adjusts | Opening | Car arrives at |
|---|---|---|---|---|
| `result` | start, `+b` on the ramp | the opening (tens + ones digits) | the answer | the true result |
| `operator` | start, `? b` on the ramp, fixed opening | `+` or `−` | true result | start ± b (their choice) |
| `operand` | start, `+ ?` on the ramp, fixed opening | the ramp size (digits) | true result | start ± their number |
| `compare` (later) | two numbers | one of three gates (<, =, >) | — | — (kind adds its own geometry) |

In `result` panels a wrong answer still shows the right one: the car always follows the true path, so it smashes into
the wall exactly at the correct height. In `operator` and `operand` panels the ramp redraws live as the player
changes it (it is the manipulative); the car follows *their* ramp and misses a fixed opening.

## Ramp styles (registry: `apps/stunt/logic/styles.ts`)

| Style | Look | Used by |
|---|---|---|
| `stairs` | one visible step per unit, easy to count | Starter, Easy |
| `ramp` | smooth slope, label only | Medium |
| `jump` | kicker ramp launches the car; a ballistic arc reaches the wall at the arrival height | Hard |

A style is pure geometry (how the math segment's ground and car path look for `h0 → h1`) plus an art builder.

## Features (registry: `apps/stunt/logic/features.ts` + `apps/stunt/art/features/`)

`loop` (loop-the-loop), `snow` (plow through a drift, snow spray), `water` (splash through a puddle), `hoops`
(jump through bright circus hoops; star-burst rings, no real fire), `mud` (splat). Each: pure geometry (length in
units, car path offsets with `dy(0) = dy(end) = 0`, a speed factor) + art (static scenery, a reaction when the car
passes). More later: ramps over a sleeping dino, bubble wash, bouncy trampoline, conveyor belt.

## Levels

| Level | Heights | Operand | Ops | Style | Asks | Features / panel | Panels |
|---|---|---|---|---|---|---|---|
| Starter | 0–9 | 1–3 | + | stairs | result | 0–1 | 4 |
| Easy | 0–9 | 1–5 | + − | stairs | result | 1 | 5 |
| Medium | 0–19 | 1–9 | + − | ramp | result 75 %, missing 25 % | 1–2 | 6 |
| Hard | 0–19 | 2–9 | + − | jump | result 60 %, missing 40 % | 1–2 | 8 |

All numbers in `STUNT_LEVELS` (`apps/stunt/config.ts`). The level is chosen per player before a track.

## Flow per pane

`aim` (adjust; the camera frames the whole panel) → `run` (car drives the planned path; the camera follows) →
`pass` (car rolls through, camera pans to the next panel; the next panel's answer starts at its entry height) or
`crash` (pieces scatter and bounce, poof, the car reassembles at the panel start, back to `aim` with the last answer
kept) → after the last panel `finish` (celebration, stars, unlock).

**Pass/fail is decided by pure logic before the run starts** (like the Workshop). The animation acts it out. Arcade
physics is used only for cosmetic debris.

## Rendering and split screen

- Phaser 3.90, 1920×1080 logical, `Scale.FIT`. Arcade physics (gravity) only for debris.
- Each pane has its own world camera with a viewport = pane rect. Pane `i` builds its world at `y` offset
  `i * STUNT.paneWorldOffset`, so cameras never see the other pane's objects (no camera filters needed).
- HUD per pane uses a second, unzoomed camera over the same rect; HUD objects sit in a separate far-off region.
- Bake rounded shapes to textures (CLAUDE.md rule 15). Gameplay text ≥ 40 px. No word popups.

## Car and crash

- Cars are Race Shop side rigs: `buildRig(scene, 'race', model, 'side')` from `apps/workshop/art`. Models are
  Stunt Racer's own presets and unlocks (`STUNT_CARS`), never the player's Workshop build.
- **Break apart without touching Workshop code:** read the rig's public `parts` (one list of images per aspect),
  copy each visible image into a debris sprite at its world transform, hide the rig, give the pieces arcade bodies
  with comic impulses (wheels roll away, hubcap spins, spring boings, body flips), let them bounce, then poof
  (sparkle puff) and reassemble at the start.

## Rewards (cosmetic only)

Stars per finished track (one per panel passed on the first try, minimum 1). Stars unlock Race Shop variants for the
Stunt Racer car (paint, wheels, spoiler, rocket, body, shape) in Stunt Racer's own garage. Nothing changes the math.
Save: `localStorage` key `stunt.players.v1` (per profile id). Family sync: later.

## Code map

```
stunt.html                     entry page
apps/stunt/main.ts             boot (game or ?dev=<Name>)
apps/stunt/config.ts           tunables (sections per package)
apps/stunt/core/types.ts       pure contracts (orchestrator-owned)
apps/stunt/core/runtime.ts     Phaser-facing contracts (orchestrator-owned)
apps/stunt/logic/              pure: generator, problems, styles, features, geometry, run plan, camera fit, save
apps/stunt/art/panel/          walls, ruler, opening, ground, ramp styles, backdrop themes
apps/stunt/art/features/       feature scenery and reactions
apps/stunt/art/car/            StuntCar (rig wrapper, pose on path, scatter + reassemble)
apps/stunt/shell/              Title (join), Profiles, Level pick, StuntScene (panes), Garage, Finish
apps/stunt/hud/                per-pane HUD, touch controls
apps/stunt/dev/                dev scenes: ?dev=<Name>
```

## Packages (phase 1, parallel)

| Pkg | Owner | Paths | Notes |
|---|---|---|---|
| S1 logic | Sonnet | `apps/stunt/logic/**` | generator, problem kinds, styles, features, geometry, run plan, camera fit, save + tests |
| S2 panel art | Sonnet | `apps/stunt/art/panel/**`, `apps/stunt/art/features/**`, `apps/stunt/dev/PanelArt.ts` | builds from `PanelGeometry` |
| S3 car | Sonnet | `apps/stunt/art/car/**`, `apps/stunt/dev/CarCrash.ts` | rig wrapper, scatter, reassemble |
| S4 shell | Haiku | `stunt.html`, `apps/stunt/main.ts`, `apps/stunt/shell/{Title,Profile}Scene.ts`, `vite.config.ts` (one input line) | copies World's join/profile pattern |

Phase 2 (orchestrator + agents): `StuntScene` with panes and flow, HUD, touch controls, level pick, garage, finish
screen, e2e smoke test.

## How to run

`npm run dev` → `http://localhost:5173/stunt.html`. Dev scenes: `stunt.html?dev=PanelArt`, `?dev=CarCrash`.
Quick start (dev only): `stunt.html?play=1&level=easy&seed=3` (or `play=2`).

## Painted track art (ComfyUI)

Stunt art follows the Workshop's "code owns geometry, ComfyUI owns the painting" split
(`docs/WORKSHOP_ART_PIPELINE.md`). Everything the stunt art bakes is a named job in **one registry**,
`apps/stunt/art/textures.ts` (`allStuntArtJobs()`, pure, no Phaser, so a script can export the shapes and paint them):

- **Key scheme:** `stunt:<group>:<name>`, groups `wall`, `opening`, `ground`, `step`, `ramp`, `kicker`, `badge`, `fx`,
  `loop`, `snow`, `water`, `hoops`, `mud`, `backdrop:<theme>` (`sky`, `far`), `prop:<theme>` (`a`, `b`, `c`).
  Each job has `kind` `shape` (fixed-size piece drawn by code, repaint over it), `tile` (seamless; ground dirt/strip,
  wallpaper, far band) or `prompt` (prompt-only, e.g. sky gradients), plus `w`/`h` pixels, `prompt`, `negative`.
- **Runtime:** `stuntTexture(scene, key)` (`apps/stunt/art/paint/painted.ts`) returns the key after baking the code
  shape, or uses the painted PNG when `public/art/stunt/manifest.json` (same format as the Workshop's `PaintedManifest`:
  `key -> { file, w, h, specHash }`, files next to it) has the key **and the PNG has exactly the job's size**. A late
  PNG upgrades the canvas texture in place; art that composites textures (ground, walls) rebuilds once. A missing
  manifest means all code shapes, no errors. URLs are relative (`art/stunt/`).
- **Compare:** `stunt.html?dev=PanelArt` (painted) vs `stunt.html?dev=PanelArt&art=shapes` (code shapes).
- **What stays code:** geometry, ground outline, ruler ticks, ruler numbers, the opening's number and the ramp label
  text (always readable whatever is painted), focus glows and particles (white fx textures are tinted at runtime).
  Ground and walls are composites of the registered tiles/blocks; stair blocks, arrows, hoops, loop halves and feature
  pieces are fixed-size pieces stretched to the segment.

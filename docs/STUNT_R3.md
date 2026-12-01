# Stunt Racer round 3 (2026-11-30): job specs

Integration branch `feature/stunt-r3` (off `dev` c5c0a9e: one bigger trick per panel, gate chasm, landing table,
debug switch). Each job: its own worktree/branch off `feature/stunt-r3`. Read CLAUDE.md. Stunt code: `apps/stunt/`.
Pass/fail stays decided by pure logic; the sim only acts it out. Kids 5-9: comic, never scary.
Testing: only what you change: `npx tsc --noEmit` clean + `npm test -- apps/stunt` green. No e2e. At most one
screenshot check if you change art (`npx vite --port <your port>` + Edge, `stunt.html?play=1&level=mid&seed=N`).
Do only what your section says. One commit on your branch.

## R1: the math transition is always a jumped gap (+ Cannon)
- Every math transition (start height -> result height) is a jump across a gap: no curve/ramp/stairs transitions.
  Going down: the car leaves a ledge and flies across a gap, landing tangent on the lower side. Small changes (+-1, 2)
  are gap jumps too.
- Going up: the car jumps a gap up to the higher side. Medium climbs: a bounce pad or a speed-boost strip before the
  lip gives it the momentum (today's `bouncer` / `booster`, re-tuned to always have a gap under the flight).
  Big climbs: the new **Cannon**: the car rolls into a cannon on the low side, a comic puff, and it is fired in an arc
  across the chasm onto the high side (no gore, a "poof" of smoke and stars).
- Live-ramp panels (operator/operand asks) keep fixed walls; wild wrong answers still need a sensible fallback shape.
- No gap anywhere else in a panel except this math jump and the shared gate chasm (R2 removes the Gap trick).
- Files: `logic/styles.ts`, `logic/geometry.ts` (math segment only), `logic/generator.ts` (`pickStyle` only),
  `config.ts` (STUNT_GEN, style keys), `art/panel/transition.ts` (+ a cannon texture via `art/textures.ts` / paint kit),
  tests. Keep the landing table (SB-E) and the panel fit/landing tests green.

## R2: trick set and trick logic (one trick per panel)
- Pool: Loop, Hoops, Hill jump, Bounce, Splash, Flip ramp (new), Wire (new). Remove Bumps, Dip, Snow, Kicker (fold its
  role into Hill) and the Gap trick from the pool. Mud stays only as the look of Splash on some themes (one trick).
- One trick per panel (already), and a track never repeats a trick (5 panels, 7 tricks).
- Every trick must be spectacular and big now that it has the panel to itself (no small hops).
- Loop: the car's speed follows the loop's height: it slows nearing the top and speeds up coming down (energy based,
  still always completes the loop).
- Flip ramp: a curved kicker; the car does one full backflip (360 deg) in the air and lands on its wheels. The sim
  samples carry the extra spin (or a `spin` field) so the art shows it; pass/fail unaffected.
- Wire: the track crosses a cable strung between two posts over a dip. As the car rolls along, the cable sags under the
  car: the car's path dips (deepest mid-span, a smooth curve) and the sag point travels with the car. Logic gives the
  path and exposes the post positions and the sag depth so the art (R3) can draw the cable as two straight spans from
  the posts to the car.
- Splash: the pool stays, sized up; flag the entry so the art makes a really big splash.
- Files: `logic/features.ts`, `logic/run.ts`, `logic/generator.ts` (trick pick only), `core/types.ts` (FeatureId and
  shape/sample fields), `config.ts` (STUNT_GEOM trick keys, STUNT_LEVELS pools), `art/features/features.ts` only to keep
  it compiling (map new ids to a placeholder; R3 draws them), tests (landing/fit tests stay green).

## R3 (after R2): trick art
- Flip ramp ramp art; the car visibly spins through the flip.
- Wire: two posts, the cable drawn as two thin rotated image spans (posts to the car's wheels; not a live Graphics
  path), the sag following the car; idle cable straight-ish with a slight sag.
- Splash: a really big splash on entry (tall plume, lots of droplets, ring waves), brown splat for mud.
- Files: `art/features/*`, `art/textures.ts`, `art/paint/*` (new shapes), `config.ts` (STUNT_ART feature keys).

## R4: one way to show the problem
- Remove the equation at the top of the pane and its pulse in/out (it covers the action).
- The start number sits above the entry pillar; the end number sits above the exit pillar, several units above the
  hoop, moving up and down with the selection (+1/-1). The operation stays on the course (the ramp's "+10").
- After each pass or fail: those numbers blink, then copies fly from their board positions to the bottom of the pane
  and form one big equation there ("9 + 10 = 19", the result green on a pass, red with the right answer shown after a
  miss is NOT required: just show what was tried), where it doesn't block the car running on into the next panel.
  It clears when the next panel's aiming starts. 1P and 2P panes; text >= 40 px.
- Files: `hud/AnswerHud.ts`, `art/panel/panelView.ts`, `art/panel/labels.ts`, `art/panel/plate.ts`,
  `play/Pane.ts` (result hooks only), `config.ts` (STUNT_HUD / STUNT_ART label keys), tests.

## R5 (after R4): every on-screen button has a controller button
- Audit every Button in `apps/stunt` (HUD, hub, finish/replay cards, garage, profiles, title). Each one gets a
  pad action and a keyboard key, and shows its badge when that device is in use (like GO's). Known gaps: the menu
  button shows no badge; the finish card's Replay All has no controller action at all.
- Files: the button owners only.

# Round 4 (user feedback after playing round 3)
Same rules as the header. Branches off `feature/stunt-r3`.

## Q1: full equation at the bottom, camera keeps the car clear of it
- Bring back the earlier equation strip (the boxed "6 + 11 = ?" style with the unknown box that fills with the chosen
  value, its look as it was before R4: see `git show c5c0a9e:apps/stunt/hud/AnswerHud.ts` and the old STUNT_HUD eq*
  keys), but pinned at the BOTTOM of each pane (1P and 2P), always visible while aiming and running.
- Pass/fail feedback happens on that bottom strip (its old pulse/colour, in place). Remove R4's blink + fly-to-bottom
  copies and its separate bottom equation.
- The camera (logic/camera.ts frameAim/frameFollow) reserves the strip's band: the car, the track it is driving and the
  hoop are never under the strip. GO / Run all (bottom-left) and the +1/-1 controls must not overlap the strip either.
- Files: `hud/AnswerHud.ts`, `logic/camera.ts` (+ tests), `config.ts` (STUNT_HUD/STUNT_CAMERA), `play/Pane.ts` (HUD
  calls only).

## Q2: numbers on the course: values in the hoop bars, operation as a growing arrow
- The start value is embedded in the entry gate's bar and the end value in the exit gate's bar (the striped pillar the
  hoop rides in), two height units above the hoop; the end value moves with the hoop as +1/-1 changes it. Replace the
  floating plates/flags.
- The operation ("+11" / "-4") is drawn on a big arrow at the math transition, pointing up (plus) or down (minus);
  its vertical length is the operand in height units on the course's scale (from the start height to the result
  height). It grows behind the car while the car makes the big transfer up/down and stays there. So after the panel you
  see: start value in the bar, the big arrow, the result in the far bar. Before the run (aiming) the arrow is not
  shown (the bottom equation shows the problem). Replay shows it the same way.
- While a panel is active, every number of the other panels (bars, arrows, labels) is faded out entirely.
- Files: `art/panel/panelView.ts`, `art/panel/labels.ts`, `art/panel/plate.ts`, `art/panel/walls.ts`, a new
  `art/panel/arrow.ts` (baked textures, no live Graphics paths), `play/Pane.ts` (run hooks to grow the arrow / fade
  other panels only), `config.ts` (STUNT_ART label/arrow keys), tests.

## Q3: wire between the edges of a pit, at ground height
- Today the cable hangs from bars at the top of tall poles, which can't be driven onto. Instead: the ground stops at
  the edge of a pit and continues at the far edge; the cable is anchored AT ground height at both edges (small anchor
  posts/bolts at the lip only) and the car drives straight onto it; it sags under the car (deepest mid-span) and is
  straight again behind it.
- Logic (`logic/features.ts` wire shape, `stunts.wires` anchors at ground height, a pit under the cable that is not
  a jump: the car rides the cable path) and art (`art/features/wire.ts`, ground pit look). Keep landing/fit tests green;
  if the landing table changes, run `npm run stunt:table` and commit the JSON.

## Q4: finish banner and roll-off; keep past panels longer
- After the last panel's gate: the car rolls on and off screen through a checkered-flag FINISH banner (an arch/banner
  across the track), camera lets it roll out, then the finish card.
- Past panels disappear too soon (sometimes while still on screen). Keep panel art until it is fully off screen (check
  against the camera view each frame or on leg changes) while still freeing panels that are far behind (memory: keep
  at most ~3 built).
- Files: `play/Pane.ts` (finish run + keepPanels only), `logic/run.ts` (final roll-out if needed), new finish banner
  art in `art/panel/` + `art/textures.ts`, `config.ts`, tests.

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

# Stunt Racer round 6 (2026-12-01): job specs

Integration branch `feature/stunt-r6` (off `dev` ccd3bcb). Each job: its own worktree/branch off it. Read CLAUDE.md
and `docs/STUNT_R5.md` for the current design. Stunt code: `apps/stunt/`. Kids 5-9, gameplay text >= 40 px.
Testing: only what you change: `npx tsc --noEmit` + `npm test -- apps/stunt`. No e2e. A few screenshots only when you
change visuals (own `npx vite --port <yours>`, Edge via playwright `channel: 'msedge'`; drive with
`window.__stuntPanes[i].action('up'|'down'|'confirm'|'back'|'topFace')`; wait until `pane.mode === 'aim'` and
`!pane.demo` before driving). Budget is tight: work directly, no sub-agents, no long screenshot loops. If the landing
table changes, run `npm run stunt:table` and commit the JSON. One commit on your branch.

## T1: equation bar after a miss, and in full replays
- After a failed run, as soon as the player changes the answer (+1/-1 or operator), the red X over the answer in the
  bottom equation bar goes away (the box shows the new answer in its normal aiming state).
- During Run all and Replay (several panels in one run): when the car passes each panel's gate, that panel's values
  move down into the equation bar as its result (the same shake + fly + pass feedback as a single run), panel after
  panel, and the bar then shows the next panel's equation as the run goes on (the 1/3 swap rule still applies).
- Files: `hud/AnswerHud.ts`, `play/Pane.ts` (refreshAnswer / stepRun result hooks only), `config.ts`, tests.

## T2: Freestyle solver steps wait for a button press
- The place-value reveal (`hud/ColumnCalc.ts`, `logic/columns.ts`) becomes step-by-step. Each step waits for
  confirm (A / Space / Enter) or a tap, with a small "press A"/badge hint. Order:
  1. the borrow, if the ones need one (tens digit reduced, 10 added to the ones);
  2. the ones place: add/subtract and write the ones result (carry digit shown if it makes 10 or more);
  3. the carry into the tens, if needed;
  4. the tens place and its result;
  5. a final carry into the hundreds, if needed (e.g. 60 + 40 = 100);
  6. the full result stays on screen for one more press, then the card closes.
  Back/menu still skip the whole reveal. 2P: each pane's reveal listens only to its own device.
- Files: `hud/ColumnCalc.ts`, `logic/columns.ts` (+ tests for the step list per case), `play/Pane.ts` (input routing
  while the reveal is open only), `config.ts`.

## T3: Independent problems: a start-number gate
- On independent tracks (a panel with `entryFrom`), add a smaller second gate at the start of the problem (after the
  entry ramp, before the trick/math part), with the starting number in its bar like the other gates, so it's clear
  where the equation starts. The car passes through it (an open gate at the start height, no answer to set; never a
  crash). The old entry-gate value of that panel isn't shown as the problem's start any more (it was the previous
  result).
- The aim framing: the pane's left edge lines up with this start gate (the camera starts the view there).
- Files: `logic/geometry.ts` (gate position data), `art/panel/walls.ts` / `panelView.ts` / `plate.ts`,
  `logic/camera.ts` (frameAim left edge), `config.ts`, tests.

## T4: Freestyle generation must be truly varied
- Seen in play (max 100, subtraction only): "100-67=33, 33-32=1, 4-3=1, 5-4=1, 5-1=4" and (independent)
  "17-12=5, 10-2=8, 5-4=1, 5-3=2, 7-4=3". Causes found: independent starts are capped within
  `STUNT_GEN.entryRampMaxUnits` (5) of the previous result; continuous subtraction-only drains to small numbers;
  operand choice may favour small values.
- Fix for Freestyle: independent starts drawn uniformly over the whole range (no 5-unit cap in Freestyle; keep it for
  the classic levels); operands uniform over what's valid; continuous single-operation tracks spread the movement over
  the 5 panels (pick each step so the remaining panels stay feasible and values use the range, not draining early).
  Small-change rule still applies.
- Tests: distribution checks over many seeds for max 20/50/100 x add/sub/both x independent on/off (e.g. mean start
  and operand well spread, a share of values in the top half of the range).
- Files: `logic/generator.ts`, `config.ts` (STUNT_GEN), tests. Geometry isn't touched (Freestyle skips the width fit).

## T5: "Super Silly Strong" replay
- New button on the end-of-track (finish) card: "Super Silly Strong" (controller button + badge like the others).
  It reruns the finished track with the solved answers at extra-high speed (launch/kicker/cannon speeds scaled up
  a lot), letting the physics do what it does: paths are thrown off.
- The car never smashes in this mode: on a hit it bounces, and once it has finished bouncing it either lands on the
  track and keeps driving, or (if it fell off / got stuck) resets onto the track at the last good spot and runs again,
  until it finally makes it through every gate, or the player presses a button (back / B) to stop the run. No stars,
  no rewards, a fun "SUPER SILLY!" banner allowed (it's a mode banner, not a word popup on hits).
- Pass/fail logic is untouched for normal play; this is a separate live physics mode (it can step the existing
  simulator live with a speed scale and bounce/reset rules, or a small dedicated integrator). Deterministic enough to
  test: a pure test that with the solved answers a run eventually reaches the end within a time limit, and that the
  car is never in a "broken" state.
- Files: `play/Pane.ts` (finish card button + the silly run), new `play/silly.ts` (+ pure logic in `logic/silly.ts`
  with tests), `logic/run.ts` only if a hook is needed, `config.ts` (STUNT_SILLY).

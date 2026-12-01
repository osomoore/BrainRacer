# Stunt Racer round 5 (2026-12-01): job specs

Integration branch `feature/stunt-r5` (off `dev` 1216d06). Each job: its own worktree/branch off it. Read CLAUDE.md.
Stunt code: `apps/stunt/`. Pass/fail stays decided by pure logic. Kids 5-9, text >= 40 px for gameplay info.
Testing: only what you change: `npx tsc --noEmit` + `npm test -- apps/stunt`. No e2e. A few screenshots only when
you change visuals (your own `npx vite --port <yours>`, Edge via playwright `channel: 'msedge'`; drive the game with
`window.__stuntPanes[i].action('up'|'down'|'confirm'|'topFace'|...)` ~6 s after load). Do only what your section says.
Budget is tight: work directly, no sub-sub-agents, no long screenshot loops. One commit on your branch.

## A1: look and result feedback
- The car is drawn in front of the operation arrows (today the arrow covers the car). The arrows stay in front of
  everything else on the course (ground, water, features, fx).
- The arrow's sign and value ("+ 11") use the same size and font as the start/end values in the gate bars.
- GO, Run all and the +1/-1 (and operator) buttons go back to their low positions; they may be drawn on top of the
  bottom equation bar (they no longer need to stay above it). The camera band reserved for the bar stays.
- When an answer is tested (pass or fail): the on-course values (start value in the entry bar, the arrow's operation,
  the end value in the exit bar) shake, then copies move, in the same size and font, from where they are down to
  their places in the bottom equation (and the equation shows them there). Then the wrong value is crossed out with
  an X that does NOT fully hide it (thick, semi-transparent or offset strokes, the digits stay readable): the sum or
  difference normally; the operand on Advanced (operand asks); the operator on operator asks. A pass marks nothing.
- The changed (unknown) value box in the equation: its border must always contrast strongly with its fill (today it
  can be navy/black with a black border). Check every state (aiming, pass, fail) and every level.
- Files: `hud/AnswerHud.ts`, `art/panel/panelView.ts`, `art/panel/arrow.ts`, `art/panel/plate.ts`, `art/car/*`
  (depth only), `play/Pane.ts` (result hooks only), `config.ts` (STUNT_HUD / STUNT_ART), tests.

## A2: track generation: fewer small changes; Independent problems
- At most ONE panel per track has a height change of 1 or 2 (|result - start| <= 2); every other panel's change is
  bigger. Keep the level ranges and feasibility; test over many seeds per level.
- New option `generateTrack(seed, level, { tricks?, independent?: boolean })`. `independent: true` = "Independent
  problems": each panel's start value is chosen freely (not the previous panel's result), so a track can be all
  additions or all subtractions. The track gets a short ramp up or down between the previous panel's landing (after
  the shared gate chasm) and the new panel's start height, on the new panel's entry flat, before its trick. Default
  `false` = today's "Continuous problems". Saved tracks/replays keep working (the flag is stored in the saved track:
  extend `lastTrack` with `independent?: boolean`).
- Geometry: the entry ramp is part of the panel (`segments` gets an 'entry' ramp piece), walls never move for live
  ramps, landing/fit tests cover independent tracks too. Re-run `npm run stunt:table` and commit the JSON if the
  landing table changes.
- Files: `logic/generator.ts`, `logic/geometry.ts`, `logic/styles.ts` (ramp shape only if needed), `core/types.ts`
  (Track/Panel fields), `logic/save.ts` (lastTrack field only), `logic/landingTable.json`, tests.

## A3: play flow and Settings
- Track start: after loading, the first panel runs once by itself to its crash ending (no answer set), so the problem
  is shown clearly; then aiming starts as usual (no star penalty for this demo run).
- Run all and replay playback: the follow camera keeps the car further left so more of the track ahead is visible.
- Bug: in Advanced (live ramps), props/feature objects that should move with the adjusted terrain stay at their old
  heights when the answer changes. Rebuild/move them with the new geometry.
- New "Settings" button on the hub (pad/keys reachable like the other hub items, badge as R5 did), opening a Settings
  panel (Back closes it). Saved per player profile in the stunt save (`StuntPlayerSave.settings`, with defaults and a
  save-version bump that keeps old saves):
  - "Independent problems" checkbox (off = Continuous problems). Pass it to `generateTrack(..., { independent })`
    (A2 adds the option; until then pass it through harmlessly).
  - "Show calculation" checkbox, default ON (used by Freestyle, phase B).
  - Freestyle block (labelled as only affecting Freestyle): range slider in steps of 10 from 10 to 100 (default 20),
    and a switch: Addition / Subtraction / Both (default Addition). Stored now; the Freestyle mode comes in phase B.
  All controls work with touch, pad and keyboard; text >= 40 px.
- Files: `play/Pane.ts` (hub, settings, track start, feature rebuild), new `play/SettingsView.ts`, `logic/save.ts`
  (settings), `logic/camera.ts` (playback lead), `config.ts`, tests.

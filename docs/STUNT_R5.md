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

# Phase B: Freestyle

## B1: Freestyle mode (values up to 100, 1 height unit per number)
- New track type "Freestyle" on the hub (next to the three levels; sub-label from the settings, e.g. "Up to 40, +").
  It reads the player's settings (A3: `save.settings.freestyleMax` 10..100 in 10s, `freestyleOps` add/sub/both,
  `independent`). Every value (start, operand, result) stays within 0/1..max; the max sum/operand is 100.
  Ask: the result (like Mid). The small-change rule, no-repeat tricks and Independent problems all apply.
- Heights are 1 unit per number, so tracks can be up to ~100 units tall. Make everything work at that size:
  - Generation/geometry: big climbs use the cannon (re-tune it so it can fire any climb up to 100 units with a real
    arc and a tangent landing), big drops use the gap jump; the landing table covers the new deltas (regenerate
    `logic/landingTable.json` with `npm run stunt:table`; keep it reasonably small, e.g. key large deltas by bucket,
    and keep generation fast: report median/worst).
  - Art: gate bars/walls, height lines and any per-panel canvases must not exceed GPU texture limits (tile or
    repeat instead of one tall canvas: max ~2048 px per texture on the TV box); memory stays low (Debug readout).
  - Camera: zoom out moderately (not to a tiny view), and pan a lot: aiming shows the start, the climb/drop and the
    target opening (pan between them if they don't fit); the follow camera keeps up with big cannon arcs. Keep the
    bottom equation band clear.
- Files: `config.ts` (level spec, cannon/camera keys), `core/types.ts` (LevelId 'freestyle', settings use),
  `logic/generator.ts`, `logic/geometry.ts`, `logic/styles.ts`, `logic/camera.ts`, `logic/landingTable.json`,
  `art/panel/walls.ts`, `art/panel/lines.ts`, `art/panel/*` as needed for tall panels, `play/Pane.ts` (hub button +
  passing settings to generation only), tests.

## B2: place-value calculation reveal (Freestyle, "Show calculation" on)
- After each try on a Freestyle panel (pass or miss), when `save.settings.showCalc` is on: the first value and the
  second value move to the centre of the pane and line up in columns (tens over tens, ones over ones, the operator
  to the left, a line under them), like written column addition/subtraction. Then the ones column resolves
  (with a visible carry "1" moved over the tens on addition, or a borrow: tens digit reduced by one and "10" added to
  the ones on subtraction), then the tens column resolves, revealing the correct answer under the line.
- The answer in the bottom equation is NOT changed by the reveal. After a miss the player must enter the revealed
  correct answer themselves (normal retry). After a pass, play continues after the reveal.
- Large numbers (up to 100, three digits for 100): handle hundreds the same way if needed. Text >= 40 px, kid-friendly,
  bright, about 3-5 s total, skippable with confirm/tap.
- Phase B1 adds LevelId 'freestyle' in parallel: detect Freestyle with `(track.level as string) === 'freestyle'` until
  it merges. Pure column logic (digits, carries, borrows per step) in a Phaser-free module with Vitest tests.
- Files: new `hud/ColumnCalc.ts` (view) + `logic/columns.ts` (pure, tests), `play/Pane.ts` (result hook only),
  `config.ts` (STUNT_HUD.calc keys).

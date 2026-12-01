# Stunt Racer round 7 (2026-12-01): job specs

Integration branch `feature/stunt-r7` (off `dev` 95a19df). Each job: its own worktree/branch off it. Read CLAUDE.md
and `docs/STUNT_R6.md`. Stunt code: `apps/stunt/`. Kids 5-9, gameplay text >= 40 px.
Testing: only what you change: `npx tsc --noEmit` + `npm test -- apps/stunt` (U1 also runs the full `npm test`
because it touches shared input). No e2e. A few screenshots only for visual changes (own `npx vite --port <yours>`,
Edge via playwright `channel: 'msedge'`; drive with `window.__stuntPanes[i].action(...)`; wait for
`pane.mode === 'aim' && !pane.demo`). Budget is tight: work directly, no sub-agents. If the landing table changes,
run `npm run stunt:table` and commit the JSON. One commit on your branch.

## U1: Super Silly Strong fixes + X button
- After a Super Silly Strong run (finished or stopped), show the normal end-of-track card again (Replay All / Next
  track / Tracks / Super Silly Strong), not the separate Again/Tracks card.
- The car is not blocked by the undrawn high parts of the gate pillars: walls only collide where they are drawn; if the
  car flies over the drawn top of a pillar it sails over it.
- Speed 2.0x (was 2.4x). Cannons only mildly overshoot: cannon launches use 1.2x, not the full silly scale.
- Loop entry: in silly mode a car with a little air going into a loop must still be caught into the loop (bigger
  entry tolerance in silly mode only); it should never skip the loop.
- At the end, the car drives off the end of the final screen (camera stops following), then the end card.
- Controller X opens Super Silly Strong on the end card: add a new DeviceAction for the pad's X button (left face,
  e.g. `'leftFace'`, gamepad button 2) in `shared/input/deviceInput.ts` with a keyboard key per layout (e.g. layout 1
  `Digit2`, layout 2 `Digit9`; check they're free), add its badge in `apps/stunt/hud/badges.ts`, and use it for Super
  Silly Strong instead of `right`. Other apps (Workshop, World) use the shared input: make sure their switches still
  compile and ignore the new action (full `npm run typecheck` + `npm test`).
- Files: `play/Pane.ts` (end card + silly run only), `play/silly.ts`, `logic/silly.ts`, `logic/run.ts` (silly-only
  options), `config.ts` (STUNT_SILLY), `hud/badges.ts`, `shared/input/deviceInput.ts` (+ its test), tests.

## U2: Freestyle reveal: each column as its own little problem, bit by bit
- Example 85 - 13: first the ones column: copies of its digits move off to the side and form "5 - 3", shown bit by
  bit (5 blinks in, then "-", then 3, then "= 2"); then the result digit 2 moves back into its place under the line
  in the main problem. Next press: the tens column the same way: "8 - 1" ... "= 7", the 7 moves back into place.
- Borrows and carries are worked into the sub-problems: e.g. 52 - 17: the borrow step first (5 crossed to 4, a 1 joins
  the 2), then the ones sub-problem is "12 - 7 = 5"; the tens sub-problem is "4 - 1 = 3". Addition: 27 + 15: ones
  "7 + 5 = 12": the 2 goes under the line, the carried 1 moves above the tens; tens "2 + 1 + 1 = 4".
- A tens result of 0 (e.g. 44 - 41: "4 - 4 = 0") is shown, then the 0 fades out (no leading zero in the answer).
- Each sub-problem animates on its own; a press advances to the next step (borrow / ones / carry / tens / final
  carry). When everything is done, a final "OK" press (button with the device badge) closes the card.
- Pure step list stays in `logic/columns.ts` (extend `revealBeats` with the sub-problem tokens per beat + tests for
  85-13, 52-17, 27+15, 44-41, 60+40, 100-1).
- Files: `hud/ColumnCalc.ts`, `logic/columns.ts` (+ tests), `config.ts` (STUNT_HUD.calc).

## U3: Independent problems: retry start + cannon for big resets
- When a panel is played again (GO after a crash, Run all / Replay starting at a panel, the demo) on an independent
  panel, the car starts at the new start-number gate (after the entry ramp), not before the ramp, so it doesn't
  re-drive the elevation change between the previous result and the new start.
- The entry ramp between the previous landing and the new start: for big rises use a cannon (like the math cannon,
  normal speed) instead of a long climb; small rises/drops keep the short ramp; big drops may use a drop. Keep the
  start gate after it. Keep the split-pane fit, landing tests and generation speed (report median/worst).
- Files: `logic/geometry.ts` (entry piece), `logic/styles.ts` (reuse the cannon shape), `logic/generator.ts` (only if
  the fit needs it), `play/Pane.ts` (`startOf` / `restState` only), `art/panel/transition.ts` (draw the entry cannon),
  `config.ts`, `logic/landingTable.json`, tests.

## U4: back from the track menu to the player selection
- The track menu (hub, `Pane.openPick`) gets a "Players" button (with badge; reachable in the hub grid) that goes back
  to the 1/2-player join screen (`TitleScene`). With two players, either player's press goes back for both.
  Back (B) on the hub with no track running keeps working as it does now.
- Files: `play/Pane.ts` (hub only), `shell/StuntScene.ts` (if needed to leave), tests if there's logic.

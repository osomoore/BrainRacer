# Number Ranch handoff

Read [the game design](NUMBER_RANCH.md), [the three.js migration decisions](NUMBER_RANCH_3D.md), and [the active implementation plan](NUMBER_RANCH_JOBS.md#active-implementation-plan).

Number Ranch is a Western math game for kids 5–9. Ride horses, lasso numbered wild horses, assemble arithmetic equations, and take a full corral to town to bank points.

## Baseline on dev

Commit `7a465742` includes riding, split-screen cameras, circle and segment collisions, the arithmetic loop, the town depot, the art pipeline, the horse rendering lab, the three.js pasture, fullscreen, and the launcher tile. Continue on `feature/number-ranch-world` from that baseline.

The title, player setup, and grown-up settings use Phaser. Phaser is destroyed when the pasture starts. three.js draws the world, and the in-play HUD and Graphics dialog use the DOM. Keep gameplay rules in `apps/numberranch/logic/` without Phaser or three.js dependencies. `shared/horse-renderer/` serves both the pasture and `/horse-sandbox.html`.

During play, F9 and controller Start open Graphics. The controller directions navigate and adjust settings, and B closes the dialog. The riding scene disables keyboard input on its shared device listener and handles F9 itself. This wiring was checked in code. A physical controller and the ONN box still need a playtest.

The 24 corral portraits are provisional art-picker candidates selected by number. See [the portrait notes](../apps/numberranch/art/profiles/README.md). The pasture draws its horses with 3D models.

## Work ahead

The December 20 priority is horse variety and a richer world. Start with number-based appearance, terrain biomes, and rideable canyons. Follow with rivers and fords, oases, day/night lighting, bison, and stagecoaches.

The town shop, equipment upgrades, audio, and touch riding controls are separate follow-ups. NR-C is superseded while the Phaser menus stay. The horse lab's desktop numbers came from an RTX 3060. Measure the 3D game in solo and split-screen on the ONN before picking device defaults.

## Verification

- Open `/numberranch.html` for normal setup. In a dev build, `?play=1` and `?play=2` quick-start a ride, and `?dev=RideCollision` opens a fixed-seed split-screen.
- The baseline passed `npm run typecheck` and all 108 tests from `npm test -- apps/numberranch shared/horse-renderer`.
- Use `npm test` to run Vitest through the repository wrapper. Before committing, run `npm run typecheck` and `npm test`. Before calling the stage complete, run `npm run e2e` and browser checks.
- Pushing `dev` deploys the site. Merge and push each require authorization.

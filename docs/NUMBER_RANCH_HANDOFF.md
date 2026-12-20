# Number Ranch handoff

Read [the game design](NUMBER_RANCH.md), [the three.js migration decisions](NUMBER_RANCH_3D.md), and [the active implementation plan](NUMBER_RANCH_JOBS.md#active-implementation-plan).

Number Ranch is a Western math game for kids 5–9. Ride horses, lasso numbered wild horses, assemble arithmetic equations, and take a full corral to town to bank points.

## Baseline on dev

Commit `7a465742` includes riding, split-screen cameras, circle and segment collisions, the arithmetic loop, the town depot, the art pipeline, the horse rendering lab, the three.js pasture, fullscreen, and the launcher tile. Continue on `feature/number-ranch-world` from that baseline.

The title, player setup, and grown-up settings use Phaser. Phaser is destroyed when the pasture starts. three.js draws the world, and the in-play HUD and Graphics dialog use the DOM. Keep gameplay rules in `apps/numberranch/logic/` without Phaser or three.js dependencies. `shared/horse-renderer/` serves both the pasture and `/horse-sandbox.html`.

During play, F9 and controller Start open Graphics. The controller directions navigate and adjust settings, and B closes the dialog. The riding scene disables keyboard input on its shared device listener and handles F9 itself. This wiring was checked in code. A physical controller and the ONN box still need a playtest.

The 24 corral portraits are provisional art-picker candidates selected by number. See [the portrait notes](../apps/numberranch/art/profiles/README.md). The pasture draws its horses with 3D models.

## First world slice on the task branch

Wild horse appearance uses the displayed number and horse ID. The herd has six bands of increasing height and mane and tail length, with four coat choices per band. The renderer retains one instanced horse batch and keeps number badges above the new silhouettes.

The seeded map has central grassland around town and a dry outer biome. The east canyon has two open ends and continuous segment walls. The layered sandstone meshes share the existing cliff batch. An Edge split-screen check entered by the north opening, reached the passage, and stopped at the east wall. Graphics showed 26?29 draw calls at the two measured views, compared with 30 at the original split-screen spawn.

## Work ahead

The next world slice is rivers and fords, then oasis landmarks, day/night lighting, bison, and stagecoaches. Matching the provisional portraits to the 3D herd is a separate art review.

The town shop, equipment upgrades, audio, and touch riding controls are separate follow-ups. NR-C is superseded while the Phaser menus stay. The horse lab's desktop numbers came from an RTX 3060. Measure the 3D game in solo and split-screen on the ONN before picking device defaults.

## Verification

- Open `/numberranch.html` for normal setup. In a dev build, `?play=1` and `?play=2` quick-start a ride, and `?dev=RideCollision` opens a fixed-seed split-screen.
- The task branch passed `npm run typecheck`, all 2,650 unit tests, and the 112 focused Ranch and horse renderer tests. A browser fixture kept horses within tug range while keyboard play caught 2, 3, and the spawned 5, then banked the point at town.
- Use `npm test` to run Vitest through the repository wrapper. Before committing, run `npm run typecheck` and `npm test`. Before calling the stage complete, run `npm run e2e` and browser checks.
- Pushing `dev` deploys the site. Merge and push each require authorization.

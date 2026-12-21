# Number Ranch handoff

Read [the game design](NUMBER_RANCH.md), [the three.js migration decisions](NUMBER_RANCH_3D.md), and [the active implementation plan](NUMBER_RANCH_JOBS.md#active-implementation-plan).

Number Ranch is a Western math game for kids 5–9. Ride horses, lasso numbered wild horses, assemble arithmetic equations, and take a full corral to town to bank points.

## Current implementation

The live world baseline at `9c396756` includes the three.js pasture, full arithmetic loop, six horse appearance bands, grassland, dry terrain, and the sandstone canyon. The play-controls branch adds the phone and shared-camera changes below.

The title, player setup, and grown-up settings use Phaser. Phaser is destroyed when the pasture starts. three.js draws the world, and the in-play HUD and Graphics dialog use the DOM. Keep gameplay rules in `apps/numberranch/logic/` without Phaser or three.js dependencies. `shared/horse-renderer/` serves both the pasture and `/horse-sandbox.html`.

On a phone, tap twice from the title. Tap a numbered horse to chase, tap **Lasso** in range, and repeatedly tap **Pull** to tame it while the rider follows. The sidebar shows the selected horse and number, equation, corral, and score. Tap clear ground to move there, including the approach to town when the corral fills.

On PC, the left stick moves in the direction it points on screen. The right stick selects targets. Press A to lasso and X to release the last catch. Both riders share one north-up view. The camera eases out with riding speed and comes closer as riders slow. At the edge of the shared camera range, **Ride closer together** cues them to regroup and outward movement eases to a stop.

Open **Graphics** by tapping the button, pressing controller Start, or pressing F9. Camera angle, zoom distance, and horse model apply during play. **Wild horses** and **World seed** apply on **Restart ride** or the next ride. The same seed, herd size, and rider setups reproduce the starting pasture. The performance readout and the original graphics controls remain available.

### Horse catalog

Numbers 1?100 identify fixed horse types. The pasture, riding, capture preview, and Town use the same look for each number. In Town, open **Collection Book** to see your owned types. An unowned horse shows its name and a black outline. A horse counts toward the book when you keep it in the Stable.

Keep one horse from the trip as usual. A correct addition answer above 100 leaves the two catalog operands eligible as separate picks. The current addition range tops out at 100, so the overflow rule is covered by a test fixture. Zero and above-100 answer horses keep their exact numbers and award the usual points. They use catalog visuals and stay out of new trip picks. In-range operands stay eligible for subtraction and multiplication, too. Existing out-of-range stable horses and pending picks remain in the save.

Each stat starts at its natural catalog value. Each training credit adds +1 in the chosen stat, up to `floor(horse number / 10) + 1` per stat. For example, #21 can gain up to +3 in each stat. Older saved mounts carry forward the increases they earned from their original starting stats. Increases above the new cap become available training credits.

Open **Horse Catalog** on the title screen, or go directly to `/numberranch.html?mode=catalog`. Choose a rider to browse their stable. Use **Profile still** to view and download a side-profile PNG for a horse they own.

On a local dev server, open `/numberranch.html?dev=HorseCatalog` to see all 100 side profiles on one page. Select a card for its animated preview, or add `&horse=59` to jump to an entry. The dev gallery images stay out of the online build. The transparent 768 ? 576 stills use the Quaternius mesh at a fixed side angle and common scale. With Vite running, regenerate them with `node scripts/art/render_number_ranch_profiles.mjs http://127.0.0.1:5196/` using your server?s port.

Edit the [catalog CSV](../apps/numberranch/catalog/horse_catalog.csv) to tune colors, size, patterns, and markings. Vite reloads the animated preview after source edits. Regenerate the dev profile stills when changing the catalog art. The original text recipe stays alongside its structured appearance fields.

## Town, stable, and outfitting

Ride into the depot circle with a full corral to bank the trip. **Trip picks** shows the horses from the completed equations, including answers, in catch order. Keep one horse or skip that trip. Both choices preserve the full points deposit. The rest return to the pasture. Each rider sees only their own trips and owns their own stable, gear, and wallet.

At the depot, open **Town** by tapping or clicking its button or pressing Start on your controller. Keyboard players can use E or the layout's menu key in range. Riders park while their own panel is open, so a partner can keep riding in the shared scene.

In **Stable**, compare Speed, Acceleration, Turning, and Stamina as current value / training maximum. Choose a mount with **Ride this horse**. Riding an owned mount earns training credits. Return to town and spend one credit to raise a stat that is below its individual maximum.

**Outfitters** sells saddles, ropes, saddle blankets, and hats. Buying equips the item. Gear can be swapped after purchase, and functional gear can be upgraded. Shop points are separate from the lifetime Score on the riding HUD. Existing earned points carry into the wallet on first load.

## World and herd

The catalog adds one small material texture to the instanced herd batch and shares the existing pose atlas with the capture preview and Town portraits. At 120 wild horses and two riders, desktop Edge at 1280 ? 720 reported 19 draw calls and 16.7 ms per frame with either the old or new herd shader. Both reported 6.2 MB of estimated asset memory at the meter's display precision. The catalog texture adds 15,008 bytes to that herd batch. The comparison kept the rest of the game the same. ONN measurements are still pending. The models still share their meshes and gaits. Body shapes, hair volume, and feathering use deformation of the existing meshes, with procedural coat and marking layers. The degree of detail varies with the selected model. The catalog adds no third-party assets.

The seeded map has central grassland around town and a dry outer biome. The east canyon has two open ends and continuous segment walls. The layered sandstone meshes share the existing cliff batch. An Edge split-screen check entered by the north opening, reached the passage, and stopped at the east wall. Graphics showed 26 to 29 draw calls at the two measured views, compared with 30 at the original split-screen spawn.

## Work ahead

The next world slice is rivers and fords, then oasis landmarks, day/night lighting, bison, and stagecoaches.
Audio is a separate follow-up. NR-C is superseded while the Phaser menus stay. The horse lab's desktop numbers came from an RTX 3060. Measure the 3D game with one and two riders on the ONN before picking device defaults.

## Verification

- Open `/numberranch.html` for normal setup. In a dev build, `?play=1` and `?play=2` quick-start a ride, and `?dev=RideCollision` opens a fixed-seed two-rider session.
- The task branch passed `npm run typecheck`, all 2,650 unit tests, and the 112 focused Ranch and horse renderer tests. A browser fixture kept horses within tug range while keyboard play caught 2, 3, and the spawned 5, then banked the point at town.
- Use `npm test` to run Vitest through the repository wrapper. Before committing, run `npm run typecheck` and `npm test`. Before calling the stage complete, run `npm run e2e` and browser checks.
- Pushing `dev` deploys the site. Merge and push each require authorization.

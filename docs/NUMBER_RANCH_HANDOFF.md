# Number Ranch handoff

Read [the game design](NUMBER_RANCH.md), [the three.js migration decisions](NUMBER_RANCH_3D.md), and [the active implementation plan](NUMBER_RANCH_JOBS.md#active-implementation-plan).

Number Ranch is a Western math game for kids 5–9. Ride horses, lasso numbered wild horses, assemble arithmetic equations, and take a full corral to town to bank points.

## Current implementation

The live world baseline at `9c396756` includes the three.js pasture, full arithmetic loop, six horse appearance bands, grassland, dry terrain, and the sandstone canyon. The play-controls branch adds the phone and shared-camera changes below.

The title, player setup, and grown-up settings use Phaser. Phaser is destroyed when the pasture starts. three.js draws the world, and the in-play HUD and Graphics dialog use the DOM. Keep gameplay rules in `apps/numberranch/logic/` without Phaser or three.js dependencies. `shared/horse-renderer/` serves both the pasture and `/horse-sandbox.html`.

On a phone, tap twice from the title. Tap a numbered horse to chase, tap **Lasso** in range, and repeatedly tap **Pull** to tame it while the rider follows. The sidebar shows the selected horse and number, equation, corral, and score. Tap clear ground to move there, including the approach to town when the corral fills.

On a controller, move with the left stick and press A to throw ahead. Tap B to retract or release the lasso. Hold B until its ring fills to drop the last operand. Both riders share one north-up view. The camera eases out as they speed up and comes closer as they slow. At the shared camera limit, **Ride closer together** cues them to regroup.

Open **Graphics** by tapping the button, pressing controller Start, or pressing F9. Camera angle, zoom distance, and horse model apply during play. **Wild horses** and **World seed** apply on **Restart ride** or the next ride. The same seed, herd size, and rider setups reproduce the starting pasture. The performance readout and the original graphics controls remain available.

### Horse catalog

Numbers 1?100 identify fixed horse types. The pasture, riding, capture preview, and Town use the same look for each number. In Town, open **Collection Book** to see your owned types. An unowned horse shows its name and a black outline. A horse counts toward the book when you keep it in the Stable.

When a trip banks, each first catalog capture enters the Stable. Duplicates pay coins. Zero and above-100 answer horses retain their exact numbers for arithmetic. They stay out of new catalog ownership and duplicate payouts. Existing out-of-range stable and pending records remain in the save.

Each stat starts at its natural catalog value. Training adds one point to the chosen stat, up to `floor(horse number / 10) + 1` bonus points per stat. Older mounts carry forward trained increases. Earned legacy credits are used before coins.

Open **Horse Catalog** on the title screen, or go directly to `/numberranch.html?mode=catalog`. Choose a rider to browse their stable. Use **Profile still** to view and download a side-profile PNG for a horse they own.

On a local dev server, open `/numberranch.html?dev=HorseCatalog` to see all 100 side profiles on one page. Select a card for its animated preview, or add `&horse=59` to jump to an entry. The dev gallery images stay out of the online build. The transparent 768 ? 576 stills use the Quaternius mesh at a fixed side angle and common scale. With Vite running, regenerate them with `node scripts/art/render_number_ranch_profiles.mjs http://127.0.0.1:5196/` using your server?s port.

Edit the [catalog CSV](../apps/numberranch/catalog/horse_catalog.csv) to tune colors, size, patterns, and markings. Vite reloads the animated preview after source edits. Regenerate the dev profile stills when changing the catalog art. The original text recipe stays alongside its structured appearance fields.

## Town, stable, and outfitting

Ride into the depot circle with a full trip to bank the equations. Equation points increase **Score**. A duplicate catalog catch pays `ceil(number / 10)` coins into the **Wallet**. Each rider has their own stable, gear, and wallet.

Open **Town** from anywhere with Y, 1 or 0, or the HUD button. The panel opens on Corral and banks completed equations without moving the rider. Ride into the fenced **Corral** or onto the street in front of the **Outfitter** and use the lasso action to open that section. Switch sections using the panel header. Unfinished equations stay with the rider. Each rider parks while their own menu is open, and the other rider can continue playing.

In the **Corral**, scroll through owned horses to see their side portraits, attributes, and breed notes, then choose a horse to ride or train. The **Collection Book** shows progress across all 100 horses. Training costs rise independently for each stat. For #21, the first three tiers cost 6, 12, and 18 coins.

The **Outfitter** sells lassos, saddles, blankets, and hats. Functional gear can be upgraded. Lasso variants improve loop width, throw speed, reach, or tugging. The Trail saddle improves turning. Blankets and hats change appearance only. Previously saved wallet balances and gear carry forward.

See the [town plan](NUMBER_RANCH_TOWN_PLAN.md) for the layout and economy decisions.

## World and herd

The catalog adds one small material texture to the instanced herd batch and shares the existing pose atlas with the capture preview and Town portraits. At 120 wild horses and two riders, desktop Edge at 1280 ? 720 reported 19 draw calls and 16.7 ms per frame with either the old or new herd shader. Both reported 6.2 MB of estimated asset memory at the meter's display precision. The catalog texture adds 15,008 bytes to that herd batch. The comparison kept the rest of the game the same. ONN measurements are still pending. The models still share their meshes and gaits. Body shapes, hair volume, and feathering use deformation of the existing meshes, with procedural coat and marking layers. The degree of detail varies with the selected model. The catalog adds no third-party assets.

Scrubland and Canyonlands repeat across a seeded, streamed world. At the default setting, a typical region spans about 70,711 world pixels in each direction, doubling its previous area. Every region has a town with the Corral, Outfitter, and depot. Follow the roads between towns. Terrain and waterways shape routes across the open region boundaries.

Each road out of the starting ranch reaches a bridge within an early ride. Winding creeks run between the larger rivers and lakes, so straight rides encounter scenery changes within a minute at the starter horse?s normal pace. The HUD shows the current biome, and the biome changes across north, south, east, and west region boundaries. Ride through shallow streams at any pace. Swimming in a medium river slows the mount and spends stamina. Cross deep rivers, large lakes, and inland seas via bridges, or follow the shoreline. Some basins enclose islands. In Canyonlands, side routes branch off the main canyon and ramps lead up to elevated passes. The camera rises as you enter Canyonlands, and horses behind the rim appear as silhouettes.

Player 1 sets the restart town by entering a region. Both riders start at that town on their next ride. The world save stores the seed, checkpoint, and a bounded list of recent herd vacancies. Stable, wallet, and training data belong to each rider and travel between worlds.

Open **Tweaks** for terrain streaming radius, chunk builds per frame, wild horse streaming range, swimming speed and stamina, and the Canyonlands camera lift. The geography sliders change region area, river width, and lake and sea coverage after **Restart ride**. The same tab shows the current biome, terrain and collision chunks, queued builds, active horses, saved herd slots, and renderer metrics. In two-player rides, Separate screens gives each rider an independent view and can be changed live.

The 100 Quaternius side portraits share the game rig. The large side views use a dedicated texture for short coat fibers, long mane strands, and muzzle grain. Dapple and Appaloosa markings vary in size, placement, and edge softness. Standing profiles separate the legs for a readable silhouette. Riding uses the instanced pasture material. See [Smithsonian's Przewalski's horse photos](https://nationalzoo.si.edu/animals/przewalskis-horse), the [Clydesdale Horse Society gallery](https://clydesdalehorsesociety.com/chs-information/gallery), the [Norwegian Fjord breed standard](https://www.nfhr.com/catalog/breedstandard.pdf#page=3), the [Australian Appaloosa pattern guide](https://appaloosa.org.au/colours/), and [horse coat details photographed by Shelby Phillips](https://www.shelbyphillipsphotography.com/equineportraits/).

Wild habitat slots keep their horse numbers across reloads and replenish after active riding time. Riding settings still control the seed and herd budget. Any wild horse can fill an operand slot, regardless of difficulty. A full corral prevents starting another equation, but a rider can still catch an answer for their partner. Only completed equations deposit horses.

## Work ahead

Possible later additions include oasis landmarks, day and night lighting, bison, and stagecoaches.
Audio is a separate follow-up. NR-C is superseded while the Phaser menus stay. The horse lab's desktop numbers came from an RTX 3060. Measure the 3D game with one and two riders on the ONN before picking device defaults.

## Verification

- Open `/numberranch.html` for normal setup. In a dev build, `?play=1` and `?play=2` quick-start a ride, and `?dev=RideCollision` opens a fixed-seed two-rider session.
- The task branch passed `npm run typecheck`, all 2,650 unit tests, and the 112 focused Ranch and horse renderer tests. A browser fixture kept horses within tug range while keyboard play caught 2, 3, and the spawned 5, then banked the point at town.
- Use `npm test` to run Vitest through the repository wrapper. Before committing, run `npm run typecheck` and `npm test`. Before calling the stage complete, run `npm run e2e` and browser checks.
- Pushing `dev` deploys the site. Merge and push each require authorization.

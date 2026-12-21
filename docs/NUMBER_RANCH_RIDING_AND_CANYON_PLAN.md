# Number Ranch riding and Canyonlands handoff

Implementation has started with the shared-screen riding and horse progression slice. Baseline is `dev` at `91bc8fff`, which includes the two-region world and redesigned towns. This pass makes mount progression matter, expands the riding country, and makes route boundaries and horse eligibility clear.

## Riding and progression

- Both riders start on horse #1. Returning profiles keep their selected mounts, stable, training, and equipment.
- Click the movement stick (L3) to switch gallop on or off. Give keyboard and touch equivalent controls. At full input, gallop uses 100% of that mount's movement speed. Normal riding uses about 70%. Add a saved **Normal riding speed (%)** control to Ride Settings → Tweaks, with 70% as the default and gallop as the 100% reference.
- Drain stamina while the mount moves in gallop mode. Gallop toggles off at zero; a fresh press can use any stamina the horse has recovered.
- Mounted and wild horses share the catalog speed curve. Fleeing horses use 90% of their gallop speed by default. In Ride Settings, open Tweaks and set **Wild horse gallop speed (%)** from 50% through 150%. Horse number and the breed's own stats affect speed, acceleration, and stamina.
- Calibrate with timed chases. A #8 mount should lose ground against #30 on open ground even while galloping. Against #98 the difference should be greater. A rider should still be able to catch nearby steps on the progression ladder with good timing and positioning. Playtest the route from a starter through successive reachable upgrades and then to a required high answer. Keep stable ownership, training, equipment, and existing arithmetic ranges. Both towns and the main canyon trail must remain reachable on a starter.
- Wild horses should maintain their full rated escape speed while actively pursued and make a sudden, readable direction change around the edge of lasso range. Give each cut a cooldown so a horse doesn't jitter or turn every frame. Let capable wild horses jump the same class of small prop a capable mount can clear, after checking the approach and landing. A weak mount may have to go around. Fences and marked cliffs block both. Make the tug lose progress faster under sustained tension and break on excessive separation. Keep a way to recover with good positioning and a well-timed pull.

## Herd size, visibility, and shared answers

The **Horses at gallop zoom** tweak targets eight horses solo and twelve in co-op by default. A closer camera uses a proportionally smaller herd budget. Required answers count toward the budget. Keep visible horses and active chases in play while offscreen horses make room. Habitat slots retain their assigned numbers and cooldowns.

Both riders see and can lasso all horses in the shared view while choosing operands, regardless of mount level, difficulty, or which player caused the horse to spawn. Each rider keeps their configured operand range. Catching a horse outside that range adds it to the trip for the stable. During an answer hunt, a rider can lasso their required answer or help with a partner's required answer. Special spawn supply provides needed numbers, and ordinary wild horses provide the other visible choices.

Bias ordinary encounters toward each rider's current mount through ten numbers higher, with some lower and nearby higher horses. Give both riders chances at reachable upgrades when their mounts differ. Far-above-range horses should be rare and hard to catch, with habitat preferences still visible. Tune the mix in play. A habitat slot keeps its assigned number until the next generation, even if a rider changes mounts or leaves and returns. On older saves, the first encounter under the new rules assigns a number to a slot that has no saved number. Existing vacancy cooldowns are preserved.

Either rider can rope a required answer. The catch completes the requesting rider's equation and that rider keeps the existing banking and collection credit. A shared catch counts toward first-catch history for the catcher and the rider receiving it. The horse has one rope owner. When both riders need the same number, service the older request first and leave supply available for the other rider.

Show a star in the Lasso popup when the rider has yet to catch that number. The star stays available after a failed attempt. Remember successful catches per profile across rides, and use saved stable horses as evidence of catches from older saves.

## First implementation slice

Gallop is available on L3, the left or right Shift key for the corresponding keyboard layout, and the touch **Gallop** button. Both riders default to #1. The shared live herd is weighted toward each mount?s next ten numbers, and the Ride Settings herd-size field remains available for tuning. The catch rules and per-profile star history are wired into the shared ride.

Ridden and wild horses use the same acceleration, braking, steering, cornering and stamina calculations. Training and tack affect the ridden horse's stats. A winded wild horse falls back to its normal pace until it recovers enough stamina for another burst. In Ride Settings, Tweaks, adjust horse acceleration, braking, turning rate, speed through sharp turns, gallop time, recovery time, and how much stamina a wild horse waits for before galloping again. **Reset ride tweaks** restores the defaults.

A free horse flees one nearby threat at a time. A roped horse pulls away from the rope owner. A rider who approaches from the side or ahead gains a better throw through positioning.

A #1 mount gallops at about 345 units/s. It barely gains on a fleeing #8 at 340 and loses ground to a fleeing #11 at 356. Cut faster horses off, or have a second rider block the way ahead while the rope owner closes the gap. Pad and keyboard throws sweep forward along the original aim so a running horse can meet the loop in flight.

After a catch, the rider stops while the horse comes alongside. The result card identifies the horse, shows a new or repeat catch, and shows equation points when earned. Enter either corral to deliver all caught horses even during an unfinished equation. Completed equations still award points, and an incomplete equation clears without scoring.

The perimeter fence now follows the collision boundary along all four sides. The current terrain uses footprint-based footing checks so riders and horses can ride alongside steep ground or back away. Generated solid props leave horse-width gaps. Fleeing horses look ahead and commit briefly to an open lane around blockers. Timed chases, the enlarged Canyonlands, cliff markers, and the route from #1 to a required high answer still need a playtest.

## Larger world and readable terrain

- Expand each zone to roughly three times its current width and height. For the present east–west layout this means a world near **45,000 × 24,000 gameplay units**. Keep the scale of horses, town buildings, and local obstacles. Give Canyonlands a continuous winding floor between actual canyon walls, with broad chase areas, side canyons, and graded plateau access. Reserve the main trail and town approaches before placing props.
- Put a visible fence on the outer explorable edge. Derive the render and solid boundary from the same segments and keep the fence continuous across chunk seams.
- Derive cliff clearance and rocky edge markers from one traversability representation. Set the barrier back from the top rim and the steep toe by a rider-sized clearance. Sweep the rider's footprint and preserve motion parallel to a barrier or away from it. Place small rock outcrops along blocked faces. Break that marker line at verified ramps and keep the openings readable. Apply the same boundaries to wild horses, mounted jumps, and terrain-aware lasso checks. Test approaches from both directions and at different angles.
- Keep Player 1's world seed and shared restart town. Version the enlarged geography, map existing checkpoints by town ID, and scope the wild herd ledger to the generation version. Player-owned progression remains independent. Revisit a seed after restarting to confirm its new geography and encounters remain stable.

## Memory and performance

There is an allocation risk in the **current** renderer. It builds every terrain mesh at ride start, in roughly 1,250-unit chunks with samples about 44 units apart. Frustum culling limits draw work, but the geometry arrays remain in memory. At three times each dimension, the playable surface is nine times larger. At the same sampling density, eagerly building the enlarged map would put terrain geometry alone in the tens of megabytes, before GPU copies, props, or horse assets. This is an estimate from the current mesh layout. Hardware measurements are pending.

Stream terrain and instanced props around the one active shared viewport. Prefetch ahead of the rider and keep a small unload buffer behind. Bound GPU and CPU mesh caches and dispose of evicted geometry. Reuse low-poly meshes and small repeating textures. Generate chunk borders from shared world coordinates, and make terrain collision and touch raycasts agree at seams. Index habitat slots spatially and activate horses a little outside view. Keep live ropes, active chases, and required answers pinned as needed. Keep only lightweight deterministic slot and cooldown data after a horse unloads. Horse unloading helps simulation and draw cost. Terrain streaming addresses the larger map's memory and startup cost.

Profile baseline and expanded play in solo and mixed-difficulty co-op. Record startup time, frame time, resident chunks, active horses, draw calls, and memory while riding several chunks in each direction. Check for a memory plateau on repeat rides. Target sustained 30 fps on the ONN box with the intended quality settings. Report desktop and ONN results separately.

## Execution and review

| Package | Owner | Handoff gate |
| --- | --- | --- |
| Contracts and playable slice | Higher-capability design and architecture lead | Agree on mount curves, shared catch ownership, terrain clearance, and save versioning. Prove L3 and one ramp, cliff, and fence in a playable browser slice before assigning full implementation. |
| Controls and chase | Luna execution agents | Check the current gallop and chase slice. Give wild jump clearance and the timed #8, #30, and #98 fixtures bounded ownership. |
| World and streaming | Luna execution agents | Prove one terrain clearance contract for collision, lasso, and visible boundary geometry. Then build chunk residency against that contract in a separate checkout. Deliver a rideable canyon floor, a plateau route, and bounded memory while traversing the larger world. |
| Eligibility and QA | Luna execution agents | Verify the shared spawn and capture rules. Test solo and mixed-range co-op, shared answers, save/reload, and both sides of a cliff. |
| Art direction and integration | Design and architecture lead | Review each package, wire shared contracts, and own final tuning. Take matched browser renders of the canyon floor, ramp, rim, fence, and rock markers. Inspect them at riding height and while moving. Iterate on ground textures, cliff silhouettes, shadows, and signposting until the paths read clearly. |

Use a fresh feature branch from current `dev`, exclusive worktrees and distinct ports for parallel writers, and agreed file ownership. Give each execution agent a bounded package and acceptance checks. Use GPT-6 Luna by exact ID in a fresh child context when delegating from Sol. The lead owns shared contracts and final review.

**Test only Number Ranch in the task checkout.** Use `npm test -- apps/numberranch` and `npm run e2e -- numberRanch`, plus the required pre-commit typecheck. Limit visual and controller checks to Number Ranch. Run the normal production-build path through its Playwright filter. Cover full-to-empty stamina with L3, saved speed tweaks, progression and escape, jump clearance, boundary seams, both town approaches, mixed-range shared play, a partner lassoing a required answer, and repeat-traversal memory. Manually check touch, a real controller when available, and ONN performance. Keep branch integration and deployment behind explicit merge and push authorization.

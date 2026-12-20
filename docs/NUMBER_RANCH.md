# Number Ranch

A child-friendly Western math game. Players ride horses through an overhead world, lasso
numbered wild horses, and assemble arithmetic equations. Completed equations earn points
that later buy hats, lassos, saddles and faster mounts.

App #6 in the repo, alongside Brain Racer, Adventure Workshop, Adventure World, Stunt Racer
and JBQ Garden. Audience is kids 5-9, shown on monitors and projectors, so gameplay text
stays >= 40 px and high contrast.

## Core loop

Ride out -> target a wild horse -> throw the lasso -> **follow it close while a tug bar
fills** -> the tamed horse drops into your corral bar as a number -> the first two catches
become operands -> the game spawns the answer horse somewhere findable -> catch it to
complete the equation and bank points -> corral fills -> return to town to unload.

## Decisions (user, 2026-12-19)

1. **Corral is fill-as-you-catch.** Each tamed horse drops straight into the next equation
   slot, left to right: `[a] [op] [b] [=] [?]`. The third catch must equal the answer or it
   bounces out (no penalty beyond losing the catch). The release control pops the most
   recent horse out of the equation so a stuck player can re-pick.
2. **Answer horses are spawned on demand.** Once both operands are locked, the game spawns
   or re-tags a horse carrying the correct answer just outside the player's view, plus
   near-miss decoys (answer +/- 1, +/- 10). Every equation is always completable.
3. **Circle collisions, no Matter physics.** Riders, horses, rocks and cactus are circles;
   resolution is positional push-apart weighted by mass, with no restitution and no stun.
   Cliffs and canyon walls are line segments with circle-vs-segment push-out, so a circular
   mover slides along a wall without ever catching on a corner. Radius scales with the
   horse's number, which makes high-number horses physically grander for free.
4. **Wild horses use separation steering among themselves.** Hard collision applies between
   rider and horse, and between a roped horse and others. Loose horses merely steer apart
   when crowded; a herd flows around itself instead of jostling.
5. **Subtraction auto-orders operands** so `a - b >= 0`. Picking 3 then 8 displays as
   `8 - 3`, rather than rejecting the catch. No negative answers.
6. **No launcher tile yet.** Following the Stunt precedent, the app ships playable at
   `/numberranch.html` and only joins `shared/hub.ts`'s `GAMES` once the user approves.
7. **Use the common join flow, like the other apps.** Stage 1 shipped a simplified
   from-scratch setup panel (row-based cycling, auto-named "Rider N" profiles, tap-to-join
   touch) because Stunt's JoinCard/FocusGroup/LetterPicker stack is typed against Workshop's
   `PaneAction`/`WorkshopAudio` runtime. That coupling must be untangled rather than worked
   around: **stage 2 replaces the setup panel with the shared join flow the other apps use**,
   including real profile picking and in-game renaming. Locked in by the user 2026-12-19.
8. **Scoring is per the spec table, unchanged.** Points come from the operands, not the
   answer, banded by the larger operand: both under 10 = 1 pt, under 20 = 2, under 30 = 3,
   and so on. Noted that this pays multiplication modestly (9 x 9 scores 1); revisit after
   play, do not "fix" pre-emptively.
9. **Three named difficulty levels — Easy / Medium / Hard**, as stage 1 already stubs. Chosen
   over operand-ceiling bands for a simpler setup screen. Operand ranges:
   | Level | Add / Subtract | Multiply |
   |---|---|---|
   | Easy | 1-10 | 1-5 x 1-5 |
   | Medium | 1-20 | 1-10 x 1-10 |
   | Hard | 1-50 | 1-12 x 1-12 |
   Subtraction auto-orders per decision 5, so answers are never negative. Hard multiply tops
   out at 144, which is the largest number a horse can carry.
10. **Horse numbers are global, drawn from the union of both players' operand ranges.** Two
   players on different operations and difficulties share one world, so a given horse shows
   the same number to everyone — per-player labels on the same horse would wreck the "look at
   that big one" appeal that makes high numbers aspirational. Each player's specific answer
   needs are met by the on-demand spawning in decision 2, not by the ambient population.
11. **Corral holds 5 completed equations before a town trip, and that is an admin slider.**
   Default 5 for an expedition feel; exposed in the admin screen so pacing can be retuned per
   kid without a rebuild. Stage 1 only has a debug overlay, so stage 2 adds the admin screen
   that hosts the slider.
12. **All art is drawn top-down, except that every horse also gets a matching profile view.**
   This is an overhead game, so terrain, rocks, cactus, cliffs, the rider, props and the
   horses' world sprites are all viewed from above — never side-on or three-quarter. The one
   exception: each horse design also needs a profile view of the *same* animal (same breed,
   colour, markings, tack), used in the corral bar, the equation slots and town, where a
   top-down horse is unreadable as a character. Art is generated **one image per asset** — a
   single top-down sprite and a single matching profile per horse design, roughly 48 horse
   images. Cut from 4 variants per image on 2026-12-19: with a possible three.js view layer
   ahead, volume on throwaway top-down art is wasted. Reviewed by the user through a Number
   Ranch mode added to the existing `tools/art-pick/` picker, which becomes a
   review-and-approve tool rather than a vote. Locked in by the user 2026-12-19.

## Lasso and the tug-of-war

The distinctive mechanic. Throwing the lasso starts a tug contest rather than an instant
capture:

- The rope attaches and the horse bolts, pulling away from the rider.
- A **tug bar** fills while the rider stays inside a *close* radius of the roped horse, and
  drains while outside it. The horse is tamed when the bar fills.
- If the bar empties, the rope snaps and the horse escapes. It keeps running for a while,
  which makes it harder to immediately re-rope.
- Faster, higher-numbered horses pull harder and need a tighter follow, so the number on a
  horse reads directly as its difficulty.
- The rope is purely visual plus a distance check. It does not collide with terrain.

## Players, camera and input

- 1-2 players sharing one world; split-screen on non-mobile.
- Overhead, track-up cameras that rotate with riding direction. **Since the three.js move
  (decision 13) this is `apps/numberranch/play/PastureCamera.ts`, not Phaser's
  `src/camera/CameraRig.ts`** — the rig and `showOnlyTo` applied to the Phaser view that was
  deleted. The in-game HUD is DOM and is positioned per player rather than camera-filtered.
- Number Ranch runs **fullscreen** once the player is past game choice (decision 16).
- Independent per-player operation, difficulty, corral, score and equipment.
- **Controller:** left stick moves and turns; right stick flicks between highlighted wild
  horse targets; one button throws the lasso; one button releases the last horse from the
  unfinished equation. Twin-stick aim and flick-target selection do not exist anywhere in
  the repo yet and must be written fresh; reuse `applyDeadzone` and the `PadMap` axis
  abstraction from `src/input/`.
- **Touch:** movement pad on the left, tap a horse to target it, lasso and release buttons
  on the right.
- The rider visibly spins a lariat while riding.

## World

Open grassland with scattered rocks, cactus and cliff segments, rendered in 3D with instanced
scenery batches. Biomes, canyons, rivers and fords, oases, day/night lighting, bison and
stagecoaches are the **next stage** (chosen by the user 2026-12-20), alongside horse variety:
the renderer already carries per-instance palette, markings and proportions, so breed and
colour variety with magnificence scaling by number is largely configuration rather than new
art.

Collision stays 2D circles and segments on the ground plane (decision 3) regardless of the 3D
view — it is renderer-agnostic and ported unchanged.

## Step 1 scope

**In:** app scaffold, profiles and the admin chord, title and per-player setup (operation +
difficulty), riding, split-screen rotated cameras, wild horses with wander AI, targeting,
lasso, the tug-of-war bar, the corral bar, equation assembly, answer-horse spawning,
scoring, and a town stub that just unloads the corral.

**Out, for later:** the town shop and equipment purchasing, cosmetic/functional upgrades,
day/night lighting, biomes, wildlife and stagecoaches, music and most sfx, and real art.
Placeholder art only in step 1; ComfyUI art comes later.

## Stage 2 scope

Stage 1 shipped (`ce4617df`, `37bd4912`): scaffold, profiles, admin chord, title/setup,
riding, split-screen rotated cameras, circle/segment collision with a grid broadphase, and a
first-pass world. Riding feel was reviewed and approved by the user.

Stage 2 runs as **two parallel Codex jobs in separate worktrees** (no file overlap), with the
join flow following afterwards because it touches the same `shell/` files as the gameplay job.

**Job NR-A — art (ComfyUI).** Bold flat cartoon per decision: thick outlines, flat saturated
colour, minimal texture, high contrast, legible at projector distance and at small on-screen
horse sizes. Horse variants across breed, colour and markings, with higher numbers looking
more magnificent and physically larger (radius already scales with number). Also rider,
terrain tiles, rocks, cactus, cliffs and western props. Output as art candidates for the user
to vote on — the user does all visual judgement.

**Job NR-B — gameplay.** Wild horses with seeded wander/flee AI (modelled on
`src/entities/animalAI.ts`) and separation steering per decision 4; number assignment per
decision 10; speed and radius scaling with the number. Right-stick flick targeting over
`SpatialGrid.nearestN`, plus tap-to-target on touch. The lasso and the tug-of-war bar. The
corral bar with fill-as-you-catch equation assembly, release-last-horse, answer-horse spawning
with near-miss decoys, and scoring. A town stub that only unloads the corral. The admin screen
hosting the corral-capacity slider.

**Job NR-C — shared join flow** (decision 7), after NR-B lands.

### Playtesting NR-B

- Open `/numberranch.html` for normal setup. In a dev build, `?play=1` and `?play=2` jump
  straight to Easy Addition with keyboards. `?dev=RideCollision` opens a fixed-seed split
  with Easy Addition and Medium Subtraction.
- Keyboard 1 uses WASD, Tab to cycle targets, Space to lasso and Q to release. Keyboard 2
  uses arrows, 9 to cycle targets, Enter to lasso and Backspace to release.
- On a pad, ride with the left stick, flick and center the right stick to change targets,
  press A to lasso and X to release. On touch, steer with the movement pad and tap a horse
  before pressing Lasso.
- When the corral fills, follow the Town arrow to the marked circle. Entering it unloads
  the completed equations and saves their points to that rider's profile.
- Open grown-up settings with F9 or LT+RT+Start. Pass the multiplication check and use
  the corral-capacity slider. The setting applies to both riders and persists on the device.

*(Decisions 13-15 — the three.js renderer, Phaser menus torn down at play with a DOM in-game
HUD, and switchable quality — live in `docs/NUMBER_RANCH_3D.md`.)*

16. **Number Ranch runs fullscreen once past game choice.** It should behave as a game, not a
    web page: real fullscreen, no page scroll or overscroll, no pinch or double-tap zoom, no
    text selection, and the canvas filling the viewport. The Fullscreen API needs a user
    gesture and arriving from the launcher is a navigation, so the request hangs off the first
    key, pad button or tap on the title screen. Scoped to Number Ranch only for now — the
    other five apps are untouched until it proves out here. Locked in by the user 2026-12-20.

## Possible three.js view layer

The user is considering eventually moving to simple 3D via three.js. **It would be view only —
movement, collision and all mechanics stay as they are.** Not scheduled; noted 2026-12-19 as a
direction to keep open, with the decision made to carry on in Phaser for now.

What this implies for work done today:

- **Keep every rule in `logic/`, Phaser-free.** `play/` and `hud/` are a thin view layer over
  it. Stage 1 already holds to this (riding, collision, arithmetic, equations are all pure),
  and stage 2 must not regress it — no gameplay rule may live inside a Scene.
- **Horse profile views are durable**; top-down world sprites are the part a 3D view would
  replace. The corral bar, equation slots and town stay 2D UI in either world.
- Circle collision (decision 3) is already renderer-agnostic and ports unchanged.

## Later queue

Not stage 2 scope unless pulled in deliberately.

- **Springy, horselike turning.** The rider's heading currently snaps to a fixed turn rate
  (`RIDE.turnRateRad`), which reads as car-like. The user is happy for it to become a smooth
  spring instead: give the heading its own angular velocity with acceleration and damping, so
  the horse leans into a turn and settles out of it rather than pivoting at a constant rate.
  Welcomed by the user 2026-12-19 while testing stage 1; deferred, not urgent.

## Performance budget

The target TV box (Mali-G310) already runs 19-28 FPS at two views in Brain Racer, and every
horse draws once per camera. Budget ~50 simultaneously simulated horses with distance
culling, numbers baked to textures, and no rounded rects or paths in a live `Graphics`.
Collision broadphase is a uniform grid in the style of `NodeIndex` in
`src/entities/policeAI.ts`.

## Code layout

`apps/numberranch/`, following the `apps/stunt` pattern: `main.ts`, `shell/` (Phaser game
factory, title, setup panel, quick-start), `logic/` (pure, Phaser-free, Vitest-covered:
collision, steering, lasso/tug rules, equations, scoring, spawn supply, save), `play/`,
`hud/`, `art/`, `dev/`. Seeded `Rng` from `src/core/rng.ts` everywhere in gameplay and
generation; `Math.random` only for cosmetic UI jitter. Tunables live in an app-local
`config.ts`, not scattered as magic numbers.

Precedents worth reading before writing: `src/entities/animalAI.ts` (seeded graze/wander/
flee state machine, closest thing to wild-horse behavior), `src/entities/policeAI.ts`
(grid spatial index and pursuit steering), `src/challenge/mathGen.ts` (seeded operand
generation and difficulty profiles).

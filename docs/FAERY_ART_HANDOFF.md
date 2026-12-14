# Faery Tale art handoff

Resume from `feature/faery-palace-ball` at `759a631`. This checkpoint includes the painted builder
and four playable runs: Thorn Hedge, Frozen Door, Mouse’s Little Door, and The Ball at the Palace.
The builder’s front and profile art is ready to reuse. The four runs use the equipped profile faery
and baked scenery. Run scenery can serve as source shapes for a future paint pass.

Read [FAERY.md](FAERY.md) for the approved look, catalog IDs and scene notes, and
[WORKSHOP_ART_PIPELINE.md](WORKSHOP_ART_PIPELINE.md) for the shape export, paint and voting workflow.

## First art batch

Start with **Caught in the Rain** (`rainyWalk`). It is the next unbuilt starter card. Make a side-view
art preview with the equipped faery, one meadow path, a leafy shelter, shallow puddles, and gentle
rain. Keep clear space around the figure and shelter so the scene reads in a 960 × 1080 split pane.
Use the existing Winter Dress (`clothes.furCoat`) and Umbrella (`extra.umbrella`) for test builds.
The rain should be a separate lightweight layer so the faery and outfit stay easy to see.

| Beat | Art to make or reuse | What should read at play size |
| --- | --- | --- |
| Approach | Cool meadow background, dry path edge, puddles and rain streaks | The faery and the shelter are visible together |
| Warmth (`rainyWalk.warm`) | Winter Dress and a sheltered nook | One build walks on comfortably. A cold build shivers and steps under the leaves |
| Later dry check (`rainyWalk.dry`) | Existing Umbrella, runoff and puddle ripples | An equipped umbrella visibly sheds rain. Other passing builds also get a dry reaction according to the catalog check |

Use [sceneNotes.ts](../apps/workshop/content/faery/sceneNotes.ts) as the scene brief. Reuse the meadow
geometry in [hedgeArt.ts](../apps/workshop/run/faery/kit/hedgeArt.ts) or the layering in
[mouseDoor.ts](../apps/workshop/run/faery/mouseDoor.ts) as starting points. Prototype the shelter
silhouette before painting. Review a four-candidate batch for the shelter alongside its code shape,
then use the chosen look to guide the smaller props. Set up the art preview before wiring any
challenge or results behavior.

The rainy meadow preview is at `workshop.html?dev=FaeryRainyWalk` on the port described below.
Add `&split=1` for the narrow pane, `&outfit=umbrella` for Winter Dress with Umbrella, or
`&outfit=shelter` for Leaf Dress inside the nook. The shelter paint key is
`wsr:faery:rainyWalk:shelter`. Review its four candidates and the original in the local picker
before applying a vote.

Other ready briefs are **The Hot Sunny Field**, which can reuse the meadow and shows why a warm
outfit can be uncomfortable in sun, and **profile movement**, which starts by splitting one pair of
profile shoes into near and far layers. For movement, fit Ballet Shoes first in Stand, Step and Hover
before extending to other footwear or the long skirt hem.

## Animal buddies, butterfly currency, and Sunny Field art

The next review batch has eight jobs under `wsr:faery:buddyArt:*`. Review the frog, squirrel, and
wren at the faery's scale, the gold butterfly at wallet size, the violet pendant as a jewelry
swatch, and the shade tree, flowers, and basking stone together in a sunny meadow.

- Phaser preview: `workshop.html?dev=FaeryBuddyArt`. Add `&split=1` to check a narrow pane,
  `&frog=hop` to see the frog travel ahead, or `&outfit=winter` to see Winter Dress in the sun.
- While running Vite from the batch worktree, add `&candidate=1` through `&candidate=4` to try
  the equivalent picker candidates together in the scene. Each asset can be voted on independently.
- Run `npm run art:paint -- --only 'wsr:faery:buddyArt:*' --candidates 4` to resume or regenerate
  the batch. Use `ART_PICK_PORT=5294` for the separate picker instance when port 5203 is in use.

## Frog Pond art

Review the lily pad, water lily, cattails, and stepping stone independently under
`wsr:faery:pondArt:*`. The frog from the buddy batch sits on the open pad so the group
can check where it lands and how much of the leaf stays visible.

- Start Vite from the pond worktree on port 5296 and open `workshop.html?dev=FaeryFrogPondArt`.
  Add `&split=1` for a narrow pane and `&hop=1` to check the frog's hop in place.
- Add `&candidate=1` through `&candidate=4` in Vite to compare pond candidates in the scene.
  Start the separate picker with `ART_PICK_PORT=5298`.
- Resume the render with `npm run art:paint -- --only 'wsr:faery:pondArt:*' --candidates 4`.

## Dark Wood art

Review the forked oak, forest fern, hollow log, and breadcrumbs under `wsr:faery:darkWood:*`.
The twilight preview pairs the scenery with the existing lanterns.

- Start Vite from the Dark Wood worktree on port 5300 and open `workshop.html?dev=FaeryDarkWoodArt`.
  Add `&split=1` for a narrow pane and `&candidate=1` through `&candidate=4` to compare the paint.
- Add `&lantern=off`, `&lantern=moss`, or `&lantern=moon` to check path contrast.
- Start the picker with `ART_PICK_PORT=5302`. Resume the batch with
  `npm run art:paint -- --only 'wsr:faery:darkWood:*' --candidates 4`.

## The Mice Follow the Tune art

Review the open cottage doorway, walking mouse, and cobbled lane edge under
`wsr:faery:piedPiper:*`. The village preview uses the existing mouse at the doorstep
and the new walking silhouette in the parade. The doorway frame leaves the arch
transparent for paint and uses a separate dark interior behind it.

- Start Vite from the mice worktree on port 5304 and open `workshop.html?dev=FaeryPiperArt`.
  Add `&split=1` for a narrow pane, `&pose=peek` for mice in the doorways, or
  `&candidate=1` through `&candidate=4` to compare the paint in context.
- Start the picker with `ART_PICK_PORT=5306`. Resume the batch with
  `npm run art:paint -- --only 'wsr:faery:piedPiper:*' --candidates 4`.

## Remaining scene art and ballet shoe study

The final scene-art batch covers the six briefs below. Each prop has three paint candidates.
Open the picker on port 5310 and use the Aspect filter to review one scene at a time.

| Scene | New pieces | Preview set |
| --- | --- | --- |
| Big Bad Wind | Wind cloud, bent flowers, wind curl | `wind` |
| The Tall Tower | Stone tower with a readable upper window | `tower` |
| The Troll’s Bridge | Timber bridge, friendly troll | `bridge` |
| The Beanstalk | Climbing stalk, cloud landing | `beanstalk` |
| The Pumpkin Coach | Small pumpkin and matching coach | `coach` |
| Straw to Gold | Spinning wheel, straw bundle, gold | `gold` |

Run Vite from the batch worktree on port 5308. Open `workshop.html?dev=FaeryArtFinish&set=coach`
and change the set for the scene to review. Add `&split=1` and `&candidate=1` through
`&candidate=3` to compare paint in context. In Wind, Coach, and Gold, `&state=after`
shows the calm flowers, transformed coach, or gold.

The picker also includes paint for the first Thorn Hedge canopy, Frozen Door arch, door and
first ice seal, the Mouse Door tree, wooden plug and waiting mouse, and the Palace gate,
slipper display and two guest poses. Their existing game textures are the source shapes.

The ballet test has separate near and far slippers. Open
`workshop.html?dev=FaeryPoseStudy&shoes=ballet&candidate=1` to compare Stand, Step, and Hover
under both skirt lengths. The motion study is a fitting reference for a later wardrobe pass.

Resume the new pieces with `npm run art:paint -- --only 'wsr:faery:lateArt:*' --candidates 3`.
Start the picker with `ART_PICK_PORT=5310`.

## New story ideas

The next picker on port 5314 holds three candidate paints each for 13 new assets.
It uses the previous scenes as source art and gives each new story beat its own review view.
Start Vite on port 5312 and open `workshop.html?dev=FaeryNewScenes`.

| Set | Reused art | New pieces to vote on |
| --- | --- | --- |
| `escape` | Tall Tower and the blocking troll | Tower ledge and rope ladder |
| `iceCastle` | Frozen palette and pond base | Repeating wall, turret, and open ice gate |
| `prince` | Frog and pond plants | Prince and the same small crown for both forms |
| `stagecoach` | Pumpkin, coach, and village mice | Pony and hitch |
| `thaw` | Meadow flowers, reeds, and lily pad | Curse crystal, frost bank, and frozen pond surface |
| `troll` | The bridge and original troll pose | Troll stepping aside |

Use `&split=1` to review the narrow pane, `&state=after` for the payoff, and
`&candidate=1` through `&candidate=3` to compare paints in context. The ice gate uses
a transparent arch so the paint pass preserves the opening.

Resume with `npm run art:paint -- --only 'wsr:faery:newStory:*' --candidates 3`.

## Launch a worktree and preview

From the repository root, after reading `AGENTS.md` and `CLAUDE.md`:

```powershell
git status --short --branch
git worktree list
git worktree add -b art/faery-rainy-walk .worktrees/faery-rainy-walk docs/faery-art-handoff
Set-Location .worktrees/faery-rainy-walk
New-Item -ItemType Junction -Path node_modules -Target 'C:\Users\osomo\Projects\BrainRacer\node_modules'
npm run dev -- --port 5289 --strictPort
```

Use a free port if 5289 is occupied. The dev command regenerates the scene assets. Use an exclusive
checkout and separate preview ports for each parallel writer.

| Preview URL after `http://localhost:5289/` | Use |
| --- | --- |
| `workshop.html?dev=FaeryLineup&catalog=1` | Browse front and profile wardrobe. Add `&art=shapes` to compare source geometry |
| `workshop.html?dev=FaeryPoseStudy` | Compare Stand, Step and Hover in Winter Dress / Moon Beam and Ball Gown / Dragonfly Wings |
| `workshop.html?dev=FaeryThornHedge&facet=push&split=1` | Check foliage, walking and framing in a 960 px pane |
| `workshop.html?dev=FaeryWandRuns&scenario=mouseDoor` | Check the meadow, baked tree and small character at play size |
| `workshop.html?dev=FaeryPalaceBall&facet=all` | Check the latest assembled profile art in a full scene |
| `workshop.html` | Select a profile, choose **Faery Tale**, then check outfit previews and launch from the board |

The supplied head PNGs are in [heads](../apps/workshop/art/faery/heads/) and the approved silhouette
is in [faery-reference.png](art/faery-reference.png). Keep the head and hand anchors when adding
movement. In profile the far hand points the wand forward and the near hand carries the lantern or
extra. The rig faces right with its run origin at ground contact. Shoes currently switch Step and
Hover back to the standing legs in [composite.ts](../apps/workshop/art/faery/composite.ts).

## Paint and review

1. Check `http://127.0.0.1:8188/system_stats`. If offline, run
   `C:\Users\osomo\Projects\fsh_dsn\tools\comfyui\start-comfyui.bat` and recheck. The local
   install is `C:\Users\osomo\ComfyUI`.
2. Add a stable texture key and source shape for each prop that needs a paint job. Register it in
   [jobs.ts](../apps/workshop/art/paint/jobs.ts), following the separate run-art precedent in
   [jobsDinoRun.ts](../apps/workshop/art/paint/jobsDinoRun.ts). Layer the interactive props independently
   so the painted alpha, pivots and render order match the source shapes. A prompt-only job can
   supply a distant backdrop. Keep the approved cartoon style and use small baked textures.
3. Export a key and dry-run before requesting candidates. This known shoe key is a pipeline smoke
   check. Substitute the new shelter key for the actual art batch.

   ```powershell
   npm run art:paint -- --only 'ws:faery:worn:shoes.ballet:side' --dry-run --force
   $artKey = '<registered shelter texture key>'
   npm run art:shapes -- --only $artKey
   npm run art:paint -- --only $artKey --dry-run
   npm run art:paint -- --only $artKey --candidates 4
   npm run art:pick
   ```

4. Review at `http://localhost:5203/` and in Phaser at 1920 × 1080 and split width. Choose for matching
   silhouette, crisp navy outlines, and legibility at play size. Run `npm run art:paint -- --apply-picks`
   after selection. This applies votes across the manifest, so inspect the resulting diff for stray
   picks. Use `ART_PORT` and `ART_PICK_PORT` for isolated export and picker instances.
5. Commit the source shapes, preview, chosen PNGs, paint manifest and votes that belong to the batch.
   The ignored `art-src/` and `art-candidates/` folders are scratch and review material.

## Launch prompt

> Resume from the Palace Ball checkpoint and use this handoff. Build the art preview for Caught in
> the Rain only. Reuse the equipped faery, Winter Dress and Umbrella. Draw a shelter and rainy meadow
> that read alongside the faery in split view. Export the shelter shape, make four local ComfyUI
> candidates, and hand back the preview URL, picker URL, and the exact texture key for review.

## Verification

The dry run above exported one Ballet Shoes profile shape and planned one paint job.
The Palace Ball checkpoint passed typecheck, 2,263 unit tests, and four focused Faery Playwright
tests. The full Playwright suite hit the existing `import.meta.env.MODE` discovery error in
`apps/workshop/platform/target.ts`. For a new pass, run `npm run typecheck` and `npm test`, check the
art manifest test, and review the intended build in Edge at wide and split sizes. If you wire a run
into gameplay, exercise its pass and fail from the board and run the Faery browser specs.

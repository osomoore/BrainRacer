# Faery Tale playtest handoff

## December 19 handoff

- GitHub's `dev` is at `69a7f7f9` with the birthday rework, supplied cast, deferred appearance note, Nintendo button labels, and shorter **Return** label. The touch settings fix is on local `dev` in `7e956107` and is pending release.
- On touch, tap the gear on the Workshop title or profile picker, answer the multiplication question, and tap **Admin Mode**. Use **Previous** or **Next** to change the draft, **Apply** to save it, and **Close** to return to play. **Cancel** discards the draft and stays in settings. The same controls work for other editable rows.
- **Birthday** shows the goals up front. A failed goal gives its gear clue in the bottom panel. Failed climbs stop short. The original reward paintings appear in all ten stories, and gear selection uses the profile’s chosen home scene.
- If the player owns the base gear, a birthday win opens its normal appearance picker. Otherwise the ending gives the name of the earned appearance and the base item needed to use it. **Rosevine Wings** are saved after Rapunzel’s birthday and appear under **Wings → Butterfly Wings → Appearance** once Butterfly Wings are owned.
- The 18 supplied cutouts are in `public/art/workshop/birthdays/*-cast.webp`. The selected alternatives are burgundy Belle, green-coated Beast, pink Thumbelina, and the daisy flower person. The Prince uses `public/art/workshop/faery_supplied_prince.png`.

At `7e956107`, typecheck, 2,528 unit tests, and five production browser tests passed. The focused browser run covered touch **Apply** and **Cancel** at 844 × 390, the desktop gate, keyboard persistence, and the Faery birthday flow. The earlier full Playwright run had 218 passes and 12 failures outside the Faery cases.

```powershell
$env:BRAINRACER_E2E_PORT = '4270'
npm run e2e -- tests/e2e/workshop.spec.ts tests/e2e/faeryBirthdays.spec.ts --grep 'grown-up settings|Admin Mode|birthday retries' --workers=2
```

## Repo state (2026-12-18, historical)

**One repository, not two clones.** `C:\Users\osomo\Projects\BrainRacer` is the main worktree and sits on `dev`;
`C:\Users\osomo\orca\workspaces\BrainRacer\Brain-Racer-Games` is a *linked worktree* of that same repo, with its own
`.worktrees\`. That is why both appear to have identical branch lists. Earlier notes calling them "clone A / clone B"
were wrong.

`dev` is pushed and deploys to the live build via the Pages workflow.

**The branch list was cleaned up on 2026-12-18:** 17 branches and 15 worktrees were removed, and seven finished
branches were merged (`fix/workshop-fixes-art`, `-loading`, `-welcome`, `docs/content-review`,
`docs/faery-session-handoff`, `feature/quiz-cruisers-release`, `pkg/faery-hat`).

What deliberately remains:

| Branch | Why it is still here |
| --- | --- |
| `codex/c39` | New Race Shop and Dino Lab music ("Ratchet and Roll", "Bubbles in the Beaker"; 110/104 bpm). **The user has parked the music decision — leave it alone.** |
| `feature/workshop-room-scores` | A rival rewrite of the SAME two tracks (140/128 bpm). Conflicts with `codex/c39` on all five files including the rendered oggs. Only one can ever be merged. Also parked. |
| `codex/e1` | WIP, "Codex hit its 5h limit; resume". |
| `codex/s2` | WIP, "parked"; the m4a fallback is not rendered. |
| `pkg/w11c-content` | WIP, "Codex stopped at 5h limit; resume thread with `--resume`". |
| `shelved/garden-rotation-camera` | Self-named shelved; no worktree. |
| `fix/workshop-polish-fixes` | Stale worktree at `882cdb7` holding the user's only copy of 24 staged files. Its useful parts were ported onto `dev`; **do not clean or commit in that worktree.** |

`feature/stunt-track-builder` was **abandoned on the user's instruction** ("the math stunt track new feature … it's
not going to be finished"). Tip was `8f36928`, recoverable from the reflog.

**`node_modules` hazard, now five occurrences.** Every `.worktrees/*/node_modules` is a directory junction to the
real install. `git worktree remove` deletes straight through a live junction and wipes it. On 2026-12-18 this took
the install from 312 packages to 1 — `cmd /c rmdir` silently refused to execute and `Remove-Item` was blocked, so
improvised unlinks were used. Repaired with `npm ci` (kill any running vite first or npm fails `EPERM` on
`@rolldown`). **Unlink the junction, assert it is gone, and check the real package count before AND after every
single worktree removal.** Never use `robocopy <empty> <dir> /MIR` near a worktree — it follows junctions unless
given `/XJ /XL`.

## Long-running local services

ComfyUI sits at `127.0.0.1:8188` and the art picker at `127.0.0.1:5341` (serving `.worktrees/faery-review`'s
`art-candidates/`). Check with `netstat` before assuming a repaint needs a human to start anything.

**Worn-gear art repaints straight into the manifest** — `npm run art:paint -- --only "<key>" --force` writes
`public/art/workshop/` and `manifest.json` directly. Only the room backgrounds use the
`--candidates` → vote → `--apply-picks` path. (If `npm run art:paint` dies with `tsx uv_os_get_passwd ENOMEM`, drive
`paint.py --force` directly against the existing ArtExport scene instead.)

**The user's three `pick: "more"` votes with written reasons are UNCOMMITTED** in
`.worktrees/faery-review/apps/workshop/art/paint/picks.json`. Do not clobber or commit that file.

## Starting room playtest

Open [Adventure Workshop](http://127.0.0.1:5330/workshop.html) and choose Faery Tale to see Lantern Bridge. Use these links to compare the selected paintings behind the actual stations and faery.

| | | |
| --- | --- | --- |
| [Lantern Bridge](http://127.0.0.1:5330/workshop.html?faeryScene=lantern-bridge) | [Rainy Crossing](http://127.0.0.1:5330/workshop.html?faeryScene=rainy-crossing) | [Moonlit Tower](http://127.0.0.1:5330/workshop.html?faeryScene=moonlit-tower) |
| [Morning Dew](http://127.0.0.1:5330/workshop.html?faeryScene=morning-dew) | [Firefly Wood](http://127.0.0.1:5330/workshop.html?faeryScene=firefly-wood) | [Sunbeam Ruins](http://127.0.0.1:5330/workshop.html?faeryScene=sunbeam-ruins) |
| [Snow Lanterns](http://127.0.0.1:5330/workshop.html?faeryScene=snow-lanterns) | [Autumn Ribbon](http://127.0.0.1:5330/workshop.html?faeryScene=autumn-ribbon) | [Misty Falls](http://127.0.0.1:5330/workshop.html?faeryScene=misty-falls) |
| [Rainbow Bank](http://127.0.0.1:5330/workshop.html?faeryScene=rainbow-bank) | [Starlit Pond](http://127.0.0.1:5330/workshop.html?faeryScene=starlit-pond) | [Candlelit Garden](http://127.0.0.1:5330/workshop.html?faeryScene=candlelit-garden) |

The [art picker](http://localhost:5341/) shows both ComfyUI takes for each scene. The Windows review checkout is `.worktrees/faery-review` under the Orca BrainRacer workspace. Its local `art-candidates/` folder holds the PNGs and picker index. Restart the picker from that checkout with `$env:ART_PICK_PORT='5341'; npm run art:pick`. Run `npm run art:paint -- --apply-picks` there to install a changed painting before promoting it to the release branch.

Compare [gentle drift](http://127.0.0.1:5330/workshop.html?dev=FaeryPoseStudy&view=front&idle=drift), [a deeper nod](http://127.0.0.1:5330/workshop.html?dev=FaeryPoseStudy&view=front&idle=nod), [blink only](http://127.0.0.1:5330/workshop.html?dev=FaeryPoseStudy&view=front&idle=blink), [nod and blink in profile](http://127.0.0.1:5330/workshop.html?dev=FaeryPoseStudy&view=side&idle=combo), or [still](http://127.0.0.1:5330/workshop.html?dev=FaeryPoseStudy&view=side&idle=off). Both hats use the same neck pivot as the face and hair. The live room and station previews use gentle drift with an occasional blink.

Open Faery boards from older saves are dealt again so the Friend wording appears. Completed cards, the wallet, and bought gear carry forward.

## Next Faery pass

- **Paint four new candidates each for Firefly Wood, Misty Falls, and Rainy Crossing.** Give Firefly Wood one clear crossing in place of the parallel bridges. In Misty Falls, join the road naturally to both ends of the bridge. In Rainy Crossing, guide the foreground path onto the bridge deck. The picker has open requests for all three, and the build uses the current installed takes until replacement picks are made. Lantern Bridge stays the normal room. The other eleven scenes are available by preview link.
- **Leaf Bonnet profile hair.** Close the pale triangular gap where the hair meets the angled brim. Compare against the [Leaf Bonnet screenshot](art/faery-leaf-bonnet-profile.png) and check the fit with idle motion on and off.
- **Particle emission anchors.** The shared-anchor refactor is still open. Derive the emission points from the equipped gear and character transform, then verify them in the room, stations, board, and runs in both views. See the [particle anchor notes](#todo-unify-the-particle-emission-anchors-2026-12-17).

## Pointy Hat fit

**Three earlier attempts failed because they only reordered draw calls, and reordering cannot work here.** The
cone's bottom edge used to be a straight close sitting against a curved brim: a straight edge against a curve leaves
a kink in one order and a gap in the other, whichever shape is on top. `apps/workshop/art/faery/pointyHatShape.ts`
now derives brim, cone, band and outline from ONE `crown` quadratic, and the cone's base is literally
`segment(crown, near, back)` — an exact section of the brim's own arc, so the two share geometry rather than merely
matching tangents. The profile hair curve is *computed* from `pointyHatCrownAt('side', t)` instead of hand-tuned
numbers, which is the structural cure for the tuned-constant drift behind the repeated regressions. Tunables live in
`apps/workshop/art/faery/config.ts`. The ComfyUI prompt was updated to match the new shape, so the installed painting
agrees with the code.

A shared per-view quadratic fits the cone base to the brim. The profile hair mask follows that fitted curve, and the brim composites above the head. Check [front, idle off](http://localhost:5347/workshop.html?dev=FaeryPoseStudy&view=front&idle=off), [front, drift](http://localhost:5347/workshop.html?dev=FaeryPoseStudy&view=front&idle=drift), [side, idle off](http://localhost:5347/workshop.html?dev=FaeryPoseStudy&view=side&idle=off), and [side, drift](http://localhost:5347/workshop.html?dev=FaeryPoseStudy&view=side&idle=drift). The exact `npm run art:paint` script hit `tsx uv_os_get_passwd ENOMEM`, so both views were painted directly to the manifest using the existing ArtExport scene and `paint.py --force` with responsive ComfyUI `realcartoonXL_v6` (68 seconds). Only the front and side manifest entries changed. [Pointy Hat screenshot from before the fit](art/faery-pointy-hat-profile.png)

## Earlier playtest notes

The initial Faery Tale playtest was published at `16b1c8f`. For the starting-room work, the latest fetched `origin/dev` was `c6d94e1`.
Start a fresh worktree and task branch from the updated `dev`. Read
[AGENTS.md](../AGENTS.md), [CLAUDE.md](../CLAUDE.md), [STATUS.md](STATUS.md), and [NEXT.md](NEXT.md) before
editing.

Always `git fetch` before judging what is pushed. The local checkouts let `dev` fall far behind and the
remote-tracking refs go stale, which has already caused a merged chain to be misread as unpushed — use
`git ls-remote --heads origin` or fetch first.

The per-scenario picker worktrees from the art passes were removed on 2026-12-16 once every branch was confirmed
an ancestor of `origin/dev`; their candidate PNGs and vote records are gone from disk and survive only in the
chain's commits. `docs/faery-session-handoff` at `cecb034` is deliberately kept: it still holds one unmerged
commit listing those ports and storage paths, and its vote counts are historical.

## Restart the local playtest

From the BrainRacer workspace root on the Windows host:

```powershell
Set-Location .worktrees/<your worktree>
$env:VITE_ALLOW_QUESTIONS_OFF = '1'
npm run dev -- --configLoader runner --host 127.0.0.1 --port 5330 --strictPort
```

Open [Adventure Workshop](http://127.0.0.1:5330/workshop.html), select a profile, and choose **Faery Tale**. Keep the exact origin `http://127.0.0.1:5330` for that browser's existing local profiles and saves. If the link stops loading, check port 5330 and restart it from your checkout. A different port or hostname uses different browser storage. These links run on the Windows host.

| Check | Preview |
| --- | --- |
| Big Bridge, the Frog Pond card | [Success](http://127.0.0.1:5330/workshop.html?dev=FaeryWandRuns&scenario=frogPond&split=1), [retry](http://127.0.0.1:5330/workshop.html?dev=FaeryWandRuns&scenario=frogPond&pass=0&split=1) |
| Big Hill, the Thorn Hedge fly-over card | [Level 3 bounce](http://127.0.0.1:5330/workshop.html?dev=FaeryThornHedge&facet=over&level=3&pass=0&split=1) |
| Wardrobe motion | [Stand, Step, Hover](http://127.0.0.1:5330/workshop.html?dev=FaeryPoseStudy&shoes=climbing), [Ballet Shoes](http://127.0.0.1:5330/workshop.html?dev=FaeryPoseStudy&shoes=ballet) |
| Animal motion | [Sunny Meadow](http://127.0.0.1:5330/workshop.html?dev=FaeryBuddyArt&frog=hop&split=1) |
| Supplied scene art | [Troll steps aside](http://127.0.0.1:5330/workshop.html?dev=FaeryNewScenes&set=troll&state=after&split=1), [Pumpkin Stagecoach and pony](http://127.0.0.1:5330/workshop.html?dev=FaeryNewScenes&set=stagecoach&state=after&split=1) |

## Behavior in the earlier playtest

- The Faery room uses a light meadow with drifting clouds, a single roaming buddy, and ten open gear stations with distinct icons. Wings sit 13 design pixels higher and flutter at idle. The Faery room has no World button or World shortcut.
- Faery prices, rewards, and the wallet use Butterflies. On a profile's first Faery playtest setup, its balance is raised to at least 100. The saved `faeryPlaytestFunded` marker prevents a refill after spending. On the live build, the Shadow Cloak purchase equipped the item and took the balance from 100 to 96. The temporary setup lives in `apps/workshop/logic/save.ts` and `apps/workshop/config.ts`.
- Big Bridge has painted Frog Pond scenery and success and retry beats. Big Hill lets the faery advance to the curved bramble edge before the rebound. These labels map to `frogPond.spell` and `thornHedge.over` in the story editor.
- All 59 art review jobs are resolved. The installed selection and supplied replacements are on the playtest branch. The coach pony is option 4, seed `3662419204`. The picker worktrees that held those votes and their local candidate PNGs were removed on 2026-12-16 (see above).
- Dedicated playable scenarios currently cover Thorn Hedge, Frozen Door, Mouse’s Little Door, Palace Ball, and Frog Pond. The remaining cards use the shared fallback unless they have a dedicated player in `apps/workshop/run/faery/`. Stagecoach and Troll Bridge have art previews.

## Decisions 2026-12-16

Three changes are settled and in progress on `feature/faery-friend` (branched from `dev` at `16b1c8f`).

- **The lantern floats beside the faery.** `OFFHAND` was the anchor for both the lantern and the Extra, so
  equipping an Extra crammed both into one hand — `composite.ts` nudged the lantern by ±33 design pixels and cut
  its tether to 22 to make room. Neither aspect could be dropped: the Lantern owns the `glow` ladder Dark Wood
  needs at `≥3`/`≥6`/`≥9`, and the Extras carry tags scenarios require. The lantern now hangs on a float anchor
  and its swing becomes a hover-bob, which leaves the hand to the Extra and needs no repaints. The cord
  (`ws:faery:lanternTether:*`) no longer reads as a cord.
- **`steed` becomes `friend`.** The aspect was always drawn `beside` rather than ridden, and the literal framing
  does not survive a tiny grown woman on a seahorse. The six creatures and all their stats stay exactly as they
  are — the Squirrel's `climb +4` is what lifts `climb` to 9 for the Tower and Beanstalk ladders, and the
  Seahorse's `swim +5` carries the water missions. What changes is the theme: the friend *helps* the faery reach
  the goal rather than carrying her, and it rides on her shoulder or travels beside her. No scenario requires the
  `steed` tag, so only the stats were load-bearing and the rename is mechanically safe.
- **The win-based buddy system is off in the Faery room.** `buddies` lives on `WorkshopProgress` and `workshops`
  is keyed by `WorkshopId`, so this is isolated: Race Shop and Dino Lab keep their own collections and unlock
  cadence untouched. It also stops two small creatures competing on screen now that the Friend is the companion,
  and retires the clash between the `firefly`/`bumblebee` buddy kinds and the Fire Fly and Bumblebee friends.

### The Friend roams the shop (decided, not yet built)

Turning the buddies off leaves the room with no roaming creature and a hole in the station ring. The decision is
that **the equipped Friend roams the room in the buddy's place**. The win-based parts stay gone — no progress
bar, no buddy station, no unlock on a win; this is only the companion the player already owns showing up.

The behaviour machinery is reusable as-is: `animateBuddyIdle`, `flyBuddy`, `perchFor` and the
`drift`/`peekAt`/`peekBoard` helpers in `roomScreen.ts`. What has to change is the sprite source. `buddyImage`
takes a `BuddyKind` and resolves `buddyTexture(kind)` from `shared/buddies`, whereas the Friend creatures are
Faery variants whose art lives as `faery:buddyArt:*` `PartSpec`s. So the roamer must be driven from the equipped
`friend.*` variant instead of `progress.buddies.selected`.

Defaults taken unless the user says otherwise: **"Just Me" means nothing roams** (which leaves the ring gap for
that one variant), and this is **the room only** — runs currently have no creature at all, since the roaming run
buddy was gated off too. Making the Friend accompany her through a run is the obvious follow-up and is larger,
because run scenes have their own staging.

Art coverage for the roamer:

| Friend | Art |
|---|---|
| Frog | ready — `faery:buddyArt:frog`, painted PNG on disk |
| Squirrel | ready — `faery:buddyArt:squirrel`, painted PNG on disk |
| Fire Fly | only the generic `buddy_firefly` sprite — wrong style |
| Bumblebee | only the generic `buddy_bumblebee` sprite — wrong style |
| Seahorse | nothing |

Fire Fly and Bumblebee happening to exist as `UNLOCK_BUDDIES` kinds is a trap: the cross-workshop buddy look and
the painted Faery house style in one room reads as a mistake. Give those two and the Seahorse a code shape in
`art/faery/buddyArt.ts` plus a paint job, per the pipeline rule that anything unpainted shows its code shape so
the game always works.

### Song and Element had no per-variant art at all (fixing, 2026-12-16)

A station swatch is a render of the model with one variant changed, cached as a static texture
(`swatchTexture` → `rt.saveTexture`). `FaeryBuilderRig`'s `FOCUS` table covers only the seven **wearable**
aspects, and `wardrobe.ts` never mentions `element`, `song` or `friend` — so those three stations drew the same
unchanged faery for every choice. Seventeen of 55 variants, and the station screen has a single `nameText` for
the selected item rather than a caption per swatch, so a New Reader got six identical pictures and a word they
cannot read. `wand` was never part of this: it is a wearable, so its six variants genuinely differ.

The fix has two halves, because **a swatch can never animate** — only the station's large rig is live:

| | static swatch (what fixes the bug) | live preview and room |
|---|---|---|
| Song | one drawn icon per song | notes floating above her |
| Element | element colour plus a frozen cluster of its motes | the particle stream |

Agreed icons: Morning Song an alarm clock, Love Song a heart, Lullaby a crescent moon, Wish Song a shooting
star, Working Song a hammer, Humming a plain note. Element particles reuse the existing presets in
`run/common/fx.ts` (`leaves`, `snow`, `drops`/`bubbles`, `sparkle` warm-tinted for fire, `dust` for earth) — no
new presets. Element also finally gets the glow / wand-tip / wing-edge tint this doc already specified.

Particle cost was raised and dismissed: the workshop room is a static UI screen, not the racer's two-camera
loop, so emitters are cheap here. The one thing to watch is split-screen, where every emitter runs twice.

Leaf content lives in `art/faery/songArt.ts` and `art/faery/elementArt.ts`; the swatch hook and the live wiring
are shared and owned outside those files. The Friend station has the same identical-swatch problem and is not
fixed yet — now that `faeryFriendArt()` exists the swatch can draw the creature directly.

## Deferred art and wording

Held deliberately, not forgotten.

- **Friend wording is updated.** Practice clues across all three reading tiers describe how a pal helps.
  The practice title is "A Friend Can Help," and the Tall Tower hint and success line use "friend."
  The empty slot is "Just Me." The other five keep their settled names: Fire Fly, Squirrel, Frog, Bumblebee, Seahorse.
- **Friend art does not exist.** The aspect has zero art and was deferred as "largest art cost" when it meant
  mounted poses of the faery. Drawing the creature beside her or on her shoulder removes that cost, so what is
  needed is six small creature sprites, not new faery poses. `wsr_faery_buddyArt_frog`, `_squirrel`, `_wren` and
  `_butterfly` already exist as run-scene buddies and may be reusable rather than repainted — worth checking
  before queuing ComfyUI jobs. Fire Fly, Bumblebee and Seahorse have no image at all.
- **`ws:faery:head:head.hair:*` is a declared paint job with no PNG.** The shipped head is the bundled
  `art/faery/heads/{front,side}.png`, so the job is dead and should be removed or filled. Hair colour choices
  remain a later art task.
- `wand.*` has no PNGs by design; `wardrobe.test.ts` asserts it.

## Other open items (2026-12-17)

- **Front view has no arm/hand layer, so a held Extra has no visible gripping hand.** A `frontHand` patch (a bare
  fist re-drawn over everything) was tried and reverted: it painted skin over the dress even with nothing equipped.
  The side view solves this with `profileArm` plus per-outfit sleeve patches (`profileSleeve`, `profileBarkPad`,
  and now the shadow-cloak pair). The real fix is to split the arm out of the front `body` bake into its own layer
  so the same patch pattern works face-on. Not attempted — it is a genuine art-pipeline change, not a tweak.
- **The repaint batch is closed, and there is NO expected unit-test failure any more.** Both the umbrella and the
  pointy hat are painted and installed; see [Pointy Hat fit](#pointy-hat-fit). Older notes said the umbrella's
  `specHash` made `scripts/art/paintManifest.test.ts` fail "by design" — that is obsolete. **If that test now reports
  anything stale, it is a real problem; do not suppress it.**
- **Later run scenes need browser coverage.** Existing focused browser specs cover the room, Palace Ball,
  Thorn Hedge, Frozen Door, and the Mouse's Little Door. Use `?dev=FaeryLateRuns&scenario=<id>&pass=0|1` in
  Edge to check the other runs, including where effects originate during motion.

## TODO: unify the particle emission anchors (2026-12-17)

Raised by the user after three rounds of particle fixes: *"The particle effects source system seems hackish — is it
being hardcoded here and there around the different screens? It seems to be off in a lot of places. It should track
to derived wing tip points — I'm seeing it move around constantly in different broken ways with different updates."*

**They are right, and this is the cause of the whack-a-mole.** There is no single owner of "where does an effect come
from". The geometry lives in one place but the *composition* is duplicated per surface, so a fix applied to one
surface silently leaves the others wrong. Four independent compositions exist today:

| Surface | Anchor composition |
| --- | --- |
| `screens/stationScreen.ts` | `fxAnchor.{x,y} + tip.{x,y} * s0` |
| `screens/boardScreen.ts` | `anchor.{x,y} + tip.{x,y} * fitScale` |
| `screens/roomScreen.ts` | same shape again inside the `refreshElementFx` closure |
| `run/common/side.ts` | `scaledAnchor(ctx.rig.anchor(name), car.scaleX, car.scaleY)` |

The wing arc is the one effect that is already encapsulated — `startWingArcFx` takes an anchor plus a scale and does
the `wingTipLocal` lookup internally, which is why the wings are now consistent. **Every other emitter (wand tip,
lantern, pixie dust) is composed by each caller**, which is exactly why they have each been wrong on a different
surface at a different time.

Three traps a refactor must respect — each cost a round to learn:

1. **Two coordinate frames.** Every raw constant in `art/faery/fit.ts` is *composite-local*, where y=0 sits
   `FAERY_GROUND` (261) design-units above her feet (`WAND_TIP.front.y = 48`, `OFFHAND.side.y = 91`). The `*Local`
   helpers in `screens/room/elementFx.ts` convert to *ground-relative*. Mixing them put the wand and lantern below
   the floor for two releases.
2. **Phaser's `startFollow` offset is not scaled by the target's transform.** Run scenarios call `car.setScale(...)`,
   so a design-unit offset overshoots by `1/scale` — the "really high up and away" bug. `scaledAnchor` in
   `run/common/elementTrailMath.ts` exists for this.
3. **Per-variant geometry.** `wingTipPoints(variantId, view)` in `fit.ts` reads each wings variant's own path, and
   side view yields ONE point at negative x (behind her back, she faces +x). The old fixed-fraction anchor assumed
   the largest wings for every variant.

**Suggested shape:** one `faeryFxAnchors(view, model, anchor, scale)` returning every named emission point already in
screen space — `wingTipL`, `wingTipR`, `wandTip`, `lanternBottom`, `pixieHand`, `mouth` — with all four surfaces and
`runRig.anchor()` consuming it, so adding or moving an emitter is a one-place change. Pin it with a unit test per
named point; the existing regression test asserting `wingTipLocal('wings.leaf','front').y` near **-296** (the
long-tuned historical value) is the model to copy, and is the only reason the frame bug stayed fixed.

**Not urgent.** The user marked this "not critical — mark as a TODO". Do it before the next round of particle work,
not as an emergency.

## Continue from here

1. Playtest the Faery room and dedicated runs on touch and controller, solo and in split-screen. Check front/profile switching, buying and equipping from the open stations, both outcomes on Big Bridge, and the Big Hill bounce at each level.
2. Bring the user's wording edits into [phrases.ts](../apps/workshop/content/faery/phrases.ts) and [stories.ts](../apps/workshop/content/faery/stories.ts). The [story editor README](../tools/story-edit/README.md) records the export workflow. Match each reading tier and level to the action and keep template placeholders such as `{parts}`. For wording changes, bump the challenge rules version so unfinished cards redeal on load and completed cards and purchases are retained. Update checks and staging together if the wording changes the required action.
3. Build dedicated staging for Caught in the Rain, Big Bad Wind, Hot Sunny Field, Dark Wood, Tall Tower, Troll’s Bridge, Beanstalk, Mice Follow the Tune, Pumpkin Coach, and Straw to Gold as their wording is settled. Caught in the Rain has an approved shelter and a [scene preview](http://127.0.0.1:5330/workshop.html?dev=FaeryRainyWalk&outfit=umbrella). Hair color choices are a later art task. The new story art studies still need catalog requirements and outcomes before becoming playable cards.
4. Revisit the temporary wallet and station setup before release. Keep existing save data intact when changing the playtest defaults.

## Verification and delegation

At `5dac1ca`, typecheck and **274 test files / 2,423 unit tests** pass. That tip adds the pointy hat fit and
repaint, the Adventure World art pipeline (`pkg/wa-art`, merged with the picker conflicts resolved as a union so
both Garden and World modes survive), and two ported Workshop fixes: a Help button on the board screen explaining
the card badges, and a parental gate that uses `clamp()`/`dvh` so it fits short viewports.

**Not yet run at that tip:** Playwright. Two new e2e specs came in unexecuted —
`tests/e2e/storeSmoke.spec.ts` ("store settings gate fits its last button in a short window") and
`tests/e2e/workshopScreens.spec.ts` ("board Help explains the three part badges and Back dismisses it"). The second
finds the button by matching `child.text === 'Help'` inside the pane's child list, which is brittle if `Button`'s
internal structure changes. Run these before trusting them.

**Worth a human eye:** that the board Help button does not collide with "Test it!" in the wide and tall/admin
layouts (its x/y branches were ported from a commit ~100 behind `dev`), and that the parental gate keypad and
Cancel button stay fully tappable at roughly 390 px of viewport height.

At `c60e420`, typecheck, 2,415 unit tests, and all six focused Faery browser tests passed with the selected
starting-room paintings. The blanket Playwright invocation still has a discovery error at
`import.meta.env.MODE` in `apps/workshop/platform/target.ts`.

At `8ba1184`, typecheck, 2,264 unit tests, and the four focused Faery browser tests passed. The browser run built the production bundle. The broader Playwright suite had an existing discovery failure reading `import.meta.env.MODE` in `apps/workshop/platform/target.ts`.

```powershell
npm run typecheck
npm test -- --maxWorkers=4
$env:BRAINRACER_E2E_PORT = '5338'
npm run e2e -- faeryPalaceBall faeryWandRuns faeryThornHedge --workers=1
```

Use GPT-6 Luna by default for bounded work outside art and system architecture. The driver owns art, architecture, and final integration. Give each writer an exclusive worktree and assign separate preview and E2E ports. The user asked to apply this delegation preference in ordinary Codex-led sessions as well as Claude-delegated jobs.

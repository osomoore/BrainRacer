# Codex jobs — Adventure Workshop

A queue of self-contained jobs for Codex. Pick the **first job marked `OPEN` that has no `codex/<job>` branch yet**
(check `git branch --list "codex/*"`; `<job>` is the lowercase id, e.g. `c1`), do only that job, hand it back,
and mark it `DONE (<branch>)` in this file on your branch. Each job has a fixed start point, a file scope and a
"done when" list, so it can be done in one sitting.

Read `AGENTS.md`, `CLAUDE.md` (rules 10, 11, 14, 15), `docs/WORKSHOP.md` and `docs/WORKSHOP_ART_PIPELINE.md` first.

## How every job starts and ends

**Start**
```powershell
cd C:\Users\osomo\Projects\BrainRacer
git worktree add -q ".worktrees\codex-<job>" -b "codex/<job>" feature/workshop
New-Item -ItemType Junction -Path ".worktrees\codex-<job>\node_modules" -Target "$PWD\node_modules"
cd ".worktrees\codex-<job>"; npm run assets
npx vite --port <job port> --strictPort  # the Port line of your job; restart after every edit (no hot reload in .worktrees)
```
- Use only your job's port. If it is busy, pick the next free port above 5220 and say so in the hand-back.
  Never stop a process you did not start (5190/5191/5198/5199/5203 belong to the user).
- **Budget, model choice and checks:** follow `AGENTS.md` "Token budget and sub-agents" (Sol only for drawing art/shapes,
  lower-tier helpers for everything else, minimal checks, ~15% per-job budget, "Resume from here" note under your job).
- Codex's sandbox may block git writes in linked worktrees. If a commit or merge is refused, leave the work uncommitted, say so
  in the hand-back, and stop; Claude commits and merges it.
- Always branch from the **current `feature/workshop`** (never `dev`, never another job's branch).
- Work only inside your worktree and only in the job's file scope. Never `git stash`. Never delete the
  `node_modules` junction while the worktree exists.

**End**
1. `npm run typecheck && npm test` pass; `npx playwright test tests/e2e/workshop --workers=1` passes.
2. Screenshots checked in the reviewer (`tools/art-review/`, once job C1 is done) or the dev scenes below.
3. Commit on `codex/<job>` (small commits are fine), set the job to `DONE (codex/<job>)` here, stop.
   Do not merge, do not push. Claude (the orchestrator) reviews and merges into `feature/workshop`.
4. Remove nothing; leave the worktree for review.

**Review URLs** (your job port): `workshop.html?dev=WorkshopParts&workshop=race&aspect=wheels` (arrows = aspect, 1/2 = workshop,
`&page=random&seed=N`, dino `&page=beaks`), `workshop.html?dev=RigAnims&workshop=dino&model=rex` (V = side/top),
`workshop.html?dev=RunPreview&scenario=mud&facet=mud.grip&level=2&pass=0` (`&split=1` half width).

## Ground rules for every art job

- **Code draws shapes, ComfyUI paints them** (see `docs/WORKSHOP_ART_PIPELINE.md`). Your job is the shape layer:
  silhouettes, which part sits in front of which, proportions, flat base colors, outlines. Do not hand-paint
  textures, mottling, shading gradients or fine detail: the ComfyUI pass adds those. Flat fills + clean outlines.
- Keep the rig API: `buildRig`, anchors (race `wheelFront wheelRear exhaust roof front back`; dino
  `mouth headTop tail feet belly front back`), `focus(aspect)`, size scales, `setModel`, every `RigAnim`.
- Side and top views come from the same look entry and must match.
- Never edit `apps/workshop/core/*`, `logic/**`, `content/**`, `run/types.ts`. No new catalog variants (put ideas
  in `docs/WORKSHOP_FUTURE_VARIANTS.md`).
- Kid-safe, cute, no words drawn in scenes. Bake shapes to textures (rule 15). No `Math.random` in run visuals.

---

## C1 — Rescue and commit the art reviewer · `DONE (codex/c1)`
- **Why:** the grading tool lives in `.worktrees/ws-artpolish/test-results/workshop-review/` (gitignored; Playwright
  wipes `test-results/` on every e2e run). Backup copy: `C:\Users\osomo\AppData\Local\Temp\claude\art-review-backup\`.
- **Scope:** new `tools/art-review/**`, one npm script `"art:review"` in `package.json`.
- **Do:** move `grade.html`, `grade-v2.js`, `grade-catalog-v2.js`, `capture-grading.cjs`, `check-grading.cjs` (and
  anything they need) into `tools/art-review/`, fix paths, write captures to `tools/art-review/shots/` (gitignored),
  keep the export format of `workshop-art-feedback_*.json` exactly (array of `{workshop, aspect, variant, name,
  grade 1-5|null, comment}`). Add a short `tools/art-review/README.md` (capture, open, grade, export).
- **Done when:** `npm run art:review` captures every variant of both workshops (side + top) and opens the grading
  page; grades persist in localStorage; export works; the old test-results copy is no longer needed.

## C2 — Accent colors and base colors · `DONE (codex/c2)`
- **Scope:** `apps/workshop/art/race/looks.ts`, `art/dino/looks.ts`, `art/dino/skin.ts`, `art/race/drawSide.ts`/`drawTop.ts`
  only where accents are drawn.
- **Do:** give every dino color (`color.*`) and every car paint (`paint.*`) its own fixed **accent color** in the look
  table (one accent per skin: a "red with green" look would be a separate future skin, not a second choice). Use the
  accent for dino spots, feathers, frill rims, glow spots, stripes; for cars, for trim and (later) the racing stripe.
  Base colors: dino orange brighter and more tiger-orange; dino green darker, forest green. Rework car Rainbow
  (graded 2/5: make it a clean rainbow band layout that reads at small size).
- **Done when:** each color/paint shows a clear, pleasant accent in both views; review items above addressed.

## C3 — Car part layering · `DONE (codex/c3-c4)`
- **Scope:** `apps/workshop/art/race/**`.
- **Do (from review):**
  - Bumpers drawn **behind** the body in side view so they never cover the lights.
  - Springs drawn **behind** the tires; normally only visible in the gap between tire and body. When the station
    shows springs, the tires fade to ~40% so the spring shows through (add `ModelRig` support only via existing
    `parts[aspect]` alpha, done in `screens/stationScreen.ts` for `aspect === 'springs'`: allowed edit).
  - Bouncy Springs: visible gaps between coils, otherwise like Soft Springs.
  - Engines: tailpipes run into the body and out of sight; engines never overhang the front edge in side view — they
    stick up out of the hood, drawn behind the body outline. Turbo: one vertical pipe in side view (the second is
    hidden behind it). Electric Motor: battery + wires, not a big lightning symbol.
  - Floaties outside the tires (in front of them) in side view.
  - Roof Rack: remove the stray yellow streak in front / off the front bumper.
  - Winch: no overlap with the engine.
  - Mud Tires: knobs all the way round (top edge too), not only the lower half.
  - Snow Tires: larger, with visible chains / grippy studs.
  - Pickup Truck: rear bed edge lower.
- **Done when:** every item above is visibly fixed in `WorkshopParts` side + top; no part covers lights/windows wrongly.

## C4 — Car shapes · `DONE (codex/c3-c4)`
- **Scope:** `apps/workshop/art/race/**`.
- **Do:** Sports Car: brand-new low, long-hood supercar profile (think Porsche / Ferrari silhouettes, cartoon-ified).
  Round and Sleek shapes: the cabin/greenhouse is far too small — make it larger and blend smoothly into the lower
  body. Wedge: keep the idea, tone the wedge angle down. Big Spoiler: tilted forward (leading edge low), sits on the
  rear deck at the body's height, body-colored with accent trim.
- **Done when:** each shape reads instantly at half size, and every body × shape combo still looks right
  (`&page=random`, several seeds).

## C5 — Car sizes · `DONE (codex/c5-c6)`
- **Scope:** `apps/workshop/art/race/**`, `apps/workshop/dev/WorkshopParts.ts`.
- **Do:** size comparison page shows a fixed reference (e.g. a kid figure or a cone) and all sizes at the same scale.
  Per-part scaling so small cars look cute: tires a bit larger relative to the body on Small/Tiny; roof-rack luggage
  relatively larger and only one bag on Small/Tiny. (A "Giant" size is a future variant: not in this job.)
- **Done when:** sizes are clearly different next to the reference; small cars look intentionally chunky.

## C6 — Gears close-up (hood open) · `DONE (codex/c5-c6)`
- **Scope:** `apps/workshop/art/race/**` (new `art/race/detail.ts`), `apps/workshop/art/index.ts` (new export
  `buildDetail(scene, workshop, model, aspect): Phaser.GameObjects.Container | null`), `screens/stationScreen.ts`
  (use `buildDetail` when it returns a container).
- **Do:** gears are never visible in the side view or while driving (remove the side-view gear badge). The Gears
  station instead shows the car from above the hood with the hood open: the engine plus a gear train whose look
  differs per variant (Easy: a few plain gears; Speed: small fast gears; Climbing: big strong gears; 4x4: gears plus
  shafts to all four wheels). The preview swaps as the player scrolls.
- **Done when:** the Gears station shows the open-hood view for all four variants; side view has no gear badge.

## C7 — Dino structure fixes · `DONE (codex/c7-c8)`
- **Scope:** `apps/workshop/art/dino/**`.
- **Do (from review):**
  - **Claws:** redraw every claw variant as seen from the **side** in side view (they currently look top-down).
  - **Teeth:** the upper jaw shows one big tooth-like mass on most variants — fix the upper jaw/lip. Big Teeth: add a
    third tooth. Sharp Teeth: fill the empty stretch with smaller sharp teeth. Mega Teeth: upper and lower teeth
    interlock instead of clashing.
  - **Beak:** keep all 4 approved profiles in `BEAK_LOOKS` (short curved, wide duckbill, long pointed, tall parrot).
    `teeth.beak` uses "short and curved" for now; the others are future variants.
  - **Tails:** Heavy Tail reads as top-down in side view — redraw as a side profile. Spiked Tail: spikes only along the
    top edge, plus a clear feature on the tip. Paddle Tail: new profile and redone fins.
  - **Body:** Armor Plates stop before the neck. Big Belly: the tubby curve lower and with a larger radius.
  - **Legs:** Powerful Legs: front legs less muscular than the back legs.
  - **Crest Head:** smooth the color bands (fewer, softer transitions; ComfyUI adds the final shading).
- **Done when:** every item visibly fixed in side + top; T-Rex combo still reads as a goofy T-Rex.

## C8 — Dino sizes · `DONE (codex/c7-c8)`
- **Scope:** `apps/workshop/art/dino/**`, `apps/workshop/dev/WorkshopParts.ts`.
- **Do:** the size page must show sizes clearly different against a fixed reference (same as C5). Consider per-part
  scaling (e.g. small dinos: bigger head and eyes relative to body; huge: thicker legs).
- **Done when:** Small / Medium / Big / Huge are obviously different side by side.


## C9 — Dino heads, mouths and teeth · `DONE (codex/c9)`
- **Source:** review 2026-11-23 (`C:\Users\osomo\Projects\BrainRacer\feedback\workshop-art-feedback.json`) and head vote comments in `apps/workshop/art/paint/picks.json`.
- **Scope:** `apps/workshop/art/dino/**`.
- **Do:**
  - **Horn Head:** in top view the horns must grow from the **top** of the head (now they come from below it). Check side view matches.
  - **Rex Head:** in top view, taper smoothly into the neck (now a sharp edge where it merges back).
  - **Beaks (all 4 profiles in `BEAK_LOOKS`):** the jawline between top and bottom jaw stops sooner; it should not run so far back toward the neck. The profiles themselves are approved, including the wide duckbill.
  - **Teeth:** Flat, Big and Sharp: at the back of the mouth the top row runs over the bottom lip; keep it inside. Mega Teeth: start the teeth slightly closer to the front lip.
- **Done when:** each item is visibly fixed in side + top views and the T-Rex combo still reads as a goofy T-Rex.
  List affected painted heads in the hand-back.
- **Hand-back:** The paint manifest stays as is. The installed overhead Orange Rex Head with Feathers still uses
  its voted paint because the runtime matches by texture key and dimensions. Use `&art=shapes` to review the
  new taper. Overhead Horn Head already uses the code shape, and the voted Short and curved beak caps are unchanged.

## C10 — Dino body, claws and tails · `DONE (codex/c10)`
- **Scope:** `apps/workshop/art/dino/**`. Run after C9 is merged (same files).
- **Do:**
  - **Claws (all variants):** in side view, lower them so they touch the ground at the ends of the feet; now they float above it.
  - **Heavy Tail:** remove the blocky corner on the bottom edge where the base joins the extension; one smooth curve.
  - **Spiked Tail (side view only; top view is fine):** the tip swells slightly and ends in a small set of 2–3 spikes that point up, out and over from the end.
  - **Armor Plates:** start the plates further forward on the body (they start too far back, clearest in the crawling body plan).
- **Done when:** every item visibly fixed in the reviewer sheets for claws, tail and body.

## C11 — Dino patterns with seeded placement · `DONE (codex/c11)`
- **Why:** the head vote asked for "more" on camo, glow, stripes and spotted: every painted candidate starts from the same code shape, so the leaves/spots/stripes sit in the same places on all of them.
- **Can run in parallel with C9** (separate pattern code); if both touch the same file, C9 merges first.
- **Scope:** `apps/workshop/art/dino/**`, `apps/workshop/art/paint/jobs.ts`, `scripts/art/**`, `tools/art-pick/**`.
- **Do:**
  - Pattern placement for `extra.camo`, `extra.glow`, `extra.stripes` and `color.spotted` comes from a seeded `Rng` (no `Math.random`); the in-game default keeps one fixed seed per look.
  - `art:paint --candidates N` varies the pattern seed per candidate (not only the paint seed), and the pick/apply flow records and reinstalls the chosen pattern seed, so a picked candidate reproduces.
  - **Glow Spots:** spread them out (now clustered on legs and head) and offer 3–4 distinct glow layouts in the vote.
  - **Leaf Pattern:** more leaves, each aimed within 15° of straight back along the body.
- **Vote batch:** `npm run art:paint -- --candidates 4 --only "ws:d:*:extra.glow*" --part head,torso,tail`.
  Add `--dry-run` to export the alternate pattern PNGs under `art-src/` without ComfyUI.
- **Done when:** `npm run art:shapes` plus a candidate dry run (no ComfyUI) show clearly different placements per candidate; tests cover seed → placement determinism. **Do not run ComfyUI painting**; the user starts it.

## C12 — Car shapes and layering · `DONE (codex/c12)`
- **Scope:** `apps/workshop/art/race/**`. Start only after `pkg/ws-shopview` (ride height, gears view) is merged into `feature/workshop`.
- **Do:**
  - **Windows:** Round and Sleek shapes: the windows follow the car's own outline (now they don't match).
  - **Wedge:** the side stripe breaks where it crosses the empty wheel well.
  - **Jeep:** the spare tire is seen edge-on in both side and top view (only the rubber shows).
  - **Mud Tires:** nubs stick out evenly all the way round (now only on the bottom).
  - **Small Bumpers:** a little longer at both ends.
  - **Rocket Booster:** slightly smaller, and not clipped at top and bottom.
  - **Layering:** in top view all wheels draw under the body; in side view the spoiler draws behind the body.
  - **Roof rack:** side and top views agree: Medium shows 2 bags in both, Big shows 3 in both. Remove the stray yellow piece in front of the front bumper.
- **Done when:** every item visibly fixed in the reviewer sheets (side + top).
- **Hand-back:** The existing painted Jeep body textures still show the old spare. Review the edge-on spare
  with `&art=shapes`. The side and top Jeep body paints need a refresh to pick up the new geometry.
## C13 — Screen polish and the flaky mobile test · `DONE (codex/c13)`
- **Parallel-safe with C14 and C15.** No user review needed: every item has an objective check.
- **Port:** 5221.
- **Scope:** `apps/workshop/screens/results*`, `apps/workshop/screens/station*`, `apps/workshop/shell/**` (Admin pill only),
  `apps/workshop/config.ts` (add keys in the screens/shell sections), `tests/e2e/workshop*.spec.ts`.
- **Do:**
  - **Admin pill:** in wide Admin Mode the ADMIN MODE pill overlaps the results headline. Move/resize it so it never
    overlaps any screen's headline in wide (1920×1080) and tall (960×1080) layouts.
  - **Results contrast:** dimmed rows for stages not reached are too faint. Keep them visibly "not reached" but make the
    text meet WCAG AA contrast (≥ 4.5:1) against its background; text stays ≥ 40 px.
  - **Springs station framing:** with Lift Kit (and big wheels / Big or Huge size) the springs close-up crops the top of
    the car. Frame the springs view so the body edge above the springs and the wheel below are both in frame for every
    springs variant, size and wheel type. Follow the bumpers framing code already in `stationScreen.ts` (fit from a width
    measured at creation, not after `setModel`).
  - **Flaky e2e:** `tests/e2e/workshop.spec.ts` "mobile: tap to play gives one pane; gear opens the grown-up gate" fails
    under load and passes alone. Find the race (likely a fixed timeout or a tap before the scene is ready) and replace
    waits with state-based waits. Do not just raise timeouts.
- **Done when:** screenshots (wide + tall) show no overlap and readable dimmed rows; the springs view is framed for all
  variants (shoot them all); the workshop e2e suite passes 3 times in a row with `--workers=1` and once with default workers.

## C14 — Paint jobs for Dino Lab run scenery (no painting) · `DONE (codex/c14)`
- **Parallel-safe with C13 and C15.** Sets up jobs only. **Do not run ComfyUI** (`--dry-run` only); the user starts painting.
- **Port:** 5222.
- **Scope:** new `apps/workshop/art/paint/jobsDinoRun.ts` (+ test), one import line in `apps/workshop/art/paint/jobs.ts`
  (`allArtJobs()` includes them), `scripts/art/**` only if export needs a hook, `apps/workshop/run/dino/kit/art.ts` only to
  expose the shape drawers for export (no visual change), `docs/WORKSHOP_PAINT_BACKLOG.md`.
- **Do:** turn the Dino Lab list in `docs/WORKSHOP_PAINT_BACKLOG.md` into `shape` paint jobs (code shape in → paint out,
  same as rig parts), keyed by the existing texture keys `ws:dino-run:<name>` so painted PNGs replace the placeholders at
  runtime through the manifest. Skip particles and procedural strips (they stay code). Critters with faces (`frog`,
  `lizard`, `bird`, `bigHead`, `friend`, `beetle`, `fish`) use the face-safe settings (`FACE_NEGATIVE`, face tune) so paint
  doesn't invent mouths. Prompts follow `HOUSE_STYLE`; kid-safe; one accent colour per item.
- **Done when:** `npm run art:shapes` exports a PNG for every new job; `npm run art:paint -- --dry-run --only "ws:dino-run:*"`
  lists them; a test checks every backlog item has a job or is in an explicit skip list; the game looks unchanged
  (no manifest entries until painted). Mark the items "job added" in the backlog doc.

## C15 — Paint jobs for Race Shop run scenery (no painting) · `DONE (codex/c15)`
- **Parallel-safe with C13 and C14.** Same rules as C14: **no ComfyUI**, `--dry-run` only.
- **Port:** 5223.
- **Scope:** new `apps/workshop/art/paint/jobsRaceRun.ts` (+ test), one import line in `apps/workshop/art/paint/jobs.ts`,
  `apps/workshop/run/common/props.ts` and `run/common/top.ts` only to expose shape drawers and stable texture keys
  (no visual change), `scripts/art/**` only if export needs a hook, `docs/WORKSHOP_PAINT_BACKLOG.md`.
- **Do:** first fill in the "Race Shop run scenes" section of the backlog (list the ~80 `P.*` props and `T.*` top-view
  pieces, grouped like the Dino Lab list, with the same skip rules). Then add `shape` jobs for them as in C14 (people and
  animals with faces use the face-safe settings). Keep the props' existing texture key prefix.
- **Done when:** same checks as C14 with `--only` set to the race prop key prefix.


## C16 — Title screen fixes for the live beta · `DONE (codex/c16)`
- **Parallel-safe with C17.** No user review needed. The beta is live on GitHub Pages, so keep it small and safe.
- **Port:** 5221.
- **Scope:** `apps/workshop/shell/TitleScene.ts`, `apps/workshop/config.ts` (shell/UI section, add or change keys only),
  `tests/e2e/workshop*.spec.ts`.
- **Do:**
  - **Player 2 slot:** "(optional)" overlaps the second line of "Player 2: press A, Space or Enter". Lay the slot text out so
    nothing overlaps in wide (1920×1080) and tall/phone layouts, text ≥ 40 px.
  - **Beta notice on phones:** at a phone viewport (390×844 and 844×390) the "Under construction — progress may be lost."
    card is too small to read. Make it readable there (the stage letterboxes; scale the card/text for the tall layout or
    reflow it) without crowding PLAY or "Back to games". Desktop look stays as it is.
  - Add an e2e check that the title screen's text objects don't overlap (bounds intersection) in wide and tall layouts.
- **Done when:** screenshots at 1920×1080, 390×844 and 844×390 show no overlaps and a readable notice; workshop e2e passes.

## C17 — Painted scenery actually shows in runs · `DONE (codex/c17)`
- **Parallel-safe with C16.** No ComfyUI, no user review needed.
- **Port:** 5222.
- **Why:** C14/C15 added paint jobs for run scenery (`ws:dino-run:*` and the Race Shop prop keys), but nothing proves a
  painted PNG in `public/art/workshop/manifest.json` replaces the placeholder at runtime. The run kits register textures
  under their own names (`run/dino/kit/paint.ts` `def`, `run/common/props.ts`, `run/common/top.ts`) while the jobs use
  prefixed keys, and `bake.ts` looks painted images up by key (`art/paint/painted.ts`).
- **Scope:** `apps/workshop/art/paint/painted.ts`, `apps/workshop/art/bake.ts`, `apps/workshop/run/dino/kit/paint.ts`,
  `apps/workshop/run/common/props.ts`, `apps/workshop/run/common/top.ts` (lookup wiring only, no visual change),
  tests next to them, and one e2e spec if needed.
- **Do:** make scenery textures check the painted manifest under the same key their paint job uses (including sprite
  origin/size handling: painted PNGs must keep the placeholder's anchor and display size), and upgrade when the image
  arrives, like rig parts do. `?art=shapes` must still force code shapes.
- **Done when:** a unit test (fake manifest + fake image) proves one dino scenery texture and one race prop are replaced;
  an e2e/dev check with a temporary test manifest entry (a tinted copy of the exported shape PNG, NOT committed) shows the
  painted version in a run with the same position and size; with the real manifest the game looks unchanged; tests pass.


## C18 — Dino shape fixes from review round 2 · `DONE (codex/c18)`
- **Parallel-safe with C16, C17 and C19.** Shape (code) drawing only, no ComfyUI. Source: `feedback/workshop-art-feedback_2.json`.
- **Port:** 5223.
- **Scope:** `apps/workshop/art/dino/**` (shapes, looks, patterns, layering), `apps/workshop/dev/WorkshopParts.ts` and
  `RigAnims.ts` (sheets only), tests next to them. No gameplay or catalog stat changes.
- **Do:**
  - **Beaks (teeth.beak + all 4 beak profiles):** the lower beak's back edge fades out before it meets the jaw. Carry it
    to the head's underside so it merges with the bottom of the head.
  - **Claws (all claw variants):** claws are drawn as one stack on the top layer. Far-side claws go behind (staggered
    with the far foot/arm layer), start nearer the tips of the feet, and look smaller in profile. Near-side ones stay in
    front.
  - **Tiny Arms (`claws.tinyArms`, the T-Rex arms in the claws/arms aspect):** the reviewer showed it as something that
    does not read as arms or claws. Make it read clearly as two short T-Rex arms with small claws, near arm in front,
    far arm behind. In the reviewer only, label the aspect "Arms & Claws".
  - **Tails vs feathers:** feathers clash with `tail.spiked` and `tail.paddle`. Move the feathers to a spot that works on
    those tails (e.g. the base of the tail, before the spikes/paddle), or skip them for those two tails.
  - **Patterns (seeded, C11):**
    - Glow Spots also on the belly, in a faded/different shade.
    - Leaf Pattern leaves thicker, also on the belly, in a different shade.
    - Tiger Stripes spaced more regularly: not perfectly even, but no touching stripes, no doubles, no big gaps.
      Add a unit test for the spacing rule over many seeds.
- **Done when:** reviewer sheets (`?dev=WorkshopParts&art=shapes&freeze=1`) and `RigAnims` screenshots show each fix
  at side and top views for every head/size combo that the change touches; tests pass. List in the hand-back which paint
  keys are now stale (their voted paint hides the new shape).

- **Hand-back:** The installed paint `ws:d:thead:head.round:color.orange:extra.stripes:n` still shows the old stripe
  layout. Any previously generated Leaf Pattern or Tiger Stripes candidates need a fresh shape export before repainting.
  Reviewer sheets accept `head=head.rex` and `size=size.huge` (or any other dino head and size IDs); use
  `aspect=tail&extra=extra.feathers` to review the spiked and paddle tails.

## C19 — Race Shop attachment placement from review round 2 · `DONE (codex/c19)`
- **Parallel-safe with C16, C17 and C18.** Shape (code) only, no ComfyUI.
- **Port:** 5224.
- **Scope:** `apps/workshop/art/race/**`, `apps/workshop/dev/WorkshopParts.ts` (race sheets only), tests next to them.
- **Do:**
  - **Jeep spare tire:** mount it lower on the back, close to rear bumper height.
  - **Winch:** mount it higher on the front, above the small bumper.
  - Check both on every body type, size and wheel type where they appear, side and top views; nothing may float or
    overlap the wheels.
- **Done when:** reviewer screenshots of the jeep and winch sheets (`&art=shapes&freeze=1`) show the new placement on all
  bodies/sizes; tests pass. List stale paint keys in the hand-back.
- **Review:** `workshop.html?dev=WorkshopParts&page=jeep&size=size.tiny&art=shapes&freeze=1` or
  `workshop.html?dev=WorkshopParts&page=winch&body=body.sports&size=size.tiny&art=shapes&freeze=1`. Each sheet shows all wheels.

## C20 — Dino head fixes from head paint votes · `DONE (codex/c20)`
- **Start point:** branch `codex/c20` from `feature/workshop` at `c221dc6`.
- **Parallel-safe with C21.** Shape (code) only, no ComfyUI.
- **Port:** 5225.
- **Scope:** `apps/workshop/art/dino/**` (shapes, looks, patterns), `apps/workshop/dev/WorkshopParts.ts` (dino sheets only),
  tests next to them.
- **Do:**
  - **Top view (thead) Horned head:** the horns start under the eyeballs. Start them further back on the skull and/or angle
    them outward so they never overlap the eyes.
  - **Top view Tiger Stripes (`extra.stripes` on `head.round`, overhead):** stripes must be left/right symmetrical about the
    body's center line. Each stripe either crosses fully or ends at the same distance on both sides; none may start on one
    side and end on the other. Keep C18's regular spacing (no touching, no doubles, no big gaps).
- **Done when:** reviewer sheets (`?dev=WorkshopParts&art=shapes&freeze=1`) show both fixes in side and top views for every
  head/size combo the change touches; a unit test covers the stripe symmetry rule over many seeds; tests pass.
- **Hand-back:** list the paint keys that are now stale. `ws:d:thead:head.horned:color.orange:extra.feathers:n` and
  `ws:d:thead:head.round:color.orange:extra.stripes:n` need fresh candidates (the user voted "more").

## C21 — Art-pick vote page: comment field hidden · `DONE (codex/c21)`
- **Start point:** branch `codex/c21` from `feature/workshop` at `c221dc6`.
- **Parallel-safe with C20.** Tool UI only; no art or shape changes.
- **Port:** 5226.
- **Scope:** `tools/art-pick/**` only, tests next to them.
- **Problem:** on the vote page (`npm run art:pick`, http://localhost:5203/) the comment/response text field is covered by
  the panel showing the prompt, so the user types blind and cannot see leftover text.
- **Do:**
  - Make the comment field always fully visible and readable: text ≥ 18 px, multi-line, grows or scrolls. It must never be
    overlapped by the prompt panel at 1920×1080 and at a laptop size such as 1366×768.
  - When a job loads, show the existing saved comment in the field.
  - Make it obvious how to clear the comment (a visible clear button or label, not a hidden key).
- **Done when:** Playwright screenshots at both sizes (1920×1080 and 1366×768) show the field fully visible with text in it;
  existing tests pass.

## C22 — Currency engine (logic only) · `DONE (codex/c22)`
- **Start point:** branch `codex/c22` from `feature/workshop` at `b27b5b7` (or its current tip).
- **Parallel-safe with C24.** C23 waits for this job.
- **Port:** 5227 (only needed for the e2e run).
- **Scope:** `apps/workshop/logic/**` (`save.ts`, `board.ts`, `available.ts`, `generator.ts`, `starters.ts`, `admin.ts`,
  `index.ts`, `simulate.ts` and tests next to them), the `WS_RULES` section of `apps/workshop/config.ts`, and the
  contract files `core/types.ts` / `core/engineApi.ts` for the new fields and methods only (explicitly allowed for this
  job). Minimal call-site adaptations or stubs in `screens/**` so everything compiles.
- **Design:** `docs/WORKSHOP.md` > Currency and shop (agreed 2026-11-23). Read it first; this job implements it.
- **Do:**
  - Per-workshop wallet, bought-variant list and success history in the save; bump the save version, old saves reset to
    a fresh start (1 owned variant per aspect = first starter, wallet 4). `available` = owned (+ admin overrides).
  - **Never touch profiles:** the reset clears only workshop progress (`workshop.players.*`). The shared profile store
    (`shared/profiles.ts`, shared with Brain Racer) is never deleted, renamed or cleared, in code or in tests.
  - Prices (2 + 2 x bought in that aspect), per-aspect shop offer (next 2 unowned variants in the aspect's unlock order,
    each with price and affordable flag), `purchase`, payout (2 x requirement count) applied in `recordWin`.
  - No replays: won challenges leave the board, dedupe by resolved requirement set (`challengeKey`), kept in the success
    history; the old "completed challenges fill the board" fallback is removed.
  - Generator and board: 3 challenges, 1 owned-only + 2 affordable-with-purchases; early game = 3 affordable-purchase
    challenges; never short (fall back to owned-only); keep `lastWin`, current-model and `minChangedAspects` rules.
    Judge affordability per challenge (owned + purchases with total cost <= wallet).
  - Board re-check after any purchase or spend (`refreshBoard`): replace newly unaffordable challenges, keep newly
    owned-solvable ones.
  - Hand-picked starters: keep only those needing exactly one 2-cost purchase, otherwise drop; report which.
  - Admin: sandbox unchanged (everything open, nothing saved); add engine functions for "reset player (fresh start)" and
    "+10 currency".
  - Tunables (prices, start wallet, payout per requirement, offers per aspect) in `WS_RULES`.
  - Pure, seeded, Vitest-tested: early game gives 3 affordable one-purchase challenges; payouts are 2 x reqs; prices
    2/4/6; the board is never short across many seeds; spending replaces unaffordable challenges; no challenge repeats;
    determinism; admin sandbox never mutates the save. Update the progression simulation (fresh profile -> everything
    bought) accordingly.
  - Keep existing screens compiling; list everything the UI job (C23) must change.
- **Done when:** `npm run typecheck && npm test` pass; workshop e2e still passes (adapt or stub minimally).
- **Hand-back:** document the small engine API for C23 (function names, types, wallet/offer/purchase/payout shapes),
  which starters were kept or dropped, and the UI work left for C23.
- Use lower-tier sub-agents when appropriate (mechanical edits, test runs, screenshots, searches); keep the top model for design and review.

## C23 — Currency screens · `DONE (codex/c23)`
- **Start point:** branch `codex/c23` from `feature/workshop` **after C22 is merged** (do not start before).
- **Not parallel with C22.** Parallel-safe with C24 (use its icons/sounds when merged, placeholders until then).
- **Port:** 5228.
- **Scope:** `apps/workshop/screens/**`, `apps/workshop/ui/**`, shell admin (`apps/workshop/shell/**`),
  `tests/e2e/workshop*.spec.ts`.
- **Design:** `docs/WORKSHOP.md` > Currency and shop; engine API from the C22 hand-back.
- **Do:**
  - Wallet display in every player pane (coin or juice-drop icon + number), always visible.
  - Station shop: the next 2 unowned variants of the aspect with price tags; unaffordable ones visible but not
    installable, showing "You need more coins" / "You need more Bio Juice" (optionally the missing amount); a short buy
    confirm and a buy sound; buying reveals the next variant.
  - Results screen: "+N" with the currency icon on a win; board and results no longer offer replays.
  - Admin: per-player "Reset this player (fresh start)" and "+10 currency".
  - Text >= 40 px, high contrast, tap targets >= 120 px, pad/keyboard/touch all work, both pane layouts.
  - e2e covering: early-game board (3 affordable challenges), buy -> win -> payout, unaffordable message, admin +10/reset.
- **Done when:** typecheck, unit tests, `npx playwright test tests/e2e/workshop --workers=1` pass; screenshots of the room
  station shop, wallet, and results at 1920x1080 (wide) and 960x1080 (tall) checked.
- **Hand-back:** screenshots list, any engine API gaps found, anything left for later (scoreboard is not part of this).
- Use lower-tier sub-agents when appropriate (mechanical edits, test runs, screenshots, searches); keep the top model for design and review.

## C24 — Currency icons and sounds · `DONE (codex/c24)`
- **Start point:** branch `codex/c24` from `feature/workshop` at `b27b5b7` (or its current tip).
- **Parallel-safe with C22 and C23.** Shape/code only, no ComfyUI painting.
- **Port:** 5229.
- **Scope:** `apps/workshop/art/**` icon drawing (a new icons module and its tests), and the workshop sound sources
  with rendered audio (`apps/workshop/audio/**`, `scripts/renderWorkshopAudio.ts`, `public/audio/workshop/**`).
- **Do:**
  - Draw in code: a coin (Race Shop), a Bio Juice drop/vial (Dino Lab), and a price-tag badge that can hold a number.
    Readable at 40 px and at large size, high contrast, kid-friendly. Export small helpers that the UI can call to get
    textures (baked once; no live-Graphics rounded paths per CLAUDE.md rule 15).
  - Sounds: buy (short happy "cha-ching"/bubble), not-enough (soft gentle "nope", not scary), payout (+N counting-up
    tick). Add them to the workshop audio manifest/names and re-render.
  - A dev scene or reviewer sheet to see the icons (`workshop.html?dev=<Name>`), and a screenshot.
- **Done when:** typecheck, tests (including the audio stale-file guard) pass; icon screenshots checked.
- **Hand-back:** texture keys / helper names and sound names for C23, and the dev scene URL.
- Use lower-tier sub-agents when appropriate (mechanical edits, test runs, screenshots, searches); keep the top model for design and review. Sol is a good fit for the art work.

---

## C25 — Workshop join and profiles use Brain Racer's menu UI · `OPEN`
- **Start point:** branch `codex/c25` from the current `feature/workshop` tip.
- **Parallel-safe with C23** (C23 does not touch the join / profile / name-entry screens). Code only, no ComfyUI.
- **Port:** 5230.
- **Scope:** move the reusable Brain Racer menu pieces from `src/ui/menu/` into `shared/ui/menu/` (JoinCard, JoinPanel,
  LetterPicker, NewRacerPanel, MenuButton, FaceButtonBadge, OptionRow, style, letterGrid, joinLogic, newRacerLogic and their
  tests) and re-export them from `src/ui/menu/index.ts` so Brain Racer keeps working unchanged. Then rebuild the workshop's
  join, profile chooser and new-profile screens (`apps/workshop/shell/**`, `apps/workshop/screens/profile*`,
  `apps/workshop/screens/newProfileScreen.ts`, `apps/workshop/ui/**` as needed) from those shared pieces. Keep
  `tests/e2e/workshopJoin.spec.ts` and the Brain Racer menu e2e specs green (update selectors only where the flow is the same).
- **Do:**
  - The workshop join and profile screens look and behave like Brain Racer's (same cards, letter picker, buttons, badges,
    styling). The user finds them comfortable and polished.
  - The workshop allows up to 2 players (split panes as now). Touch stays 1 player.
  - The profile list is the shared store (`shared/profiles.ts`), the same one Brain Racer uses. Never delete, rename or clear
    profiles in code or tests.
  - The workshop-only step stays: a profile new to the workshop picks a reading level once.
  - Keep the fixes from `pkg/ws-join`: Done never locks up input, and Right from Delete goes to Done.
  - The workshop still never imports from `src/`; everything shared goes through `shared/`.
- **Done when:** typecheck, `npm test`, the workshop e2e and the Brain Racer menu/profile e2e specs pass. Screenshots of the
  workshop join, the 2-player profile chooser and name entry at 1920x1080 and a phone viewport look like Brain Racer's.
- **Use lower-tier sub-agents when appropriate** (mechanical moves, import rewrites, test runs, screenshots); keep the top
  model for design and review.
- **Hand-back:** list the moved files, any Brain Racer behavior that changed (should be none), and what to check by hand
  (real controllers, 2 players, phone).

## C36 — Hybrid Workshop challenge passes · `DONE (codex/c36)`

- Race Shop and Dino Lab both accept named fixes from the guideline banks as well as their original checks.
- Saved cards keep their thresholds, wording, and IDs. The loader adds named fixes and migrates the earlier jump alternatives.
- A full win that needed a stat route earns a reading-level celebration and two buddy points. Extra points carry into the next buddy.

## C38 — Story hints, failure explanations, hint memory · `DONE (codex/c38)`

**Port:** 5224. **Worktree:** `.worktrees/codex-c38`, branch `codex/c38`. **Scope:** `apps/workshop/content/**`, `logic/**` (not `logic/save.ts` beyond what item 4 needs), `screens/boardScreen.ts` and `screens/board/*` (card and detail text only), `screens/resultsScreen.ts`, `config.ts`, tests, `docs/WORKSHOP.md`. Don't touch audio, the room, or the buddy station.

User design (2026-11-24): today Easy challenge text is a flat "Pick the X" / "Get Mud Tires." and practice cards say only "Use Medium.". Replace that with stories.
1. **Challenge text = a short story with a heavy hint.** Each requirement line describes the problem so the right kind of part is obvious, without being a bare instruction. Examples: Easy "The road is all sticky mud. Your wheels need to grip!", Medium "Deep mud is ahead, and slippery wheels will get stuck.", Hard "Thick mud covers the track; only wheels that really grip will make it." Write it for every requirement × level × reading level in both games, including practice cards ("The nest is up high! Can you reach it?"). Keep the reading-level word limits (raise Easy to 10 words total if needed; two short sentences are OK) and the hard-word rules. Titles stay as they are.
2. **On failure, give direct info.** The results screen says what was needed and why, naming a part. Prefer a part the player already owns, then one they can afford, then any listed fix (use `logic/namedFixes.ts`). Example: Easy "You needed Mud Tires to grip the mud." Use one line per failed requirement, at most 2, worded for the reading level. This replaces the earlier "fail hint" request.
3. **Hint memory.** After a failure, the challenge card and detail show that direct hint (in addition to the story) until the challenge is won. Store it per challenge in the save.
4. Bump `CHALLENGE_RULES_VERSION` so old boards re-deal. Never write migrations for old cards (see AGENTS.md).
5. `validateCatalog`: require and check the story lines and failure lines (word limits, hard words, complete sentences, no duplicates, Easy ≤ Medium ≤ Hard). A story line may name a part but doesn't have to; a failure line must name a part from its fix options. Update `docs/WORKSHOP.md` text rules and `docs/WORKSHOP_CHALLENGE_TEXT.md` if it is generated.
6. Tests: phrase coverage, failure-part choice (owned > affordable > any), hint shown after fail and cleared on win, version bump re-deals. Checks: typecheck, `npm test`, at most `workshopRun.spec.ts`.

Writing quality matters most: kids 5–9, natural, fun, the hint is obvious but not a command. Use the top model for the writing and lower-tier helpers for wiring and tests.

## P4 — Station welcome: free part and welcome challenge (logic) · `DONE (feature/ws-station-welcome)`

Result (2026-11-30): Claude switched the "cannot win without F" check from the whole catalog to the player's own parts (user's choice). Simulation: 580 of 600 openings get a real welcome (20 fallbacks, all Dino Lab Tail), 0 winnable before F is on. Known gap: Family Sync merge can drop a pending `freeParts` entry. `CHALLENGE_RULES_VERSION` 17 re-deals unfinished cards once.


**Worktree:** `C:/Users/osomo/Projects/BrainRacer/.worktrees/ws-station-welcome`, branch `feature/ws-station-welcome`. No dev server needed.
**Scope:** `apps/workshop/logic/**` (board, shop, affordability, practice, aspects, save, simulate), `apps/workshop/core/types.ts` (add the save field only), `apps/workshop/config.ts`, a report script under `scripts/` or `apps/workshop/dev/`, tests, `docs/WORKSHOP_PROGRESSION.md` (only if behavior differs from the spec). **Not in scope:** screens, popup, shop UI, wording files (job P5 does the UI; Claude and the user write the wording).

Design: `docs/WORKSHOP_PROGRESSION.md` → "Station welcome". Background: today `nextFeatured` in `logic/board.ts` (~L200-221) deals a practice card for the opened station's default part, which the build already wears, so it is always an instant win.

1. **Free part.** When an aspect opens (`unlockAspectForWin` → `pendingAspects`), pick the free part F from that station's current shop offers (`shopOffers`), cheapest first: the first offer for which step 2 finds a real challenge, else the cheapest offer. Store it in the save (e.g. `freeParts: Partial<Record<AspectId, VariantId>>`; normalize missing to `{}` in `logic/save.ts`; no migration of old cards). `priceOf` / `shopOffers` / `purchaseRoutes` / affordability treat F as price 0 until bought; buying F costs 0 and clears the entry. The other offer keeps its normal price.
2. **Welcome challenge.** Search real challenges (authored starters that fit, plus the generator; not practice) for one that: passes with owned ∪ {F}; does not pass without F (every solution uses F); needs the fewest changed aspects vs the current build other than F's aspect (target 0); tie-break: a facet whose `hintAspect` is the new station; then the generator's usual ranking. Respect the visibility and hint rules (`assertBoard` in `board.test.ts`) and use seeded `Rng` only. Put it in the slot vacated by the won card, bypassing the board-mix category check (it is type 2, needs a purchase, even at cost 0). If affordability reports it as "ready" because F costs 0, that is fine; keep the board's other invariants passing.
3. **Fallback:** if neither offer has a real challenge, deal `makePracticeChallenge` for F (never the default part). Remove the old default-part welcome path.
4. **Simulation report** (a script, not a test; e.g. `npm run ws:sim-welcome` via `tsx`): both shops × reading levels 1-3 × 20 seeds × 60 wins, always playing the ready card and buying the cheapest affordable part (same loop as `shopper` in `board.test.ts`). Print per station: openings, real vs fallback welcome, distribution of extra changes needed (0 / 1 / 2 / 3+), which offer was free, and confirm that 0 welcome cards pass before F is equipped. Paste the output in your final report.
5. **Tests:** play through an opening: F priced 0 and the other offer not; the welcome card fails before buying and equipping F and passes after; buying F costs 0 and clears it; a save round-trip keeps `freeParts`; the fallback path is covered; existing board tests updated, not weakened. Bump `CHALLENGE_RULES_VERSION` only if old boards must re-deal (say why).
6. Expose what P5 needs as plain data (e.g. on the `recordWin` outcome: `openedStation: { aspect, freePart }`). No UI.

Checks: `npm run typecheck`, `npm test`. No e2e. Follow the AGENTS.md budget rules. Commit once on the branch if git allows; otherwise leave the work uncommitted and say so.

## P5 — Station welcome: popup and "Free" price label (UI) · `DONE (feature/ws-station-welcome)`

**Worktree:** `C:/Users/osomo/Projects/BrainRacer/.worktrees/ws-station-welcome`, branch `feature/ws-station-welcome` (P4 logic is already committed there). **Port:** 5226 if you need a server.
**Scope:** `apps/workshop/screens/**`, `apps/workshop/shell/PaneScene.ts`, `apps/workshop/core/runtime.ts` (add a queue method only), `apps/workshop/config.ts` (UI strings), `apps/workshop/logic/wording.ts` (only to hold the popup strings if that fits better), tests, `docs/WORKSHOP.md`. **Not in scope:** board, shop and save logic (P4, done), Family Sync, audio.

1. **Popup.** `recordWin` now returns `openedStation: { aspect, freePart }` (see `logic/board.ts`, `StationWelcomeOutcome`). When it is set, show a popup after the win, queued the same way as the buddy unlock (`runScreen.ts:76` → `ctx.queueBuddyUnlock`, `PaneScene.ts:151`). If both happen on the same win, show both, buddy first. Text by reading level; `{aspect}` = the station's label and `{part}` = the free part's name, both exactly as the shop shows them:
   - Level 1: `Look! {aspect} is open. Get {part} for free!`
   - Level 2: `The {aspect} station is open! Your first {part} is free.`
   - Level 3: `The {aspect} station just opened, and {part} is free to try.`
   Use the existing popup/banner style; text ≥ 40 px, high contrast; one button to close; ignore input briefly after it opens (like the results screen). No word popups during runs (CLAUDE.md rule 14 is about the racer HUD; this is a menu popup and is fine).
2. **Shop price label.** Where a station shows offer prices, the free part shows `Free` instead of `0` (all reading levels). The other offer keeps its normal price. Buying it works as today (P4 made it cost 0).
3. **Tests:** Level 1 popup lines pass `starterWordProblems` with real station and part names from both catalogs ("free" and "open" are already on the list); popup is queued only when `openedStation` is set; the shop label shows `Free` only for the free part.
4. Hand-back: one screenshot path per screen you changed is enough (popup at Level 1, shop with the Free label), but don't loop on screenshots. Claude's Haiku sub-agent does the visual pass afterwards.

Checks: `npm run typecheck`, `npm test`, at most one e2e spec (the one closest to the shop or results screen). Follow the AGENTS.md budget rules. Commit once if git allows; otherwise leave the work uncommitted and say so.

## P6 — Practice cards: never ask for a plain default part; honest Fun Run · `DONE (feature/ws-fun-run)`

**Worktree:** `C:/Users/osomo/Projects/BrainRacer/.worktrees/ws-fun-run`, branch `feature/ws-fun-run`. No dev server needed.
**Scope:** `apps/workshop/logic/**` (practice, board, failHints, validateCatalog), `apps/workshop/content/**` (race/dino stories, the plain-default list, the Fun Run lines below), `apps/workshop/config.ts`, `scripts/wsSimWelcome.ts` (or a sibling script), tests, `docs/WORKSHOP_PROGRESSION.md` (one paragraph). Not in scope: screens, save format, Family Sync.

Background (user decision 2026-11-30): ten default parts do nothing on purpose, so a practice card that needs exactly one of them can only have a made-up story ("Your dino just has to wave to a friend."). The **plain defaults** are:
- Race Shop: `wheels.road`, `engine.small`, `gears.easy`, `springs.soft`, `bumpers.small`, `body.car`, `shape.boxy`
- Dino Lab: `claws.small`, `head.round`, `tail.short`
Keep them as an explicit list in content (one place per catalog). Defaults that do something (Medium size, Blue, Orange, Flat Teeth, Short Legs, Crawling, Round Body, Feathers, Roof Rack) are NOT plain and keep their practice cards and stories.

1. **Never deal a practice card that asks for a plain default**, anywhere: `practiceChallenge`, `repeatReadyPractice` / `readyFallback`, the affordable/future practice fallbacks in `board.ts` `draw`, and the P4 welcome fallback. Prefer, in order: an owned non-plain part not on the current build (as today's ordering), then an owned non-plain part already on the build, and only if none exists, a **Fun Run** card (item 2).
2. **Fun Run card.** A real run that any build passes (no part check; use whatever always-true check fits the engine, e.g. a requirement that every build meets). Title `Fun Run` at every level (Level 1 already uses `STARTER_TEST_TITLE`). Story text, exactly:
   - Race Shop: L1 `Take your car for a fun run!` · L2 `The sun is out. Take your car for a fun run!` · L3 `The track is clear today, so take your car out for a spin.`
   - Dino Lab: L1 `Take your dino for a fun run!` · L2 `The sun is out. Take your dino for a fun run!` · L3 `The path is clear today, so take your dino out for a stroll.`
   No hint line is needed (or reuse the practice hint shape with no station), no failure lines (it cannot fail). Payout as for a normal one-requirement card.
3. **First card of a new game.** Today the first board deals a practice card for a default the build already wears (a free win, 60 of 60 new games in the simulation). Make that card a Fun Run instead. The "never 0 changes" rule is waived only for Fun Run.
4. **Remove the plain-default practice stories** (`claws.small`, `head.round`, `tail.short` in `content/dino/stories.ts`; the seven race ones in `content/race/stories.ts`) and make `practiceStories` / `validateCatalog` / tests stop requiring a story for plain defaults (they can never be asked for).
5. **Simulation:** extend the report (both shops × levels 1-3 × 20 seeds × 60 wins, same shopper loop) with: practice cards dealt by kind (owned non-plain swap / Fun Run / part to buy), confirm 0 plain-default practice cards, and count Fun Runs after the first card. Paste the output in your final report.
6. **Tests:** no practice card ever asks for a plain default (board simulation over many seeds); first card of a new game is a Fun Run and passes with the starting build; Fun Run text matches exactly at all levels and Level 1 passes `starterWordProblems`; fallback ordering. Bump `CHALLENGE_RULES_VERSION` (old boards may hold plain-default cards; they re-deal, no migration).

Checks: `npm run typecheck`, `npm test`, at most one e2e spec (`workshopScreens.spec.ts`: it checks the first board). Follow the AGENTS.md budget rules. Commit once if git allows; otherwise leave the work uncommitted and say so.

## P7 — Starting parts, no Roof Rack at start, Fun Run only when broke · `DONE, rule 3 dropped`

Result (2026-11-30): kept items 1, 2 and 4. The user dropped rule 3 (Fun Run only when broke): it could lock the board, because the board only changes after a win. Claude removed it, the purchase-time board refresh, Codex's new tests and simulation changes. Starting parts are granted in `progressOf` (a player's first visit), not in `newProgress`, so existing tests and old saves are untouched. Roof Rack effects: Heavy Delivery L1 needs load 4 (the Pickup Truck alone wins it), Extra prices after the rack shift by 4, the World car is height 1 / carry 2.

**Worktree:** `C:/Users/osomo/Projects/BrainRacer/.worktrees/ws-starting-parts`, branch `feature/ws-starting-parts`. **Port:** 5227 if you need a server.
**Scope:** `apps/workshop/logic/**`, `apps/workshop/content/**` (race variants and any text that names the Roof Rack), `apps/workshop/art/**` only for drawing nothing for the new empty Extra part and its shop card icon, `apps/workshop/config.ts`, `apps/workshop/core/types.ts` (only if a field is truly needed), `scripts/wsSimWelcome.ts`, tests, `docs/WORKSHOP_PROGRESSION.md`. Not in scope: screens beyond what the new part needs to show, Family Sync, other art fixes in the backlog.

Background (playtest 2026-11-30, see `docs/WORKSHOP_BACKLOG.md` "Playtest 2026-11-30"): a new game that never buys anything gets nothing but Fun Runs, +1 coin each, forever (both shops, all reading levels). The ready slot needs a card the player can win now, and with only default parts owned there is nothing to swap. User decisions 2026-11-30:

1. **Starting parts.** New games start owning **Mud Tires** (`wheels.mud`, Race Shop) and **Green** (`color.green`, Dino Lab), not equipped. Put the list in config/content per catalog (one place). Owned means bought for every purpose (affordability, offers, solver, practice swaps); the shop no longer offers it. Only new games get them: no change to existing saves.
2. **No Roof Rack at start.** Add a new plain default at Extra in the Race Shop: id `extra.none`, display name `None` (placeholder; the user may rename it), no stats, no tags, draws nothing on the car, a simple empty shop-card icon consistent with the station UI. It becomes `starters[0]` for Extra and joins the plain-default list (`content/plainDefaults.ts`). `extra.roofRack` becomes an ordinary buyable part at Extra (keep its stats). Check every challenge/facet, story, hint and named fix that relied on the default rack (e.g. `delivery.load`, `beach.load` level 1) and keep `validateCatalog` and solvability passing; report which ones changed and why.
3. **Fun Run only when broke.** Keep the Fun Run as the first card of a new game. After that, deal a Fun Run only when the ready slot has no real challenge and no owned swap AND the player cannot afford any visible shop offer (wallet below the cheapest offer price). Otherwise leave the board with no ready card (fill the slot with an affordable or future card as usual) so the player has to buy something. This deliberately bends the "always one ready card" board rule; update `assertBoard` in `board.test.ts` and `docs/WORKSHOP_PROGRESSION.md` to state the new rule exactly. Nobody may get stuck: with no coins and nothing winnable, a Fun Run must come.
4. **Old saves:** bare minimum (user decision): they must keep loading and playing. No free or discounted parts, nothing added. If an old build wears the Roof Rack without owning it, normal save normalization (replace unowned parts with the default) is fine. Bump `CHALLENGE_RULES_VERSION` so open boards re-deal (no migration).
5. **Simulation** (extend `scripts/wsSimWelcome.ts` or add a sibling): both shops × levels 1-3 × 20 seeds × 60 wins with the current shopper (buys the cheapest affordable part), plus a **never-buys** player (wins whatever is winnable, never shops) for 30 wins. Report per shop and level: Fun Runs total and after the first card, the longest run of consecutive free wins (cards won with no change to the build), how many wins the never-buys player gets before the board offers nothing winnable, plain-default and already-equipped practice cards (must stay 0), and welcome cards winnable before the free part (must stay 0). Paste the output.
6. **Tests:** new game owns the starting part and it is not on the build; the Roof Rack is not on a new car and is buyable at Extra; Fun Run appears only as the first card or when broke; a never-buys player cannot farm (bounded free wins); a broke player always gets a Fun Run; existing station-welcome and Fun Run tests still pass (update only where the rule changed).

Checks: `npm run typecheck`, `npm test`, at most one e2e spec (`workshopScreens.spec.ts`). Follow the AGENTS.md budget rules. Commit once if git allows; otherwise leave the work uncommitted and say so.

## P8 — Fun Run animation (car and dino) · `OPEN`

**Worktree:** `C:/Users/osomo/Projects/BrainRacer/.worktrees/ws-funrun`, branch `feature/ws-funrun`. **Port:** 5228 if you need a server.
**Scope:** new files `apps/workshop/run/race/funRun.ts` and `apps/workshop/run/dino/funRun.ts`; the default export (player) at the bottom of `apps/workshop/run/race/practice.ts` and `apps/workshop/run/dino/practice.ts`; new timing keys in `WS_RUN.funRun` in `apps/workshop/config.ts`. Nothing else.

Background: the Fun Run card (`makeFunRunChallenge` in `apps/workshop/logic/practice.ts`, requirement facet `practice.funRun`, a `noTag` check that always passes) plays no animation, because `practiceBeats` only finds part beats and returns none. The Fun Run is the first thing a new player sees, so it should be cute and exciting. Exactly this, nothing more:

1. **Car Fun Run** (`run/race/funRun.ts`): one sunny side-view scene built with the existing `SideStage` (same look as the race practice scenes: hills, clouds, sun, bushes). The player's own car drives in, rolls over a few gentle bumps, does a small happy hop off a little ramp, and finishes through a flag arch with confetti, then the usual cheer. It always succeeds.
2. **Dino Fun Run** (`run/dino/funRun.ts`): the same idea with the existing dino stage helpers used in `run/dino/practice.ts`, in a sunny meadow. The player's own dino trots in, hops over a log, splashes through a puddle, and finishes with the usual cheer. It always succeeds.
3. **Hook-up:** in each workshop's `practice.ts` default export, if the stage has a requirement with facet `practice.funRun`, play the new Fun Run scene; otherwise play the practice scenes exactly as now.
4. Use only existing props, effects, sounds and rig animations. Durations go in `WS_RUN.funRun`. Keep the total about the length of one practice beat plus a little (roughly 5–7 s). No player text, no new art assets or sounds, no new tests, no changes to other runs.

Checks: `npm run typecheck` and `npm test` only (no e2e, no screenshot loops; Claude does the screenshots). Follow the AGENTS.md budget rules. Commit once if git allows; otherwise leave the work uncommitted and say so. Report which files changed and how to open a Fun Run in the browser.

## Done
- C1 · `DONE (codex/c1)`

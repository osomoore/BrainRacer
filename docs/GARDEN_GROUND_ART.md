# JBQ Garden — ground art contract

Point a new orchestrator conversation at this file. It is the whole brief for restyling the hex ground
so it meshes with the rendered plant art. Job specs are at the bottom; keep agent prompts short and
reference the job id.

## Outcome (2026-12-03) — G1-G4 complete

All four jobs are done on `pkg/garden-ground`. Evidence is in
`tools/garden/sprite-lab/ground-verify/` (`pairs.png`, `island.png`).

**Passed:** repetition is gone — four variants per theme/state read as continuous terrain at island
zoom, no tiling or banding. Ground drawing generates no colour in canvas. Bake count is bounded at
7x2x4 plus wilting. Variant choice is seeded. typecheck and 2,044 unit tests pass.

**Two known gaps, both accepted deliberately by the user rather than missed:**

1. **`rocky` fails the 38 px state test.** Wild and cleared are both sage-grey and a child cannot tell
   at a glance which rocky tiles still need tending (measured pair separation 34.9; round 3's brighter
   green wild would have scored ~42 and passed, and those renders exist under
   `renders/rocky/wild/r3/`). **Shipped as-is**: wild tiles carry no plant and cleared ones do, so
   plant presence is a second cue the ground is not carrying alone. Revisit by repointing rocky's
   wild picks at r3 if it proves confusing in play. `yard` is equally weak but cosmetic — the home
   base is never tended.
2. **Wilt marks do not read at 38 px** on any theme, and at 103 px the fixed offsets in `wiltCracks`
   happen to form a smiley-like cluster. **Deferred** — to be fixed later, ideally together with the
   plant-sprite wash in `objectTexture()` so wilting is designed once rather than twice.

**Still unscheduled:** the six non-rocky themes' textures are flat — correct per-theme soil hues but
almost no stone or mineral, because the gravel language in the captions lost to each theme's own
vegetation and soil words. Five of the reviewer's 56 picks measure zero features. Fixing it means a
caption re-render with the mineral clause made non-negotiable per theme and a **two-sided** gate
(`4 <= largest feature <= 30`); the current gate had no lower bound, so flat textures scored as
perfect.

## Status (2026-12-03)

Work runs in worktree `.worktrees/garden-ground` on branch `pkg/garden-ground`, based on
`feature/garden-art` (= `origin/dev` + this brief), port 5210. **Nothing lands on `dev` without the
user's explicit clearance.**

| Job | Tier | State |
|---|---|---|
| G1 | Luna | running — outputs to `tools/garden/sprite-lab/ground-style/` |
| G2 | Terra | blocked on G1, and on the ComfyUI GPU being free |
| G3 | Terra | blocked on the user's G2 picks |
| G4 | Luna | last |

**Parallel track to stay clear of:** the young/mature plant-art job runs in `.worktrees/garden-aj3` on
`pkg/garden-picker-rerun` and is importing the reviewer's picks + wiring the young stage. It owns
`theme-render*/`, `plantAssets.ts` and `objectTexture()` in `phaserMap.ts`. Ground work owns `ground()`
in `art.ts`, `refreshGround()` in `phaserMap.ts`, and new sprite-lab directories only. Shared GPU.

## The problem

The plant art is rendered pixel art: 64×64 masters, 8 locked colours per theme, hard edges, no
anti-aliasing, dark outlines, crisp hard-edged shading, one light direction. The hex ground underneath
it is none of those things, and the two do not sit together.

Specifically, in `ground()` (`apps/garden/art.ts`):

1. **Flat fills, no texture.** A cultivated hex is one solid colour; texture appears on one tile in
   eleven (`detail % 11 === 0`). The plants have per-pixel shading. The ground reads as a placeholder.
2. **Alpha blending.** `${palette.soilLight}40`, `${palette.soilShade}30`, the `46`/`3b` border strokes
   — each composites a *new* in-between colour outside the locked palette. Soft blended edges beside
   hard pixel edges is the most visible tell.
3. **Mixed projection.** The riser polygons draw a side-viewed cube; plants are flat bottom-anchored
   objects.
4. **No outlines**, where the art is explicitly outlined.
5. **Wilting paints `#bf313d88`** — a translucent red wash over the whole hex. Same problem.

**The wilting wash is in two places, not one** (verified 2026-12-03): over the ground hex in
`ground()`, and composited `source-atop` over the **plant sprite** in `phaserMap.ts:objectTexture()`.
**Decision (2026-12-03): G3 restyles the ground one only** and reports the plant-sprite one as a
separate finding — `objectTexture()` is being edited by the parallel young-stage import job, and a
merge conflict there costs more than the inconsistency does. Schedule the plant wash separately.

## Decisions already made — do not relitigate

- **Drop the riser.** Hexes are flat. No cube sides.
- **No plot marker.** The three pale stones go away. Every land tile except water, landmark features and
  the cabin is tendable, so there is nothing to distinguish and no marker is needed.
- **There is no "plain land".** Every land hex is a question tile, a plaza, or the home base.
  **Verified in code 2026-12-03** (`phaserMap.ts:refreshGround`, `palette.ts`):
  - Plaza tiles are `kind:'decoration'` and **do** carry `region`, so they already inherit their
    region's palette and theme. Nothing to change.
  - The house does **not** use rocky, and there is a **7th ground look the brief missed**: tiles with
    no `region` (`kind:'house'` and the `kind:'land'` cottage tiles) fall back to `YARD_PALETTE`, a
    neutral olive, baked under the theme key `'yard'`.
  - **Decision (2026-12-03): keep the yard as its own look.** The home base stays visually distinct
    from the 30 question regions. This supersedes "the house uses the rocky theme" above, and makes
    **G2 render 7 themes, not 6** — `yard` needs its own locked palette, which it has no entry for in
    `theme-render/jobs.json` today; derive it from `YARD_PALETTE`.
  - `kind:'land'` tiles are the "empty" tiles the user dislikes and a separate queued job (I1) aims to
    remove them. Until then they are yard ground; do not design around their disappearing.
- **Ground is a layer beneath the plant object layer.** Plant art is transparent at its base so the
  ground shows through. This already works; keep it.
- **Two ground states:**
  - **wild** — rough, rocky earth, slightly weedy.
  - **cleared** — weeds gone, most rock gone, clean dark dirt, but **enough rock/sand/mineral left to
    still read the zone type.** That residual mineral is deliberate per theme, not incidental.
- **The seedling is an object on the layer above, not part of the ground.** It is species-keyed, per the
  stage/variant contract in `apps/garden/plantAssets.ts`.
- **Ship rendered textures masked to the hex; do not hand-author pixel texture in canvas code.**
  Imitating the model by hand in canvas is what produced the current mismatch. Hex edges are already a
  visible part of the design, so masking a rendered square to the hex has no seam problem.
- ~~**Locked palette, no alpha.** Ground draws only in palette colours, with hard edges.~~
  **Superseded 2026-12-03 by the G1 measurement — there is no locked palette, and there never was.**
  Measured from the 592 shipped mature map PNGs (`ground-style/style.md`, `style.json`):
  - **~38–54 distinct colours per 64×64 sprite**, 1,867–4,223 pooled across a theme. Not 8.
  - `theme-render/jobs.json` holds **captions only**; it has no palette field. The ComfyUI call in
    `render_theme_catalog.py:140` passes **`"palette": ""`**, and the comment at line 32 states
    outright that colour is done by caption words "without palette locking".
  - **Alpha is strictly 0 or 255** across every sprite — the no-anti-aliasing premise is confirmed,
    and it is the one premise that survived.
  - **Outlines are per-sprite, not shared**: no single boundary colour exceeds 1.1% of boundary pixels.
  - **It dithers**, mildly: ~1.7% of opaque 2×2 blocks are exact two-colour checkerboards, in nearly
    every sprite, concentrated centre and bottom.
  - **Light direction is NOT established.** The measured "highlights above shadows" reading is
    confounded by bottom-anchored plants having bright flowers on top. Ground renders must state a
    light direction in the caption rather than infer one from the plants.

  **Decision (2026-12-03) — match the mechanism, not a palette.** Ground captions steer colour the
  same way the plant captions did: per-theme colour words (reuse the `THEME_COLOR` phrasing in
  `render_theme_catalog.py`) plus the same style tail the mature captions end with — *"dark outlines,
  crisp hard-edged shading, transparent background"*. Ground then shares the plants' character because
  it was produced by the same process.

  **Decision (2026-12-03) — the runtime rule is "no canvas-generated colour".** Ground drawing creates
  no new colours in canvas: no alpha-suffixed fills or strokes, no `globalAlpha`, no compositing. Every
  pixel comes from a rendered texture or a literal `palette.ts` colour. This replaces "palette colours
  only", which a ~45-colour rendered texture cannot satisfy, and keeps the actual intent: the
  soft-blended-edge tell goes away.

## What exists (verify before relying on any of it)

| Thing | Where |
|---|---|
| Ground layer | baked **52×44**, origin **(26,18)** |
| Object/plant layer | baked **108×95**, origin **(54,84)** |
| Hex geometry | `HEX` in `art.ts` → projected **48 wide × 32 tall** |
| Ground renderer | `ground()` in `apps/garden/art.ts`, called from `phaserMap.ts` |
| Bake cache key | `garden-ground-${theme}-${detail}-${cultivated}-${wilting}-${wildPlot}` |
| Palette slots | `palette.ts` — `soil`, `soilLight`, `soilShade`, `wild`, `wildShade`, `wildAccents`, `foliage`, `feature` |
| Locked render palettes | `tools/garden/sprite-lab/theme-render/jobs.json` (per theme, per species) |
| Renderer | ComfyUI + RD Flow 64 at `http://127.0.0.1:8188`. **64×64 is its native grid and its maximum.** |
| Pipeline + scripts | `tools/garden/sprite-lab/` — see its `README.md` |
| Caption rules | `PROMPT_EXPERIMENTS.md` **supersedes** `RENDER_SPEC.md`: short captions that name the subject beat the old 120–200 word format, and generic stage clauses leak berry/bloom wording onto species that have neither |
| Stage/variant art contract | `apps/garden/plantAssets.ts` — stage, tier, axis, species, variant 1-4, variant chosen deterministically from question id |

The six region themes are `meadow, wetland, hills, woodland, rocky, sandy`, **plus `yard`** for the
region-less home-base tiles (see the decision above) — **7 ground themes in total.**

## Jobs

### G1 — extract the real style rules (cheap, mechanical, do first)

Analyse the shipped art — 592 mature PNGs under `public/garden/plants/mature/map/` plus the locked
palettes in `theme-render/jobs.json`. Produce a style reference recording, per theme: the exact colours
actually used, the outline colour, how many shading steps, whether it dithers, and the light direction.
Output a small JSON plus a contact sheet. This ends all guessing about "what the aesthetic is" and every
later job reads it.

### G2 — render ground material swatches

ComfyUI, same model, **same per-theme locked palette** so colour cannot drift. Two materials per theme:
rough rocky weedy earth, and cleared dark dirt with residual mineral. 64×64, **7 themes × 2 states × 8
candidates = 112 renders** (the 6 region themes plus `yard`). Build a picker showing candidates masked
to the hex, at both map scales; **the user picks 4 per theme/state** — no agent auto-pick step, same as
the plant pickers.

Render into a **new** directory with its own picker. Do **not** write inside `theme-render/` or
`theme-render-young/`: a parallel job owns the plant-art pipeline and the GPU is shared, so confirm the
ComfyUI queue is free before starting.

**Run a pilot first**: one theme × 2 states × 8 candidates, reviewed by the user, before committing the
remaining 96. Prompt wording is the whole risk here and a pilot costs ~15 minutes of GPU.

Captions follow `PROMPT_EXPERIMENTS.md`: short, name the material, name the colours, no framing or
pixel-treatment boilerplate — **but do keep the mature captions' style tail** ("dark outlines, crisp
hard-edged shading, transparent background") and the per-theme `THEME_COLOR` words, per the
match-the-mechanism decision above. State a light direction explicitly; the plants do not imply one. These are **materials, not compositions** — a texture that still reads when
its corners are masked away, with no feature that needs to land in a particular spot.

### G3 — runtime

- Mask the picked textures to the hex and bake them; select per tile by **seeded** hash so 576 tiles do
  not visibly repeat.
- **Delete the riser.** Delete every alpha-composited fill and stroke in `ground()`.
- Remove the three-stone plot marker and the `wildPlot` branch (both in `phaserMap.ts:refreshGround`,
  which also builds the bake key — drop `wildPlot` from the key).
- Restyle **ground** wilting: no translucent red wash. Propose something palette-legal and hard-edged.
  Leave the plant-sprite wash in `objectTexture()` alone and report it.
- Plaza theme inheritance already works; `yard` is a real 7th theme. Nothing to change here.

### G4 — verify as a pair

A contact sheet of **ground and plant together** — never separately — all 7 themes, wild and cleared, at
**38 px** (phone hex) and **103 px** (1080p hex). The failure mode is each looking fine alone and wrong
together. Include the home base, since `yard` is the one theme with no plant art to hide behind.

## Acceptance

- **No canvas-generated colour** in ground drawing: no alpha-suffixed fills or strokes, no
  `globalAlpha`, no compositing. Pixels come from a rendered texture or a literal `palette.ts` colour.
  (Supersedes "palette colours only" — see the G1 measurement above.) Textures keep binary alpha.
- **Bake count bounded**: on the order of 7 themes × 2 states × 4 variants, not per-tile textures.
- Per-tile variant selection is **seeded** (`Rng`), never `Math.random`.
- Project rule 15: never draw paths in a live `Graphics`; bake to textures. This must hold up on a weak
  Mali-G310 TV box at ~19–28 FPS with two views.
- **Wild and cleared are unmistakable at 38 px** — a child must see at a glance which tiles still need
  doing. Treat this as a checkable test, not a hope.
- **Cleared ground still identifies its theme.**
- `npm run typecheck` and `npm test` pass.

## Risks

- **Repetition across 576 tiles.** Four variants per theme/state is the minimum; check it at full-island
  zoom, not on one hex.
- **Masking loses the rim.** Design textures as material, not composition, or the picked detail lands
  outside the hex.
- **This restyles the whole island.** Plazas, the house and landmark features all share `ground()`.
- **The art is only mature so far.** Young is rendering in another branch; seedling and wild plant
  objects are not started. Judge ground against mature art, and use Settings → Dev mode → Advance
  maturity to get a whole island to mature for screenshots.

## Operational notes for whoever runs this

- **Codex cannot commit in these worktrees.** The sandbox denies `.git/index.lock` — it happened on four
  of four jobs. Work finishes uncommitted and the orchestrator commits on its behalf. Tell each job to
  say so plainly and not retry in a loop; do not read an uncommitted tree as failure.
- **Always pin the Codex model.** `~/.codex/config.toml` defaults to **Sol**, so an unpinned job silently
  runs at the ceiling. Valid ids: `gpt-6-luna`, `gpt-6.1-terra`, `gpt-6.2-sol`. **`gpt-6.2-terra` does
  not exist.** Default to Luna, Terra when a job needs judgement or eyes, and **ask before Sol**.
- **One worktree per job:** `node tools/newJobWorktree.mjs <job-id> --base origin/dev --port 52xx`, run
  from an existing checkout. One port per job.
- **Never delete a worktree with its `node_modules` junction in place** — it destroys the real one.
  Remove the junction first. Note `cmd /c rmdir` is blocked by a hook here; use
  `[System.IO.Directory]::Delete($junction, $false)`, which deletes the reparse point only.
- **Never `git stash`** — the stash is shared across every worktree in this repo.
- Suggested tiers: G1 Luna, G2 Terra (it needs eyes for picking), G3 Terra, G4 Luna.

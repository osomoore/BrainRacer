# JBQ Garden — ground art contract

Point a new orchestrator conversation at this file. It is the whole brief for restyling the hex ground
so it meshes with the rendered plant art. Job specs are at the bottom; keep agent prompts short and
reference the job id.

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

## Decisions already made — do not relitigate

- **Drop the riser.** Hexes are flat. No cube sides.
- **No plot marker.** The three pale stones go away. Every land tile except water, landmark features and
  the cabin is tendable, so there is nothing to distinguish and no marker is needed.
- **There is no "plain land".** Every land hex is a question tile, a plaza, or the house. Plazas take
  **their parent region's theme**; the house uses the **rocky** theme. Verify this in code and make it
  true if it is not.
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
- **Locked palette, no alpha.** Ground draws only in palette colours, with hard edges.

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

The six themes are `meadow, wetland, hills, woodland, rocky, sandy`.

## Jobs

### G1 — extract the real style rules (cheap, mechanical, do first)

Analyse the shipped art — 592 mature PNGs under `public/garden/plants/mature/map/` plus the locked
palettes in `theme-render/jobs.json`. Produce a style reference recording, per theme: the exact colours
actually used, the outline colour, how many shading steps, whether it dithers, and the light direction.
Output a small JSON plus a contact sheet. This ends all guessing about "what the aesthetic is" and every
later job reads it.

### G2 — render ground material swatches

ComfyUI, same model, **same per-theme locked palette** so colour cannot drift. Two materials per theme:
rough rocky weedy earth, and cleared dark dirt with residual mineral. 64×64, **6 themes × 2 states × 8
candidates = 96 renders.** Build a picker showing candidates masked to the hex, at both map scales, and
pick 4 per theme/state.

Captions follow `PROMPT_EXPERIMENTS.md`: short, name the material, name the colours, no framing or
pixel-treatment boilerplate. These are **materials, not compositions** — a texture that still reads when
its corners are masked away, with no feature that needs to land in a particular spot.

### G3 — runtime

- Mask the picked textures to the hex and bake them; select per tile by **seeded** hash so 576 tiles do
  not visibly repeat.
- **Delete the riser.** Delete every alpha-composited fill and stroke in `ground()`.
- Remove the three-stone plot marker and the `wildPlot` branch.
- Restyle wilting: no translucent red wash. Propose something palette-legal and hard-edged.
- Make plazas inherit their parent region's theme and the house use rocky, if not already true.

### G4 — verify as a pair

A contact sheet of **ground and plant together** — never separately — all 6 themes, wild and cleared, at
**38 px** (phone hex) and **103 px** (1080p hex). The failure mode is each looking fine alone and wrong
together.

## Acceptance

- No alpha-composited colours anywhere in ground drawing; palette colours only; no anti-aliasing.
- **Bake count bounded**: on the order of 6 themes × 2 states × 4 variants, not per-tile textures.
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

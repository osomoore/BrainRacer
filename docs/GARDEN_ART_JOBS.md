# JBQ Garden — artwork jobs (ComfyUI "RD Flow 64")

Job description for a **separate Opus session**. That session prepares and launches a further agent
(model TBD) that builds render jobs and hands them to the local ComfyUI RD Flow 64 pixel-art renderer.
All the context below was worked out with the user on 2026-12-02; it is here so the next session does
not have to rediscover it.

**Do not start until the user confirms ComfyUI is up.** It was down when this was written.

---

## AJ1 — First end-to-end slice: one flower, one bush, one tree

One of each, every life-cycle stage, rendered end to end and landing in the game at both scales. This is
deliberately a thin vertical slice: it proves generate → palette → import → render at both sizes →
animate, before anything is multiplied across 30 regions.

### What the game needs

Stages come from `apps/garden/art.ts`: `type PlantStage = 'wild' | 'seedling' | 'young' | 'mature'`.

| Asset | Stages to render |
|---|---|
| Flower | seedling, young, mature |
| Bush | wild, seedling, young, mature |
| Tree | wild, seedling, young, mature |

`wild` is the uncultivated look — the plant nobody planted — so bush and tree need it and the flower does
not. **Wilting is NOT a separate render:** it is a translucent red wash drawn over the plant's retained
healthy stage (`wiltedFrom`), and seed-ready is a small glyph overlay. Both already exist in code. Do not
generate wilted or seed-ready variants.

### Pixel sizes — derived from the live code, do not re-guess

Geometry (`art.ts`): `HEX = [[0,-16],[24,-8],[24,8],[0,16],[-24,8],[-24,-8]]` → a projected hex **48 wide
× 32 tall** in world units. Object sprites are baked at **108 × 95** with origin **(54, 84)**, i.e.
horizontally centred and anchored near the bottom so a plant rises above its hex.

Camera zoom (`phaserMap.ts`): `startZoom = width < 650 ? 1.58 : min(2.15, height / 470)`, user zoom
clamped to `.18 … 3.3` via wheel and pinch.

| Surface | Zoom | Hex on screen | Plant sprite on screen |
|---|---|---|---|
| 1080p PC / set-top box | 2.15 (capped) | ~103 × 69 px | ~232 × 204 px |
| Phone landscape, 667×375 CSS | 0.80 | ~38 × 26 px | ~86 × 76 px |
| Very small, width < 650 | 1.58 | ~76 × 51 px | ~171 × 150 px |

**The design target is therefore a 2.7× spread**: the same sprite must read at a 38 px hex and a 103 px
hex. Silhouette has to carry the meaning — stage must be legible from shape and mass alone at phone size,
because interior detail will not survive. Check every asset at BOTH extremes before accepting it.

**Author size:** 64 × 64 transparent PNG per asset (RD Flow 64's native grid), plant footprint within a
48 px wide base, anchored bottom-centre. Trees may use **64 × 96** if the canopy needs headroom — flag it
if so, because the 108 × 95 bake box may need to grow with it.

**Scaling rule:** map use draws the 64 px master at 1× into the existing bake; the side panel uses an
integer **4× nearest-neighbour** upscale (64 → 256). Never scale pixel art by a fractional factor for the
panel. Note the map camera *does* apply fractional zoom (0.80, 2.15) — confirm with the user whether to
snap zoom to cleaner steps, or accept the smoothing on the map while the panel stays crisp.

**Device pixel ratio is an open question the job must answer first:** phones report DPR 2–3. Whether
Phaser renders this game at DPR decides if we need 1× or 2× masters. Check the Phaser scale config before
generating a library of assets at the wrong resolution.

### Output rules

- Transparent background, hard pixel edges, **no anti-aliasing** and no soft shadows baked into the sprite
  (the renderer draws its own ground shadow via `shadow(ctx, …)`).
- One consistent light direction across every asset, matching the existing art.
- **Limited, locked palette.** Regions recolour plants by hue, so a generated sprite must stay
  palette-indexable — the agreed approach is: generate the *shape* once, then index it to each region's
  palette at build time, so one flower serves all 30 regions by index swap. Generating a separate sprite
  per region would drift in style and is explicitly not the plan. Confirm with the user before deviating.
- Full-scale (side panel) and small-scale (map) come from the **same master**, not separate artwork.

### Consistency is the hard part

Stage 3 must read as stage 2 grown up — same species, same silhouette language, more mass. Image models
drift between generations (leaf counts, lighting, proportions). Two workable approaches, pick one and say
which:

1. **Generate mature only, derive earlier stages programmatically** (scale, prune, fewer blooms). Most
   robust, keeps growth animation parametric rather than a crossfade between mismatched frames. Preferred.
2. Generate all stages from one locked reference and seed, then hand-fix the drift.

### Growth animation

`phaserMap.ts` already pops a sprite on change (`scaleY .62 → 1`, 400 ms, `Back.Out`). The job should
propose how stage transitions animate — most likely that same pop plus a short cross-dissolve — and keep
it parametric rather than baking animation frames.

### Acceptance

- 10 sprites (3 flower + 4 bush + 4 tree) as 64 px masters with transparency.
- Each shown at phone scale and 1080p scale, side by side, for the user to judge.
- A picker page listing the renderer's variant attempts per asset so the user chooses by eye — follow the
  pattern of `tools/garden/island-planner/` (standalone HTML, opens from disk, no server).
- Confirmed answers to: DPR, tree canvas height, zoom snapping.

---

## Working rules for the session that runs this

- **Model tiering is by decision density**: Luna/Haiku for grunt work with no real choices; Sonnet/Terra
  for well-defined jobs with some choices (Terra is *eyes* — visual verification — not a drawing model);
  Sol/Opus for hard problems and architecture. Astra is out of play on this subscription.
- The user sets art parameters (colour, size, proportion). The agent executes and presents options.
- Check `node ~/.claude/scripts/codex-limits.mjs` before any Codex job.
- Artwork is the one thing that does NOT get drawn by a model writing canvas-2D code any more — it comes
  from ComfyUI. Code-drawn art in `art.ts` remains only for terrain, paths, bridges and glyphs.

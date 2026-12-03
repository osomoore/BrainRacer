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

### Two tiers of art, not one master (user direction, 2026-12-02)

**The full-size panel art is the hero.** It is the main "pop" of the game and it is animated. The map
sprite only has to convey general shape and colour — the user explicitly does not expect more from it.

This overrides the earlier "one master, scaled to both surfaces" plan. Downscaling a detailed panel
sprite to a 38 px hex produces mush, so the two are authored separately:

| Tier | Purpose | Author size | Display |
|---|---|---|---|
| **Panel (hero)** | Side panel, animated, carries the detail and charm | 128 × 128 preferred; 64 × 64 at 4× if the renderer cannot exceed its native grid — **confirm what RD Flow 64 can output** | integer 2× or 4× nearest-neighbour, never fractional |
| **Map** | Tile sprite at gameplay zoom | 64 × 64, footprint within a 48 px base, anchored bottom-centre | 1× into the existing 108 × 95 bake |

The map sprite is a deliberate *simplification* of the panel design — same species, same colour, same
silhouette idea, fewer pixels — not an automatic downscale. It must stay legible at a 38 px hex (phone)
and still look right at 103 px (1080p). Trees may need **64 × 96** on the map tier if the canopy wants
headroom; flag it, because the 108 × 95 bake box would have to grow with it.

The map camera applies fractional zoom (0.80, 2.15), which smooths pixel art. Confirm with the user
whether to snap zoom to cleaner steps; the panel stays crisp regardless since it uses integer scaling.

### Species — undecided, pick these first

`CATEGORIES = { 10: 'Flowers', 20: 'Bushes', 30: 'Trees' }` in `GardenPlayScene.ts`: the three asset
types ARE the three question point tiers. 10-point questions grow flowers, 20-point bushes, 30-point
trees.

**Species are already chosen in code** (`world.ts`, added by the `78af07e` rework — this supersedes an
earlier note here that said they were placeholders):

```
const SPECIES = {
  flower: ['daisy','tulip','bluebell','cosmos','primrose','poppy','aster','crocus'],
  shrub:  ['boxwood','lavender','lilac','azalea','hydrangea','rosemary','camellia','forsythia'],
  tree:   ['maple','oak','willow','plum','apple','birch','magnolia','cherry'],
};
const plantType = {10:'flower', 20:'shrub', 30:'tree'};
```

Note the code says **shrub** while the UI label says "Bushes". The eventual library is therefore **8
species per tier, 24 in all**, each needing its stages — size the pipeline for that, even though AJ1
renders only three.

**AJ1 renders one species per tier.** Suggested: **daisy**, **lavender**, **apple** — each is the most
visually archetypal of its list and the three are unmistakable from one another in silhouette at a 38 px
hex. Confirm the three with the user before generating; they may prefer different ones.

Plant colour is an index into 8 named colours (`COLOR = ['Rose','Gold','Lilac','Cream','Peach','Pink',
'Lime','Blue']`), and `palette.ts` holds separate `flowers` and `fruit` colour slots per region theme.
Artwork must keep those recolourable areas cleanly separated from foliage.

### Making the mid tier distinguishable (user direction, 2026-12-03)

The 20-point tier is the problem child. The species currently in `world.ts` — boxwood, lavender, lilac,
azalea, hydrangea, rosemary, camellia, forsythia — are all "leafy roundish mound". At a 38 px hex they
would be the same blob, and several would also be indistinguishable from a flower.

**Be honest about what is achievable at each scale.** At phone size a sprite has only a handful of
meaningful pixels. The target is therefore tiered:

| Scale | Must be distinguishable |
|---|---|
| Phone, 38 px hex | **Tier only** — flower vs shrub vs tree, at a glance, every time |
| 1080p, 103 px hex | Tier, plus the species *family* (3–4 visually distinct clusters) |
| Side panel (hero) | The individual species |

Do not promise 8 distinguishable shrubs at phone size. Promise tier legibility there, and spend the
detail budget where it can be seen.

#### 1. Tier grammar — the rule that does the heavy lifting

Tier reads from where the mass sits and whether there is a trunk gap, which survives any downscale:

- **Flower** — one thin stem, one small head, narrow footprint, lots of empty tile around it. Short.
- **Shrub** — no trunk, a wide low mass sitting ON the baseline, widest footprint relative to height.
- **Tree** — tallest, with a visible gap between ground and canopy; the mass sits high.

Express these as fixed proportions of the 64 px canvas and hold every species to them, so a tall shrub
never out-grows a short tree. Size strictly increases flower < shrub < tree in both height and footprint.

#### 2. Pick mid-tier species by silhouette family, not botany

The user explicitly opened this up: "bushes or bush-like plants … other stuff that's bigger than
flowers." So choose eight genuinely different OUTLINES and assign a plant to each, rather than eight
botanical shrubs that share one outline:

| Archetype | Candidate |
|---|---|
| Dome / mound | boxwood |
| Vertical spikes | lavender |
| Big ball blooms | hydrangea |
| Arching fountain sprays | forsythia |
| Dotted berry cluster | blueberry or currant |
| Frond rosette | fern |
| Fine upright tuft | ornamental grass |
| Staked crop / vine | tomato or pumpkin |

**This needs a change to `SPECIES` in `world.ts`, which is orchestrator-owned — propose the diff, do not
edit it.** Saves store the variety string per plant, so dropping a name orphans existing gardens: any
change must either keep retired names as aliases or map an unknown variety to the tier's first species.
Call this out in the proposal.

#### 3. Acceptance test — make "distinguishable" checkable, not hopeful

For each tier, render every species, downscale to the phone's effective size, binarise the alpha to a
pure silhouette, and compute pairwise overlap (IoU) between species. Colour is irrelevant here because
regions recolour the same shape, so the test must be shape-only.

- Within a tier at 1080p scale: no pair above **0.80 IoU**. A pair above that is the same plant twice;
  redesign one.
- Across tiers at phone scale: no pair above **0.60 IoU**. This is the one that must not fail — it is
  the tier-legibility promise.
- Report the full pairwise matrix, worst pairs first, with the rendered silhouettes beside it.

Give each species one high-contrast signature detail (berry dots, flower spikes, frond notches) placed
where it survives the downscale, rather than fine texture that turns to mush.

### Animation (panel tier only)

The panel art is animated; the map art is not. Keep the scope bounded for AJ1:

- A short idle loop for the **mature** form of each of the three species (3–4 frames). Mature only.
- The growth transition between stages reuses the existing parametric pop in `phaserMap.ts`
  (`scaleY .62 → 1`, 400 ms, `Back.Out`), optionally with a cross-dissolve. Do not bake growth
  animation frames.
- Propose, do not assume, what the idle motion is (sway, bloom breathing, leaf shimmer). Show the user
  options.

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

- 10 panel sprites (3 flower + 4 bush + 4 tree) at the hero size, plus 10 matching map sprites at 64 px.
- Idle loops for the three mature panel forms.
- Panel art shown at its real display size; map art shown at BOTH phone (38 px hex) and 1080p (103 px
  hex) scale, for the user to judge.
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

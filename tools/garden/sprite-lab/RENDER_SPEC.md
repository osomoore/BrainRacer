# AJ1 render spec — flower, bush, tree (locked parameters)

Parameters set by the orchestrating session on 2026-12-03 from `docs/GARDEN_ART_JOBS.md` plus the live code
and the real `rd-flow-64` node pack. **These are decisions, not suggestions.** Execute them; do not re-derive,
re-tune or substitute. Anything genuinely blocked goes in the final report.

## Resolved unknowns (do not re-investigate)

| Question | Answer | Source |
|---|---|---|
| RD Flow 64 native grid | **64×64, and that is also the maximum.** The model has no other size. | `custom_nodes/rd-flow-64/README.md` |
| The `scale` input | Nearest-neighbour *preview* blow-up only, no extra detail. **Always pass `scale: 1`.** | `comfy_nodes.py:74` |
| Locked palette across runs | **Yes.** `palette` locks every pixel to the given hex list. Empty = the model invents ~37 colours per image and drifts. **Always pass the palette.** | `comfy_nodes.py:77`, README |
| Output format | Native RGBA, hard edges, no AA. Use the `rgba` output, not `image`. | `comfy_nodes.py:80-83` |
| Determinism | Image *i* uses `seed + i`. A chosen variant is reproducible from its seed. | README options table |
| Phaser device pixel ratio | **No DPR scaling.** `pixelArt: true` + `Scale.RESIZE` 100%/100%, no `zoom`, no `resolution`; Phaser 3.90's ScaleManager contains no `devicePixelRatio` reference at all. Canvas backing store = CSS px. **1× masters are correct.** | `apps/garden/entry.ts:16-24`, `node_modules/phaser/src/scale/ScaleManager.js` |
| Light direction | **Upper left.** `house()` lights the left face (`#f5deb0`) and shades the right (`#cfc49a`); every plant highlight polygon is biased up-left. | `apps/garden/art.ts:96-180` |

## Species (user's pick)

| Tier | Points | Species |
|---|---|---|
| Flower | 10 | **Daisy** — white-to-bloom ring of petals around a round centre, flat wide head, thin stem |
| Bush | 20 | **Berry bush** — low rounded dome of leaves with small round berries |
| Tree | 30 | **Round fruit tree** — straight trunk, round canopy, a few round fruit |

## Locked palette — 8 colours, every render, both tiers

Aligned to the `meadow` theme in `apps/garden/palette.ts` so the raw output is already correct for one region
and index-swaps cleanly to the other five. Pass as a comma-separated hex string.

```
#2f6b33,#3f8540,#4f9a4f,#7cc45f,#e2667a,#f2a0ad,#f0d35a,#d6534a
```

| Hex | Role | Words to use in captions (never hex) | Recolour target at build time |
|---|---|---|---|
| `#2f6b33` | `outlineStem` | dark green | `darken(theme.foliage)` |
| `#3f8540` | `foliageDark` | medium-dark green | `darken(theme.foliage)` |
| `#4f9a4f` | `foliageMid` | medium green | `theme.foliage` |
| `#7cc45f` | `foliageLight` | pale yellow-green | `theme.foliageLight` |
| `#e2667a` | `bloomBase` | dusty rose-pink | `theme.flowers[plant.color]` |
| `#f2a0ad` | `bloomLight` | pale pink | `lighten(theme.flowers[plant.color])` |
| `#f0d35a` | `coreAccent` | warm golden yellow | `theme.wildAccents[0]` |
| `#d6534a` | `fruit` | soft brick red | `theme.fruit` |

There is **no black**: the outline role is `#2f6b33`, dark green. Say "a dark green outline" in captions.

Keep the three recolour targets (`bloomBase`, `bloomLight`, `fruit`) on **separate parts** from foliage — petals
and fruit only. A leaf tinted with a bloom colour will recolour wrongly in 29 of the 30 regions.

## Generation settings — every job

| Setting | Value | Why |
|---|---|---|
| `background` | `transparent` | Sprites. The renderer draws its own ground shadow. |
| `steps` | `16` | Default; more gives the same images per the README. |
| `guidance` | `3.5` | README: 3–4 is best, higher swells the subject past the frame. |
| `scale` | `1` | Real pixels. |
| `batch_size` | `8` | 8 variants per asset per tier for the picker. |
| `palette` | the 8 hex codes above | Non-negotiable. |

Seeds — fixed so every variant is reproducible, and so a species keeps one composition family across stages:

```
seed = 7000 + (tier_index * 1000) + (stage_index * 100)
  tier_index:  panel 0, map 1
  stage_index: wild 0, seedling 1, young 2, mature 3
```

So flower/panel/mature = 7300, bush/map/wild = 8000, and so on. Same seed base per species is intentional.

## The 20 render jobs

10 assets × 2 tiers. **Flower has no `wild` stage** (`wild` is the uncultivated look nobody planted; the job doc
excludes it for flowers).

| # | Asset | Stages |
|---|---|---|
| 1–3 | Flower | seedling, young, mature |
| 4–7 | Bush | wild, seedling, young, mature |
| 8–11 | Tree | wild, seedling, young, mature |

Each of those 10 is rendered **twice**, once per tier → 20 jobs → 160 images.

**Do not render wilted or seed-ready variants.** Wilting is a translucent red wash over the retained healthy
stage and seed-ready is a glyph overlay; both already exist in code.

## Caption construction

RD Flow 64 draws well only from 120–200 word captions in a fixed order. Build each caption by concatenating
**[species block] + [stage clause] + [tier clause] + [closing block]**, in that order, then check the word count
is 120–200. Do not paraphrase the blocks. Do not call the Caption Writer node — the captions are written here.

Hard rules from `PROMPTING.md`, violating any of these degrades output:
- Never write "pixel art", "pixelated", "sprite", "image", "picture", "64x64", or "this shows".
- Never hedge ("possibly", "appears to", "seems").
- Never write hex codes. Use the plain colour words in the palette table.
- Never describe ground, floor, soil, sky, scenery, a pot, or a shadow. The subject alone.
- Every sentence describes something visible.

### Species blocks

**Flower (daisy)**
> A single daisy stands upright, centred. Its head is a flat round bloom seen three-quarters from the front:
> a ring of narrow dusty rose-pink petals radiating outward, each petal a touch paler at its tip in pale pink,
> around a small round centre of warm golden yellow. The stem is a straight slender line of medium green
> running down from the head, slightly thicker at the base. Two narrow pointed leaves angle out from the stem,
> one to the left at mid height and one to the right lower down, their upper surfaces medium green and their
> undersides medium-dark green.

**Bush (berry bush)**
> A small berry bush sits upright, centred. Its body is a low rounded dome of dense foliage, wider than it is
> tall, built from overlapping clusters of small rounded leaves in medium green, with medium-dark green in the
> shaded hollows between clusters and pale yellow-green on the leaves that catch the light. Small round berries
> in soft brick red sit scattered across the dome, a few of them clustered near the upper left and one or two
> near the lower right, each berry with a single dot of warm golden yellow highlight. Short woody stems in dark
> green show at the base of the dome.

**Tree (round fruit tree)**
> A small round fruit tree stands upright, centred. Its trunk is a straight narrow column of dark green rising
> from the base, splitting into two short branches near the top. Above it the canopy is one full round mass of
> foliage, broader than the trunk is tall, built from clustered rounded leaves in medium green, with medium-dark
> green along the lower and right edges of the mass and pale yellow-green across its upper left. A few round
> fruit in soft brick red hang within the canopy, two near the upper left and one lower right, each with a small
> dot of warm golden yellow highlight.

### Stage clauses

Append the clause for the stage. These replace nothing in the species block except where stated.

| Stage | Clause |
|---|---|
| `wild` (bush, tree only) | "This one is untended and straggly: the foliage is sparse and uneven, thinner on one side, with gaps showing through and no fruit or berries at all. Its colours are the duller medium-dark green rather than the bright growth." **Also drop every berry/fruit sentence from the species block.** |
| `seedling` | "This one is a very young shoot, only a few leaves tall: a short stem with two or three small leaves and nothing more — no bloom, no berries and no fruit." **Also drop the bloom, berry and fruit sentences from the species block.** |
| `young` | "This one is half grown: the same plant at a smaller size, its foliage mass noticeably lower and narrower, carrying only one or two berries and a single small bloom." **Reduce the bloom/berry/fruit counts in the species block to one or two.** |
| `mature` | "This one is fully grown, at its broadest and fullest, carrying its blooms and fruit at full count." |

### Tier clauses

**Panel tier** (the hero — fills the grid, maximum detail):
> The view is front-facing and three-quarter, framing the whole plant from its base to its highest leaf. It is
> centred and fills almost the whole frame edge to edge, as large as it can be while staying complete.

**Map tier** (the simplified read — narrow base, bottom-anchored):
> The view is front-facing, framing the whole plant from its base to its highest leaf. It is centred and fills
> the full height of the frame, but its base is narrow and occupies only the middle portion of the width, so the
> plant reads as one bold simple silhouette with its widest point above its base. Shapes are simplified into
> solid masses with little fine detail.

### Closing block — every caption, verbatim, last

> The whole plant is visible with a clear margin on every side and nothing cut off. The background is
> transparent. A dark green outline surrounds the plant, with hard-edged flat shading and the light coming from
> the upper left, and the colours are limited to dark green, medium-dark green, medium green, pale yellow-green,
> dusty rose-pink, pale pink, warm golden yellow and soft brick red.

## Idle animation — propose only, do not render

The job doc wants idle loops for the three **mature panel** forms, 3–4 frames, and wants the motion *proposed*
rather than assumed. Do **not** generate animation frames: re-rendering a frame from the model will not hold the
silhouette still. Instead, in the final report propose 2–3 options achievable as parametric transforms of the
single chosen mature panel sprite (for example: a 1–2 px horizontal shear sway on the upper rows; a one-pixel
vertical bob; a highlight-row shimmer that cycles `foliageLight` pixels). The user picks, and a later job
implements it in code.

## Deliverables

All new files under `tools/garden/sprite-lab/`. **Do not edit anything in `apps/`, `src/`, or `docs/`.**

1. `render.py` (or `.mjs`) — the driver. Talks to ComfyUI's HTTP API at `http://127.0.0.1:8188`
   (`POST /prompt`, poll `GET /history/<id>`), loads the model once, runs all 20 jobs, writes PNGs.
   Captions come from a data file, not hardcoded in the driver.
2. `captions.json` — the 20 assembled captions with their job metadata (asset, stage, tier, seed, word count).
3. `out/<asset>-<stage>-<tier>/v<n>.png` — the 160 raw 64×64 RGBA PNGs, named by variant index so a pick maps
   back to a seed.
4. `index.html` + sibling `.js` data file — the picker page (see below).
5. `NOTES.md` — timings, anything that failed, and the three answers the job doc asks for (tree canvas height,
   zoom snapping, idle-motion options).

## Picker page — requirements

Follow `tools/garden/island-planner/` exactly as a pattern: **one standalone HTML file with inline CSS, sibling
classic `<script src="...">` data files, opens by double-clicking from disk, no server, no build step.**

Three constraints that will break it if ignored, because the page runs on `file://`:
- **No ES modules** (`<script type="module">` is blocked by CORS on `file://`). Classic scripts only.
- **No `fetch()` and no `XMLHttpRequest`** for the variant data — also CORS-blocked. The data file must be a
  `.js` that assigns a global, exactly as `topics.js` does for the island planner.
- `<img src="out/...png">` **does** work from disk. Load the PNGs that way.

What it must show, per the job doc's acceptance criteria:
- Every asset (10), with its 8 panel variants and 8 map variants side by side, selectable by eye.
- **Panel art at its real display size**: the chosen integer scale, nearest-neighbour. 64×64 at 4× = 256×256.
  Use `image-rendering: pixelated` — without it the browser smooths it and the judgement is invalid.
- **Map art at BOTH map scales**, so the user can judge one sprite at the two surfaces that matter:
  - **phone, 38 px hex** — hex is 38 px wide, so the 64 px sprite renders 30 px wide (64 × 38/48)
  - **1080p, 103 px hex** — hex is 103 px wide, so the 64 px sprite renders 82 px wide (64 × 103/48)
  Draw each against a hex of that exact size in the `meadow` soil colour `#8a5a34`, so legibility is judged in
  context rather than on white. A plain CSS-clipped hexagon is fine; this page does not need to import `art.ts`.
- A way to record the pick per asset per tier (the variant index and its seed) and export it as JSON — follow
  the island planner's export pattern, including its clipboard-blocked fallback of showing the text in a
  `<textarea>`.
- Stages for one species shown in a row in stage order, so stage-to-stage consistency is judgeable at a glance.
  This is the single hardest thing about the job and the main reason the page exists.

## Verification before reporting

- All 160 PNGs exist, are 64×64, have a real alpha channel, and contain **only** the 8 locked colours plus
  transparent. Assert this in the driver and report any file that fails.
- The picker page opens from `file://` with no console errors and every image resolves.
- Screenshot the picker page with Playwright and look at it. Iterate until the three scale comparisons are
  genuinely readable. Don't commit screenshots.
- One commit on `feature/garden-art`. Do not touch other branches.

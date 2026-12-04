# Job GA1 — pack JBQ Garden sprite art into atlases

**Scope: JBQ Garden only.** Do not touch any other app's assets, loaders or config.

## Why

The production Pages site (https://osomoore.github.io/BrainRacer/) stopped loading: the user's IP was
denied by GitHub's per-IP request rate limit. **Bytes are not the problem** — all of
`public/garden` is 4.0 MB. It is purely *request count*, and garden art is the overwhelming source:

1. The Workbox precache (`vite.config.ts`, `globPatterns: ['**/*']`) precaches every file in `dist`
   in one parallel burst: ~1,670 entries, of which `public/garden` is **1,252 (75%)**.
2. `GardenPlayScene.preload` loads plant art as individual `load.image` calls:
   **1,128 requests per garden session** (564 mature + 564 young). This fires even with `?nosw=1`.

**Goal: get `public/garden` from 1,252 files down to a few dozen.** Roughly 12-14 sheet pairs, so
~24-30 files. Expected result: precache ~1,670 → ~440 entries, garden session 1,128 → ~14 requests.

**This is an order-of-magnitude target, not a golf score.** Anything under ~80 files is a win; 1,000
is not. Do **not** merge themes or stages into fewer, larger sheets just to push the number lower —
the per-theme/per-stage split is deliberate, because a session should load only the sheets its
island actually uses. Prefer the grouping that loads least at runtime over the one with the fewest
files on disk. Keep sheets within 2048×2048 so the TV box's GPU is comfortable.

## Current state (verified on `origin/dev` @ 09b1ed3 — still re-read every file yourself)

`public/garden` = 1,252 files / 4.0 MB:

| what | files | note |
|---|---|---|
| `plants/<stage>/map/<axis>/<species>/v<1-4>.png` | 1,184 | 64×64, stages `young`+`mature` (592 each), `map` tier only |
| `ground/<theme>/<state>/v<1-4>.png` | 56 | 7 themes (6 + `yard`) × `wild`/`cleared` × 4 |
| `atlases/<theme>.{png,json}` | 12 | **already committed, loaded by nothing** |

Plant axis counts across both stages: the 6 themes at 176 each, `natural` 72, `fall` 40, `snow` 16.

Existing pieces you must build on, not replace:
- **`tools/garden/sprite-lab/packAtlases.mjs`** — the packer tool. Script `npm run garden:pack-atlases`.
  Test `apps/garden/packAtlases.test.ts` asserts byte-identical output across runs; keep that true.
  It emits Phaser **JSON-Hash** (`{frames:{...},meta:{...}}`), 69px cells (64 + 2×1 extrusion + 2
  padding), and groups by theme with `TREE_AXES` injected into every theme sheet.
- **`frameKey()` hardcodes the string literal `mature`**, and the default input is
  `public/garden/plants/mature/map`. This is why only mature sheets exist. Parameterize it.
- Mature frame keys (`garden/plant/mature/map/meadow/tiger-lily/v1`) already match
  `plantArtKey()` exactly. **Reuse the existing key scheme** — do not invent a new one.

## What to do

### 1. Extend the packer tool (do the work in the tool, not by hand)

Make stage a parameter so the packer emits sheets for **both** `young` and `mature`, and extend it to
also pack `public/garden/ground/**`. Keep the tree-axis duplication per theme — it is a few dozen
64px frames and it makes each sheet self-sufficient, so one request serves a theme.

Target ~12-14 sheets, named so stage/theme are unambiguous. Ground may ride in the theme sheets or
get its own; your call, but justify it in the commit message.

Everything that generates or reshapes image data goes in this tool. Do not hand-assemble sheets and
do not write one-off scripts that bypass it.

### 2. Move the masters out of `public/`

`git mv public/garden/plants images/garden/plants` and `git mv public/garden/ground
images/garden/ground`, mirroring the existing `images/scenes/` convention (tracked masters outside
`public/`, which Vite copies verbatim into `dist`).

Point the packer's input at the new `images/garden/**` location, run it, and commit the generated
sheets into `public/garden/atlases/`. **Committing generated art is the established convention here**
— `public/audio` and `public/art/workshop` are both generated offline and committed. Do **not** wire
the packer into `scripts/build-assets.ts`; that file is shared with Brain Racer and is out of scope.

Delete the 6 superseded committed atlases.

**This step is what actually fixes the rate limit.** Workbox builds its manifest by scanning `dist`,
not by observing what the game requests, so while any loose sprite sits under `public/` it stays in
the precache no matter how good the loader is. A perfect loader rewire with the PNGs still in
`public/` leaves the bug fully intact.

### 3. Rewire the garden runtime

Convert **every** loose-PNG load site in `apps/garden` to atlas loads. Known ones, all to be
re-verified against current files:

- `GardenPlayScene.preload` — the `for (const art of [...MATURE_PLANT_ART, ...YOUNG_PLANT_ART])`
  `load.image` loop becomes `load.atlas` per needed sheet. **Load only the sheets a session needs**:
  if an island's regions use three themes, load those, not all of them.
- `plantAssets.ts` — keep `plantArtKey()`. `plantArtUrl()` and the `url` fields on
  `MATURE_PLANT_ART` / `YOUNG_PLANT_ART` become sheet identity rather than per-file URLs; reshape or
  remove as the loader requires.
- `groundAssets.ts` — same treatment for `groundArtUrl()`.
- `phaserMap.ts` and `gardenVista.ts` — find every texture read.

**Two traps that fail silently. Both produce a running game that looks wrong rather than an error —
check them explicitly.**

1. **`resolvePlantArtKey()`** probes `textures.exists(key)` for its `v<n>` → `v1` fallback. A frame
   inside an atlas is not a texture, so `exists()` returns false for every frame and **every plant
   silently falls back to procedural art**. The check must query the frame
   (`textures.getFrame(sheet, frame)` or equivalent).
2. **`drawGroundAsset()`** in `groundAssets.ts` does
   `ctx.drawImage(source, GROUND_SOURCE_CROP.x, y, 48, 32, ...)` plus `getImageData` pixel work. With
   an atlas, `source` is the whole sheet, so those fixed crop coordinates **sample the wrong region**.
   The crop must be offset by the frame's position in the sheet.

### 4. Update what asserts the old shape

`apps/garden/plantAssets.test.ts` and `apps/garden/groundAssets.test.ts` assert literal
`/garden/plants/...` and `/garden/ground/...` URLs. Also
`scripts/importGardenPlantAssets.py` (its write destination), `tools/garden/sprite-lab/README.md`
(drop the "generated atlases are packaged for future adoption" note), and
`docs/GARDEN_THEME_ART_HANDOFF.md` / `docs/GARDEN_ART_JOBS.md` if they document the loose-PNG path.

## Done criteria

- `npm run typecheck && npm test` pass, including the packer determinism test.
- `npm run garden:pack-atlases` is reproducible: running it twice leaves the tree clean.
- `git ls-files public/garden | wc -l` is **a few dozen** (from 1,252) — ~24-30 expected, under ~80
  acceptable. If your grouping lands higher than that, say why in the report rather than collapsing
  sheets to hit a number.
- `npm run build`, then `dist/garden/plants` and `dist/garden/ground` **do not exist**, and the total
  `dist` file count is ~440 (from ~1,670). Report the exact before/after numbers.
- In-game check at both plant stages and on wild + cleared ground, with the Network panel open:
  **zero** `/garden/plants/` or `/garden/ground/` requests, ~14 atlas requests, and plants and ground
  render as imported art — **not** the procedural fallback. This is the check that catches both traps.
- Screenshot recipe (do **not** click through the Phaser canvas): seed `localStorage` `hub.profiles`
  and `jbq.garden.players.v1`, then
  `window.__gardenGame.scene.start('GardenPlay', {profile})`. Set `plant.state` to `'young'` then
  `'mature'`, `enabled:[10,20,30]`, `scene.map.zoom(1.8)`. Playwright with Edge
  (`channel:'msedge'`). Preload wait should drop from ~8 s to ~1 s.

## Out of scope — do not do these

- **No `vite.config.ts` changes.** Getting the masters out of `public/` is sufficient; the service
  worker stays exactly as it is. No `runtimeCaching`, no `globIgnores`, no strategy change.
- No `scripts/build-assets.ts` change (shared with Brain Racer).
- Nothing touching `scenes`, `audio`, or `art/workshop`.
- No re-rendering, re-picking or re-prompting of art. No ComfyUI.
- Do not change `GARDEN_PLANT_SPECIES` in `plantAssets.ts` — it would orphan stored variety strings
  in player saves.
- Do not add tests, tools, docs or refactors beyond what is listed above.

## Flagged — report, do not act

**56 plant files are unreachable art.** `plantArtAxis()` can only return a theme or `'natural'`, so
the `fall` (40) and `snow` (16) axis files cannot be requested by any code path, yet the packer
injects those axes into every sheet. Pack them as-is and **say so in your final report** — the art
track may intend to wire those axes up, so deleting them is the user's call, not yours.

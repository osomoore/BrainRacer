# Garden themed mature plant art handoff

## Delivered

- Added mature-stage rendered plant art to the JBQ Garden for the 30 regions. Six shared Garden themes are used, with four candidates rendered for each flowering species/theme combination. Species/theme color is authoritative; the legacy selectable seed color remains gameplay data and does not recolor these mature illustrations.
- Covered 10 flower species, 10 shrubs, and 11 trees (31 species total). Trees reuse seasonal/natural variants where colorways do not make sense; fall and snow variants are used where available.
- Added 186 map sprites at 64×64, including per-theme selections. Generated images are RGBA pixel art. **Superseded:** this run also shipped 186 side-panel PNGs at 256×256, but all 186 were verified to be exact 4× nearest-neighbour upscales of the map sprites, so they were removed and the panel now upscales the 64×64 master at runtime. There is one master per sprite, not two.
- Wired mature art into the tile and side-panel slots. Map art uses normal scale; the side panel scales the larger asset to the available space. Non-mature growth stages and unsupported legacy species continue to use the existing procedural rendering. Mature wilt uses a red overlay on the map; the panel falls back to procedural rendering for wilt.
- Species allocation cycles through the complete catalog across region IDs, with seed-based offset/shuffle. Old saved species outside the roster remain supported by the procedural fallback.

## Render gallery and files

The gallery and render records are in [theme-render/index.html](../tools/garden/sprite-lab/theme-render/index.html). It contains the candidate collections, selected v1 images, and manifests. The plant masters are under `images/garden/plants/` and runtime atlases are under `public/garden/atlases/`; the loader and import helper are `apps/garden/plantAssets.ts` and `scripts/importGardenPlantAssets.py`.

## Verification

- `npm run typecheck` passed after integration.
- Asset inventory check passed: 186 map files and 186 panel files; dimensions were 64×64 and 256×256 respectively, and panel downscales matched map sprites exactly.
- Manual browser preview showed map and mature side-panel art; the asset URL returned HTTP 200 and the browser console had no errors.
- `npm run typecheck` passed; `npm test` passed (245 files, 2,025 tests).
- `npm run e2e` built the production app successfully but exited with failure. The runner printed repeated `import.meta.env.MODE` errors from `apps/workshop/platform/target.ts`; a focused `jbqGarden.spec.ts` run reached its first test and timed out at 2 minutes. No e2e pass is claimed.

## Implementation notes

The render batch was 148 jobs / 592 candidate images: 22 flowering species × 6 themes × 4 candidates (528), plus 16 tree seasonal/natural jobs × 4 (64). The gallery marks the selected set as v1. Three GPT-6 Luna subagents performed bounded read-only architecture review and isolated asset/runtime implementation work; their changes were reviewed and consolidated into this branch.




# Garden sprite renderer

Run `python render.py` for AJ1 stage assets; run `python render_theme_catalog.py` for mature species by Garden theme.
`render_catalog.py` builds/runs the earlier catalog, and `select_theme_art.py` copies chosen theme variants into the game asset tree.
The scripts use the local ComfyUI API at `http://127.0.0.1:8188`; start ComfyUI before rendering.
`RENDER_SPEC.md` records AJ1 prompts, fixed palette, settings and seed formula.
`PROMPT_EXPERIMENTS.md` records exploratory prompts and palette inputs.
`captions.json` and `theme-render/jobs.json` contain render captions and per-job seeds/settings.
`theme-render/manifest.json` records generated outputs; `theme-render/selected_manifest.json` records chosen variants.
The `gallery/` folder contains earlier catalog previews, and `theme-render/` contains theme render previews.
Keep mature-stage palettes from `theme-render/jobs.json` aligned when defining prompts for a young-stage rerun.

## AJ3 young-stage candidates

With ComfyUI running and RD Flow 64 loaded, run:

```powershell
python tools/garden/sprite-lab/render_young_catalog.py --pilot
python tools/garden/sprite-lab/render_young_catalog.py
python tools/garden/sprite-lab/check_young_art.py
```

The optional pilot renders one flower, shrub and tree. The full run resumes from
`theme-render-young/manifest.json` and skips recorded complete batches. Each batch
uses the corresponding mature seed, the recorded theme or season color wording,
and RD Flow 64's generated palette, as in the mature run. Candidate seeds are
the batch seed plus the zero-based index. Each native image is placed on the
same transparent 64×64 canvas with nearest-neighbor sampling and a ground
anchor derived from the mature sprite. The manifest records the source and
final alpha bounds, with occupancy measured as final alpha height divided by 64.

Open `theme-render-young/progress.html` during the run and
`theme-render-young/index.html` to review or export four picks per combination.
The alpha and silhouette audit is in `theme-render-young/audit.html`. Use
`render_young_catalog.py --gallery-only` to regenerate both pages from the
manifest. To resolve a downloaded selection into a manifest for the next art
job, run `select_theme_art.py --young-picks PATH_TO_YOUNG_PICKS_JSON`.

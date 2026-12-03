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

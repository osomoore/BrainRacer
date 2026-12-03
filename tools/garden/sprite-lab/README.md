# Garden sprite renderer

## Rendering

Run `python render.py` for AJ1 stage assets; run `python render_theme_catalog.py` for mature species by Garden theme.
`render_catalog.py` builds/runs the earlier catalog, and `select_theme_art.py` copies chosen theme variants into the game asset tree.
The scripts use the local ComfyUI API at `http://127.0.0.1:8188`; start ComfyUI before rendering.

## Records

`RENDER_SPEC.md` records AJ1 prompts, fixed palette, settings and seed formula. Note its 120-200 word
caption rule is superseded by `PROMPT_EXPERIMENTS.md`, which found short captions that name the species
work better; its generic stage clauses also leak berry/bloom wording onto species that have neither.
`PROMPT_EXPERIMENTS.md` records exploratory prompts and palette inputs, and is the empirical reference.
`captions.json` and `theme-render/jobs.json` contain render captions and per-job seeds/settings.
`theme-render/manifest.json` records generated outputs; `theme-render/selected_manifest.json` records chosen variants.
The `gallery/` folder contains earlier catalog previews, and `theme-render/` contains theme render previews.
Keep mature-stage palettes and seeds from `theme-render/jobs.json` aligned when defining prompts for a
young-stage rerun: reusing them is what keeps colour continuous across growth stages.

## Packing atlases

Run `npm run garden:pack-atlases` to build one Phaser JSON + PNG atlas per theme from `public/garden/plants/mature/map/`.
Masters are transparent 64x64 RGBA PNGs in `<axis>/<species>/vN.png`; natural, fall, and snow tree frames appear in each theme atlas.
Runtime currently loads loose PNGs; generated atlases are packaged for future adoption.

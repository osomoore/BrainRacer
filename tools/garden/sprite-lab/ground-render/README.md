# Garden ground material pilot

Open `index.html` directly in a browser. Each available candidate is shown at 38 and 103 CSS pixels wide, using the center 48 x 32 pixels of the 64 x 64 render and the game's projected hex mask. Pick up to four candidates per state and add rerun requests; choices remain in this browser's local storage. Export the review JSON to share it. All candidates start unranked. Missing themes are placeholders.

`render.py` defaults to the rocky pilot (eight wild and eight cleared), checks that the ComfyUI queue is empty before it starts, then submits four batches of four. It resumes completed batches without replacing them. `jobs.json` contains all seven themes' proposed captions; `manifest.json` records seeds and prompt IDs for completed batches. The other themes require explicit `--theme` after pilot review, and the GPU queue is shared.

The material fills an opaque 64 x 64 image, because transparent background would produce holes beneath the plant layer. The hex mask adds binary transparency at presentation time. The plant caption's color-driven method, empty palette input, dark outlines and hard-edged shading are retained. Light is specified as upper left consistently; this is a choice, not a measurement inferred from the plants.

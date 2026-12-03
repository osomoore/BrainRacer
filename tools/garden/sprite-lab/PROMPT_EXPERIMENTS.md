# RD Flow 64 prompt experiments

Rendered in ComfyUI on 2026-12-03 with RD Flow 64, 64x64 RGBA, 16 steps, guidance 4, scale 1, batch size 4. The exact short prompts and expanded captions below were sent directly to the renderer. No palette means an empty palette input.

## Results

| Files | Caption | Palette | Result |
|---|---|---|---|
| `experiments/tree_short-v*.png` | `a cherry tree with cherries, full and healthy` | None | Trees are generally recognizable, but some variants turn the fruit blue. Too little color guidance for this species. |
| `experiments/tree_concrete-v*.png` | `A healthy cherry tree, shown whole and centered. A short brown trunk branches into a broad rounded canopy of dense green leaves. Many small bright red cherries are clearly visible among the leaves. Front view, bold readable shapes, clean dark outline, crisp limited-color pixel art, transparent background.` | None | Strong shape and detail. The explicit red fruit and brown trunk resolve the color ambiguity. |
| `experiments/tulip_short-v*.png` | `a tulip plant with multiple buds and leaves` | None | Clear, attractive tulips. Short natural prompts can work well; no need to force the old 120–200 word format for every asset. |
| `experiments/tree_red_short-v*.png` | `A full, healthy cherry tree with a broad green canopy and many bright red cherries. A sturdy brown trunk branches beneath the leaves.` | None | Best balance: four consistent, detailed trees close to the supplied reference. Recommended starting caption. |
| `experiments/tree_red_detail-v*.png` | `One cherry tree, centered and shown whole. Dense clusters of bright and dark green leaves form a broad rounded canopy. Small vivid red cherries are scattered throughout the canopy. A warm brown trunk splits into visible branches. Crisp dark outlines, bright natural colors, transparent background.` | None | Also consistently strong. Slightly denser, rounder canopies than the shorter caption. |
| `experiments/tree_locked_palette-v*.png` | Same as `tree_red_short` | `#2f6b33,#3f8540,#4f9a4f,#7cc45f,#5a3825,#8b5a38,#d6534a,#e2667a,#f0d35a` | Good quality retained with a locked palette. Brown trunk is now representable. This is a promising palette direction; validate it against the real regional recoloring step before adopting it. |

## What hurt the first pass

- The general eight-color palette had only greens, pinks, yellow and red. It had no brown for tree bark, and the pink flower colors were being applied across plant types.
- Captions over-specified framing, margins, outline, lighting and pixel treatment. That crowded out the species-defining parts and made the subjects too small/simple.
- Stage clauses contradicted species: the daisy's young/mature descriptions mentioned berries or fruit; the tree and shrub clauses mixed bloom language. Instructions like these can lead to missing or invented features.
- Negative instructions such as “no fruit” were embedded in the descriptive caption. Prefer a direct positive description of the intended stage.

## Recommendation

Use a short natural caption that names the species, key silhouette, distinctive parts and their colors. Keep it to roughly one to three sentences unless an asset needs more guidance. Use transparent background and scale 1. Start without a palette while choosing shape; then add an asset-family palette that includes the required bark, foliage and fruit/petal colors. Avoid one flower-specific palette for shrubs and trees. Keep captions for each species and stage semantically consistent, with no fruit/bloom details that do not belong.

These are renderer experiments only. They have not been imported into the game or tested through regional recoloring.

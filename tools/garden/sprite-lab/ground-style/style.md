# Measured garden plant style

Generated from the mature map PNGs by `extract_style.py`. Palette comparison is unavailable: the current `theme-render/jobs.json` stores caption prose but no literal palette field. The requested mature panel tier is absent. Exact colors and counts are in `style.json`.

Inputs: 592 map PNGs in `fall, hills, meadow, natural, rocky, sandy, snow, wetland, woodland`; panel PNGs: 0; jobs records: 148.

## Measurement rules

- Color counts pool all nontransparent RGB pixels per theme, sorted by frequency. Alpha is measured independently.
- Boundary pixels are opaque pixels with at least one transparent/out-of-image 4-neighbor. The most frequent boundary RGB is the outline candidate; its share and the number of boundary colors show whether it varies.
- Shading steps are distinct rounded linear Rec.709 luminance values by coarse hue family; JSON reports the maximum per sprite, avoiding a false claim that unrelated plant species share a single ramp.
- Dither detection flags an exact two-color checkerboard in fully opaque 2×2 blocks. Hit rate is flagged blocks / eligible blocks; hit positions are binned into a normalized 3×3 sprite grid. This conservative rule does not count looser texture patterns.
- Light direction is the vector from the centroid of very dark opaque pixels (luminance ≤0.13) to very light opaque pixels (≥0.70), excluding the dominant boundary color. If either class is absent, within-sprite 10th/90th percentile cutoffs are used. Direction counts are descriptive, not a claim that each silhouette supports lighting inference.
- jobs.json has no structured palette values, so palette overlap and off-palette counts are `null` rather than guessed from color words in captions.

## meadow

88 sprites use 4223 distinct opaque RGB colors. Palette membership cannot be measured from the current jobs file (no literal palette list).
The dominant outer-boundary color is **#23491d** (0.5% of boundary pixels); 3004 boundary colors occur, so outline pixels vary. This describes boundary-pixel dominance, not a semantic classifier.
Alpha is strictly 0 or 255; partial-alpha pixel count: 0.
Maximum per-sprite luminance steps by hue family: blue 15, cyan 11, green 20, magenta 10, neutral 10, orange 11, purple 8, red 18, yellow 12.
Exact checkerboard detection: 2,090/121,428 eligible 2×2 blocks (1.7212%); 88/88 sprites have at least one hit. 3×3 location bins: top-center 313, top-left 86, middle-left 223, middle-center 479, bottom-left 154, bottom-center 417, bottom-right 150, top-right 66, middle-right 202.
Light-vector directions (light centroid relative to dark centroid): left 6, up 72, down 5, right 5; dominant: up.
Contradictions to the G1 assumptions: jobs.json does not encode an eight-color locked palette, so that premise cannot be checked against the declared render inputs; actual pixel palette adherence also cannot be quantified. Hard/no-AA edges are checked by alpha: supported by binary alpha (this does not exclude opaque off-palette edge colors). Dark outline premise: no single boundary color reaches 50%. Light direction is summarized by the measured centroid counts above, not assumed uniform.

## wetland

88 sprites use 3031 distinct opaque RGB colors. Palette membership cannot be measured from the current jobs file (no literal palette list).
The dominant outer-boundary color is **#2d6048** (0.6% of boundary pixels); 2330 boundary colors occur, so outline pixels vary. This describes boundary-pixel dominance, not a semantic classifier.
Alpha is strictly 0 or 255; partial-alpha pixel count: 0.
Maximum per-sprite luminance steps by hue family: blue 11, cyan 18, green 20, magenta 3, neutral 11, orange 12, purple 5, red 12, yellow 12.
Exact checkerboard detection: 1,796/112,099 eligible 2×2 blocks (1.6022%); 87/88 sprites have at least one hit. 3×3 location bins: top-center 212, top-right 47, middle-right 171, middle-center 464, bottom-center 446, bottom-right 110, top-left 47, middle-left 187, bottom-left 112.
Light-vector directions (light centroid relative to dark centroid): up 82, right 3, left 3; dominant: up.
Contradictions to the G1 assumptions: jobs.json does not encode an eight-color locked palette, so that premise cannot be checked against the declared render inputs; actual pixel palette adherence also cannot be quantified. Hard/no-AA edges are checked by alpha: supported by binary alpha (this does not exclude opaque off-palette edge colors). Dark outline premise: no single boundary color reaches 50%. Light direction is summarized by the measured centroid counts above, not assumed uniform.

## hills

88 sprites use 1867 distinct opaque RGB colors. Palette membership cannot be measured from the current jobs file (no literal palette list).
The dominant outer-boundary color is **#454722** (0.8% of boundary pixels); 1573 boundary colors occur, so outline pixels vary. This describes boundary-pixel dominance, not a semantic classifier.
Alpha is strictly 0 or 255; partial-alpha pixel count: 0.
Maximum per-sprite luminance steps by hue family: blue 6, cyan 7, green 4, magenta 4, neutral 6, orange 22, purple 1, red 5, yellow 15.
Exact checkerboard detection: 1,948/109,857 eligible 2×2 blocks (1.7732%); 88/88 sprites have at least one hit. 3×3 location bins: top-center 286, top-right 62, top-left 110, middle-center 507, middle-left 261, middle-right 224, bottom-center 360, bottom-left 65, bottom-right 73.
Light-vector directions (light centroid relative to dark centroid): down 5, up 83; dominant: up.
Contradictions to the G1 assumptions: jobs.json does not encode an eight-color locked palette, so that premise cannot be checked against the declared render inputs; actual pixel palette adherence also cannot be quantified. Hard/no-AA edges are checked by alpha: supported by binary alpha (this does not exclude opaque off-palette edge colors). Dark outline premise: no single boundary color reaches 50%. Light direction is summarized by the measured centroid counts above, not assumed uniform.

## woodland

88 sprites use 2866 distinct opaque RGB colors. Palette membership cannot be measured from the current jobs file (no literal palette list).
The dominant outer-boundary color is **#091d13** (1.1% of boundary pixels); 1937 boundary colors occur, so outline pixels vary. This describes boundary-pixel dominance, not a semantic classifier.
Alpha is strictly 0 or 255; partial-alpha pixel count: 0.
Maximum per-sprite luminance steps by hue family: blue 9, cyan 2, green 8, magenta 9, neutral 13, orange 17, purple 10, red 13, yellow 7.
Exact checkerboard detection: 2,031/119,582 eligible 2×2 blocks (1.6984%); 88/88 sprites have at least one hit. 3×3 location bins: top-center 362, middle-left 275, middle-center 527, bottom-center 306, top-left 86, top-right 91, middle-right 224, bottom-right 66, bottom-left 94.
Light-vector directions (light centroid relative to dark centroid): up 69, down 1, left 11, right 7; dominant: up.
Contradictions to the G1 assumptions: jobs.json does not encode an eight-color locked palette, so that premise cannot be checked against the declared render inputs; actual pixel palette adherence also cannot be quantified. Hard/no-AA edges are checked by alpha: supported by binary alpha (this does not exclude opaque off-palette edge colors). Dark outline premise: no single boundary color reaches 50%. Light direction is summarized by the measured centroid counts above, not assumed uniform.

## rocky

88 sprites use 2507 distinct opaque RGB colors. Palette membership cannot be measured from the current jobs file (no literal palette list).
The dominant outer-boundary color is **#324133** (0.9% of boundary pixels); 1815 boundary colors occur, so outline pixels vary. This describes boundary-pixel dominance, not a semantic classifier.
Alpha is strictly 0 or 255; partial-alpha pixel count: 0.
Maximum per-sprite luminance steps by hue family: blue 10, cyan 7, green 11, magenta 5, neutral 16, orange 13, purple 6, red 16, yellow 4.
Exact checkerboard detection: 2,554/121,951 eligible 2×2 blocks (2.0943%); 88/88 sprites have at least one hit. 3×3 location bins: top-center 328, top-left 97, top-right 76, middle-right 334, middle-left 324, middle-center 604, bottom-center 516, bottom-right 150, bottom-left 125.
Light-vector directions (light centroid relative to dark centroid): down 1, up 83, left 4; dominant: up.
Contradictions to the G1 assumptions: jobs.json does not encode an eight-color locked palette, so that premise cannot be checked against the declared render inputs; actual pixel palette adherence also cannot be quantified. Hard/no-AA edges are checked by alpha: supported by binary alpha (this does not exclude opaque off-palette edge colors). Dark outline premise: no single boundary color reaches 50%. Light direction is summarized by the measured centroid counts above, not assumed uniform.

## sandy

88 sprites use 2683 distinct opaque RGB colors. Palette membership cannot be measured from the current jobs file (no literal palette list).
The dominant outer-boundary color is **#7a6e3f** (0.5% of boundary pixels); 2112 boundary colors occur, so outline pixels vary. This describes boundary-pixel dominance, not a semantic classifier.
Alpha is strictly 0 or 255; partial-alpha pixel count: 0.
Maximum per-sprite luminance steps by hue family: blue 6, cyan 3, green 2, magenta 6, neutral 5, orange 25, purple 1, red 12, yellow 14.
Exact checkerboard detection: 1,895/113,757 eligible 2×2 blocks (1.6658%); 87/88 sprites have at least one hit. 3×3 location bins: top-right 72, top-center 287, top-left 64, bottom-center 372, bottom-right 53, middle-center 553, middle-right 225, middle-left 216, bottom-left 53.
Light-vector directions (light centroid relative to dark centroid): up 72, down 7, left 3, right 6; dominant: up.
Contradictions to the G1 assumptions: jobs.json does not encode an eight-color locked palette, so that premise cannot be checked against the declared render inputs; actual pixel palette adherence also cannot be quantified. Hard/no-AA edges are checked by alpha: supported by binary alpha (this does not exclude opaque off-palette edge colors). Dark outline premise: no single boundary color reaches 50%. Light direction is summarized by the measured centroid counts above, not assumed uniform.

## fall

20 sprites use 545 distinct opaque RGB colors. Palette membership cannot be measured from the current jobs file (no literal palette list).
The dominant outer-boundary color is **#0f0200** (1.7% of boundary pixels); 436 boundary colors occur, so outline pixels vary. This describes boundary-pixel dominance, not a semantic classifier.
Alpha is strictly 0 or 255; partial-alpha pixel count: 0.
Maximum per-sprite luminance steps by hue family: green 9, neutral 16, orange 20, red 9, yellow 24.
Exact checkerboard detection: 342/26,486 eligible 2×2 blocks (1.2913%); 20/20 sprites have at least one hit. 3×3 location bins: top-center 103, top-right 27, middle-right 40, top-left 22, middle-left 50, middle-center 75, bottom-center 23, bottom-left 1, bottom-right 1.
Light-vector directions (light centroid relative to dark centroid): down 4, up 16; dominant: up.
Contradictions to the G1 assumptions: jobs.json does not encode an eight-color locked palette, so that premise cannot be checked against the declared render inputs; actual pixel palette adherence also cannot be quantified. Hard/no-AA edges are checked by alpha: supported by binary alpha (this does not exclude opaque off-palette edge colors). Dark outline premise: no single boundary color reaches 50%. Light direction is summarized by the measured centroid counts above, not assumed uniform.

## natural

36 sprites use 590 distinct opaque RGB colors. Palette membership cannot be measured from the current jobs file (no literal palette list).
The dominant outer-boundary color is **#030100** (3.9% of boundary pixels); 449 boundary colors occur, so outline pixels vary. This describes boundary-pixel dominance, not a semantic classifier.
Alpha is strictly 0 or 255; partial-alpha pixel count: 0.
Maximum per-sprite luminance steps by hue family: green 17, neutral 16, orange 7, red 1, yellow 5.
Exact checkerboard detection: 542/39,647 eligible 2×2 blocks (1.3671%); 36/36 sprites have at least one hit. 3×3 location bins: top-center 187, top-left 47, top-right 29, middle-center 139, middle-left 46, middle-right 35, bottom-center 57, bottom-right 1, bottom-left 1.
Light-vector directions (light centroid relative to dark centroid): up 28, down 8; dominant: up.
Contradictions to the G1 assumptions: jobs.json does not encode an eight-color locked palette, so that premise cannot be checked against the declared render inputs; actual pixel palette adherence also cannot be quantified. Hard/no-AA edges are checked by alpha: supported by binary alpha (this does not exclude opaque off-palette edge colors). Dark outline premise: no single boundary color reaches 50%. Light direction is summarized by the measured centroid counts above, not assumed uniform.

## snow

8 sprites use 170 distinct opaque RGB colors. Palette membership cannot be measured from the current jobs file (no literal palette list).
The dominant outer-boundary color is **#07221d** (5.1% of boundary pixels); 144 boundary colors occur, so outline pixels vary. This describes boundary-pixel dominance, not a semantic classifier.
Alpha is strictly 0 or 255; partial-alpha pixel count: 0.
Maximum per-sprite luminance steps by hue family: blue 4, cyan 14, green 15, neutral 3, yellow 1.
Exact checkerboard detection: 55/7,523 eligible 2×2 blocks (0.7311%); 8/8 sprites have at least one hit. 3×3 location bins: top-center 5, middle-center 23, bottom-center 17, top-right 2, middle-right 4, bottom-left 1, middle-left 3.
Light-vector directions (light centroid relative to dark centroid): down 6, up 2; dominant: down.
Contradictions to the G1 assumptions: jobs.json does not encode an eight-color locked palette, so that premise cannot be checked against the declared render inputs; actual pixel palette adherence also cannot be quantified. Hard/no-AA edges are checked by alpha: supported by binary alpha (this does not exclude opaque off-palette edge colors). Dark outline premise: no single boundary color reaches 50%. Light direction is summarized by the measured centroid counts above, not assumed uniform.

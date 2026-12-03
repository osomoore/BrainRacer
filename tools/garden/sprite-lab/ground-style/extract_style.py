#!/usr/bin/env python3
"""Measure the shipped mature garden sprites and generate a style report.

Uses Pillow only. Run from any directory: python extract_style.py
Palette comparison is reported as unavailable when jobs.json has no literal
palette field; caption prose is intentionally not treated as exact swatches.
"""
from __future__ import annotations

import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
MAP_ROOT = ROOT / "public/garden/plants/mature/map"
PANEL_ROOT = ROOT / "public/garden/plants/mature/panel"
JOBS = ROOT / "tools/garden/sprite-lab/theme-render/jobs.json"
OUT_JSON = HERE / "style.json"
OUT_MD = HERE / "style.md"
OUT_SHEET = HERE / "contact-sheet.png"
CORE_THEMES = ["meadow", "wetland", "hills", "woodland", "rocky", "sandy"]
TRANSPARENT = (0, 0, 0, 0)


def hex_rgb(h):
    h = h.strip().lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", h):
        return None
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def rgb_hex(rgb):
    return "#%02x%02x%02x" % rgb


def luminance(rgb):
    # Rec. 709 linear-light luminance.
    c = [v / 255 for v in rgb]
    c = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]


def hue_family(rgb):
    r, g, b = [v / 255 for v in rgb]
    mx, mn = max(r, g, b), min(r, g, b)
    d = mx - mn
    if d < .075:
        return "neutral"
    if mx == r:
        h = ((g - b) / d) % 6
    elif mx == g:
        h = (b - r) / d + 2
    else:
        h = (r - g) / d + 4
    deg = h * 60
    return ("red" if deg < 15 or deg >= 345 else "orange" if deg < 45 else
            "yellow" if deg < 70 else "green" if deg < 165 else
            "cyan" if deg < 200 else "blue" if deg < 255 else
            "purple" if deg < 290 else "magenta")


def find_palette(jobs, theme):
    """Accept only literal structured RGB/hex palette values in jobs records."""
    found = set()
    for job in jobs:
        if job.get("theme") not in (theme, "shared"):
            continue
        raw = job.get("palette")
        if isinstance(raw, str):
            for token in re.split(r"[,\s]+", raw):
                rgb = hex_rgb(token)
                if rgb:
                    found.add(rgb)
        elif isinstance(raw, list):
            for item in raw:
                if isinstance(item, str) and (rgb := hex_rgb(item)):
                    found.add(rgb)
    return found


def list_images(folder):
    return sorted(folder.rglob("*.png")) if folder.exists() else []


def sprite_measure(path, palette):
    im = Image.open(path).convert("RGBA")
    px = im.load()
    w, h = im.size
    counts = Counter()
    alpha_counts = Counter()
    opaque = set()
    boundary = Counter()
    coords_by_color = defaultdict(list)
    partial = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            alpha_counts[a] += 1
            if 0 < a < 255:
                partial += 1
            if a:
                c = (r, g, b)
                counts[c] += 1
                coords_by_color[c].append((x, y))
                opaque.add((x, y))
    for x, y in opaque:
        if any((nx, ny) not in opaque for nx, ny in ((x-1,y),(x+1,y),(x,y-1),(x,y+1))):
            boundary[px[x, y][:3]] += 1
    outline_color, outline_n = (boundary.most_common(1)[0] if boundary else (None, 0))
    total_boundary = sum(boundary.values())
    # Dither rule: exact A/B checkerboard in any opaque 2x2 cell. Hit rate is
    # checker cells divided by all 2x2 cells whose four pixels are opaque.
    eligible = checker = 0
    checker_centers = []
    for y in range(h - 1):
        for x in range(w - 1):
            block = [px[x,y][:3], px[x+1,y][:3], px[x,y+1][:3], px[x+1,y+1][:3]]
            if not all(px[xx,yy][3] == 255 for xx,yy in ((x,y),(x+1,y),(x,y+1),(x+1,y+1))):
                continue
            eligible += 1
            if block[0] == block[3] and block[1] == block[2] and block[0] != block[1]:
                checker += 1
                checker_centers.append((x + .5, y + .5))
    # Light vector: use opaque pixels excluding the measured outline colour.
    # Compare top/bottom luminance quartiles using pixel centroid displacement.
    shape = [(x,y,c) for c, pts in coords_by_color.items() if c != outline_color for x,y in pts]
    light = [(x,y) for x,y,c in shape if luminance(c) >= .70]
    dark = [(x,y) for x,y,c in shape if luminance(c) <= .13]
    # Fall back to within-sprite 90th/10th luminance percentiles.
    if not light or not dark:
        vals = sorted(luminance(c) for _x,_y,c in shape)
        if vals:
            lo, hi = vals[int((len(vals)-1)*.1)], vals[int((len(vals)-1)*.9)]
            light = [(x,y) for x,y,c in shape if luminance(c) >= hi]
            dark = [(x,y) for x,y,c in shape if luminance(c) <= lo]
    vec = None
    if light and dark:
        lx, ly = sum(p[0] for p in light)/len(light), sum(p[1] for p in light)/len(light)
        dx, dy = sum(p[0] for p in dark)/len(dark), sum(p[1] for p in dark)/len(dark)
        vx, vy = lx-dx, ly-dy
        mag = math.hypot(vx, vy)
        if mag:
            vec = {"dx": round(vx, 3), "dy": round(vy, 3), "distance_px": round(mag, 3),
                   "direction": "right" if abs(vx) > abs(vy) and vx > 0 else
                               "left" if abs(vx) > abs(vy) else "down" if vy > 0 else "up"}
    fam_steps = defaultdict(set)
    for c in counts:
        fam_steps[hue_family(c)].add(round(luminance(c) * 255))
    return {
        "path": path.as_posix(), "size": list(im.size), "colors": counts,
        "alpha_pixels": sum(alpha_counts.values()), "partial_alpha_pixels": partial,
        "alpha_strict_binary": partial == 0,
        "boundary": boundary, "outline_color": outline_color,
        "outline_dominant_share": outline_n / total_boundary if total_boundary else None,
        "outline_unique_colors": len(boundary), "palette": palette,
        "checker_eligible_blocks": eligible, "checker_hits": checker,
        "checker_rate": checker / eligible if eligible else 0,
        "checker_centers": checker_centers, "light_vector": vec,
        "hue_steps": {k: len(v) for k,v in fam_steps.items()},
    }


def aggregate_theme(theme, files, palette):
    per = [sprite_measure(p, palette) for p in files]
    colors = Counter()
    boundary = Counter()
    hue_step_max = defaultdict(int)
    partial = alpha_n = eligible = checker = 0
    vectors = Counter()
    hit_sprites = 0
    checker_regions = Counter()
    for row in per:
        colors.update(row["colors"])
        boundary.update(row["boundary"])
        partial += row["partial_alpha_pixels"]
        alpha_n += row["alpha_pixels"]
        eligible += row["checker_eligible_blocks"]
        checker += row["checker_hits"]
        for x, y in row["checker_centers"]:
            # 3x3 normalized location bins across sprite coordinates.
            imw, imh = row["size"]
            col = min(2, int((x / imw) * 3))
            r = min(2, int((y / imh) * 3))
            checker_regions[f"{'top' if r == 0 else 'middle' if r == 1 else 'bottom'}-{'left' if col == 0 else 'center' if col == 1 else 'right'}"] += 1
        if row["checker_hits"]:
            hit_sprites += 1
        if row["light_vector"]:
            vectors[row["light_vector"]["direction"]] += 1
        for fam, n in row["hue_steps"].items():
            hue_step_max[fam] = max(hue_step_max[fam], n)
    outline, out_n = boundary.most_common(1)[0] if boundary else (None, 0)
    out_total = sum(boundary.values())
    palette_colors = sorted(palette)
    off_palette = sorted(set(colors) - palette) if palette else []
    in_palette = sum(1 for c in colors if c in palette) if palette else None
    all_binary = partial == 0
    return {
        "theme": theme, "sprite_count": len(files), "palette_source": "theme-render/jobs.json",
        "palette_status": "literal palette available" if palette else "unavailable: jobs.json has no literal palette field",
        "palette_colors": [rgb_hex(c) for c in palette_colors],
        "color_count": len(colors),
        "colors_frequency_desc": [{"hex": rgb_hex(c), "pixels": n} for c,n in colors.most_common()],
        "palette_color_count_used": in_palette,
        "off_palette_color_count": len(off_palette) if palette else None,
        "off_palette_colors": [rgb_hex(c) for c in off_palette] if palette else None,
        "outline_color": rgb_hex(outline) if outline else None,
        "outline_dominant_share": round(out_n / out_total, 5) if out_total else None,
        "outline_varies": len(boundary) > 1,
        "outline_boundary_distinct_colors": len(boundary),
        "outline_boundary_frequency": [{"hex":rgb_hex(c),"pixels":n} for c,n in boundary.most_common()],
        "alpha": {"strictly_0_or_255": all_binary, "partial_alpha_pixels": partial,
                  "opaque_pixel_count": alpha_n},
        "shading_steps_by_hue_family_max_per_sprite": dict(sorted(hue_step_max.items())),
        "dithering": {"rule": "exact two-colour checkerboard in opaque 2x2 blocks; hit rate = hits / eligible opaque blocks",
                      "eligible_blocks": eligible, "checker_hits": checker,
                      "hit_rate": round(checker / eligible, 7) if eligible else 0,
                      "hit_location_3x3": dict(checker_regions),
                      "sprites_with_any_hits": hit_sprites,
                      "hit_sprite_rate": round(hit_sprites / len(files), 5) if files else 0},
        "light_direction": {"method": "centroid of pixels with linear luminance >=0.70 minus centroid <=0.13, excluding dominant boundary color; percentile fallback if either set is empty",
                            "sprite_direction_counts": dict(vectors),
                            "dominant_direction": vectors.most_common(1)[0][0] if vectors else None,
                            "sprites_with_measurable_vector": sum(vectors.values())},
        "sprites": [{"file": Path(r["path"]).relative_to(ROOT).as_posix(), "colors": len(r["colors"]),
                     "partial_alpha_pixels": r["partial_alpha_pixels"],
                     "outline_color": rgb_hex(r["outline_color"]) if r["outline_color"] else None,
                     "outline_dominant_share": round(r["outline_dominant_share"],4) if r["outline_dominant_share"] is not None else None,
                     "checker_hit_rate": round(r["checker_rate"],5), "light_direction": r["light_vector"]}
                    for r in per]
    }


def make_sheet(themes, theme_files, results):
    font = ImageFont.load_default()
    cell_w, header_h, sprite_h = 110, 30, 260
    rows = []
    for theme in themes:
        files = theme_files[theme]
        result = results[theme]
        swatches = result["colors_frequency_desc"][:16]
        panel = Image.new("RGBA", (cell_w * (len(swatches)+3), header_h + sprite_h), (248,248,244,255))
        d = ImageDraw.Draw(panel)
        d.text((4,4), f"{theme}: {result['sprite_count']} sprites; {result['color_count']} colors", fill=(20,20,20), font=font)
        for i, color in enumerate(swatches):
            x = i * cell_w
            c = hex_rgb(color["hex"])
            d.rectangle((x+3,header_h,x+cell_w-4,header_h+34), fill=(*c,255), outline=(0,0,0,255))
            d.text((x+4,header_h+37), f"{color['hex']}\n{color['pixels']} px", fill=(20,20,20), font=font)
        # One representative per species, rather than three variants of the
        # same first species in lexical path order.
        species_reps = {}
        for path in sorted(files, key=lambda p: p.as_posix()):
            species_reps.setdefault(path.parent.name, path)
        reps = list(species_reps.values())[:3]
        base_x = len(swatches) * cell_w
        for j,path in enumerate(reps):
            im=Image.open(path).convert("RGBA")
            im.thumbnail((64,64), Image.Resampling.NEAREST)
            x=base_x+j*cell_w
            panel.alpha_composite(im,(x+20,header_h+4))
            big=Image.open(path).convert("RGBA").resize((128,128),Image.Resampling.NEAREST)
            panel.alpha_composite(big,(x+10,header_h+90))
            d.text((x+2,header_h+70),path.parent.name,fill=(20,20,20),font=font)
            d.text((x+2,header_h+222),"1x / 4x NN",fill=(20,20,20),font=font)
        rows.append(panel.convert("RGB"))
    width=max((im.width for im in rows),default=640)
    sheet=Image.new("RGB",(width,sum(im.height for im in rows)),(238,238,232))
    y=0
    for im in rows:
        sheet.paste(im,(0,y)); y+=im.height
    sheet.save(OUT_SHEET)


def make_markdown(payload):
    lines = ["# Measured garden plant style", "",
             "Generated from the mature map PNGs by `extract_style.py`. Palette comparison is unavailable: the current `theme-render/jobs.json` stores caption prose but no literal palette field. The requested mature panel tier is absent. Exact colors and counts are in `style.json`.", "",
             f"Inputs: {payload['source']['map_png_count']} map PNGs in `{', '.join(payload['source']['theme_directories'])}`; panel PNGs: {payload['source']['panel_png_count']}; jobs records: {payload['source']['jobs_records']}.", "",
             "## Measurement rules", "",
             "- Color counts pool all nontransparent RGB pixels per theme, sorted by frequency. Alpha is measured independently.",
             "- Boundary pixels are opaque pixels with at least one transparent/out-of-image 4-neighbor. The most frequent boundary RGB is the outline candidate; its share and the number of boundary colors show whether it varies.",
             "- Shading steps are distinct rounded linear Rec.709 luminance values by coarse hue family; JSON reports the maximum per sprite, avoiding a false claim that unrelated plant species share a single ramp.",
             "- Dither detection flags an exact two-color checkerboard in fully opaque 2×2 blocks. Hit rate is flagged blocks / eligible blocks; hit positions are binned into a normalized 3×3 sprite grid. This conservative rule does not count looser texture patterns.",
             "- Light direction is the vector from the centroid of very dark opaque pixels (luminance ≤0.13) to very light opaque pixels (≥0.70), excluding the dominant boundary color. If either class is absent, within-sprite 10th/90th percentile cutoffs are used. Direction counts are descriptive, not a claim that each silhouette supports lighting inference.",
             "- jobs.json has no structured palette values, so palette overlap and off-palette counts are `null` rather than guessed from color words in captions.", ""]
    for theme, r in payload["themes"].items():
        ld = r["light_direction"]
        dith = r["dithering"]
        lines += [f"## {theme}", "",
                  f"{r['sprite_count']} sprites use {r['color_count']} distinct opaque RGB colors. Palette membership cannot be measured from the current jobs file (no literal palette list).",
                  f"The dominant outer-boundary color is **{r['outline_color']}** ({(r['outline_dominant_share'] or 0)*100:.1f}% of boundary pixels); {r['outline_boundary_distinct_colors']} boundary colors occur, so outline pixels {'vary' if r['outline_varies'] else 'are flat by RGB'}. This describes boundary-pixel dominance, not a semantic classifier.",
                  f"Alpha is {'strictly 0 or 255' if r['alpha']['strictly_0_or_255'] else 'not strictly binary'}; partial-alpha pixel count: {r['alpha']['partial_alpha_pixels']:,}.",
                  "Maximum per-sprite luminance steps by hue family: " + (", ".join(f"{k} {v}" for k,v in r['shading_steps_by_hue_family_max_per_sprite'].items()) or "none") + ".",
                  f"Exact checkerboard detection: {dith['checker_hits']:,}/{dith['eligible_blocks']:,} eligible 2×2 blocks ({dith['hit_rate']*100:.4f}%); {dith['sprites_with_any_hits']}/{r['sprite_count']} sprites have at least one hit. 3×3 location bins: {', '.join(f'{k} {v}' for k,v in dith['hit_location_3x3'].items()) or 'none'}.",
                  f"Light-vector directions (light centroid relative to dark centroid): {', '.join(f'{k} {v}' for k,v in ld['sprite_direction_counts'].items()) or 'no measurable vectors'}; dominant: {ld['dominant_direction'] or 'undetermined'}.",
                  f"Contradictions to the G1 assumptions: jobs.json does not encode an eight-color locked palette, so that premise cannot be checked against the declared render inputs; actual pixel palette adherence also cannot be quantified. Hard/no-AA edges are checked by alpha: {'supported by binary alpha' if r['alpha']['strictly_0_or_255'] else 'contradicted by partial alpha'} (this does not exclude opaque off-palette edge colors). Dark outline premise: {'a single boundary color dominates' if (r['outline_dominant_share'] or 0) >= .5 else 'no single boundary color reaches 50%'}. Light direction is summarized by the measured centroid counts above, not assumed uniform.", ""]
    OUT_MD.write_text("\n".join(lines), encoding="utf-8")


def main():
    jobs=json.loads(JOBS.read_text(encoding="utf-8"))
    dirs=sorted(p.name for p in MAP_ROOT.iterdir() if p.is_dir())
    themes=list(dict.fromkeys(CORE_THEMES + [d for d in dirs if d not in CORE_THEMES]))
    theme_files={t:list_images(MAP_ROOT/t) for t in themes}
    results={t:aggregate_theme(t, theme_files[t], find_palette(jobs,t)) for t in themes}
    panel_files=list_images(PANEL_ROOT)
    payload={"source": {"map_root": MAP_ROOT.relative_to(ROOT).as_posix(),
                         "panel_root": PANEL_ROOT.relative_to(ROOT).as_posix(),
                         "panel_exists": PANEL_ROOT.exists(), "panel_png_count": len(panel_files),
                         "jobs_path": JOBS.relative_to(ROOT).as_posix(), "jobs_records": len(jobs),
                         "jobs_palette_schema": sorted({k for j in jobs for k in j if "pal" in k.lower()}),
                         "theme_directories": dirs, "themes_included": themes,
                         "map_png_count": sum(map(len,theme_files.values()))},
             "measurement_notes": {"colors": "opaque RGB values pooled over all sprites in theme; transparent pixels excluded",
                                   "palette_comparison": "only literal six-digit hex values under a palette field are compared; caption color words are not exact palette data",
                                   "shading": "linear Rec.709 luminance values grouped into coarse hue families; reports maximum distinct rounded luminance steps in any one sprite per family",
                                   "dithering": "exact checkerboard over opaque 2x2 cells; see per-theme eligible-block hit rate",
                                   "lighting": "per-sprite light/dark centroid displacement; direction counts are reported without asserting global confidence"},
             "themes":results}
    OUT_JSON.write_text(json.dumps(payload,indent=2)+"\n",encoding="utf-8")
    make_sheet(themes,theme_files,results)
    make_markdown(payload)
    print(f"Wrote {OUT_JSON}, {OUT_MD}, {OUT_SHEET}")


if __name__ == "__main__":
    main()

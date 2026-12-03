#!/usr/bin/env python3
"""Inventory and silhouette-IoU audit for AJ3 young-stage sprite candidates."""
from __future__ import annotations

import argparse
import html
import json
from statistics import median
from pathlib import Path

import numpy as np
from PIL import Image

from render_theme_catalog import output_dir

HERE = Path(__file__).resolve().parent
YOUNG_DIR = HERE / "theme-render-young"
MATURE_MANIFEST = HERE / "theme-render" / "manifest.json"
OCCUPANCY_RANGE = (0.55, 0.70)


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def bbox_mask(image_path: Path, floor: int):
    issues = []
    with Image.open(image_path) as image:
        if image.mode != "RGBA":
            issues.append(f"mode is {image.mode}, expected RGBA")
        if image.size != (64, 64):
            issues.append(f"size is {image.width}x{image.height}, expected 64x64")
        alpha = np.asarray(image.convert("RGBA").getchannel("A"))
    levels = set(int(value) for value in np.unique(alpha))
    if 0 not in levels or 255 not in levels:
        issues.append("alpha must contain both 0 and 255")
    if levels - {0, 255}:
        issues.append("alpha contains intermediate values (soft/antialiased edges)")
    mask = alpha > 0
    ys, xs = np.where(mask)
    if not len(xs):
        return {"issues": issues + ["fully transparent"], "bbox": None,
                "occupancy": 0.0, "mask": mask}
    bbox = [int(xs.min()), int(ys.min()), int(xs.max() + 1), int(ys.max() + 1)]
    if bbox[3] != floor:
        issues.append(f"not bottom anchored at row {floor} (bbox bottom is {bbox[3]})")
    return {"issues": issues, "bbox": bbox,
            "occupancy": (bbox[3] - bbox[1]) / 64, "mask": mask}


def packed_mask(mask: np.ndarray, size: int) -> int:
    scaled = Image.fromarray(mask.astype(np.uint8) * 255, "L").resize(
        (size, size), Image.Resampling.NEAREST
    )
    return int.from_bytes(np.packbits(np.asarray(scaled) > 0).tobytes(), "big")


def mask_iou(a: int, b: int) -> float:
    intersection = (a & b).bit_count()
    union = (a | b).bit_count()
    return intersection / union if union else 1.0


def relative(path: Path, root: Path) -> str:
    try:
        return path.resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return path.resolve().as_uri()


def compute_expected_anchor(reference_path: Path) -> tuple[int, int]:
    """Compute expected height and floor for a group from its current mature v1.png.
    Returns (expected_height, expected_floor).
    """
    with Image.open(reference_path) as reference:
        mature_box = reference.getchannel("A").getbbox()
    if not mature_box:
        raise ValueError("mature reference has no alpha content")
    mature_height = mature_box[3] - mature_box[1]
    height = min(44, max(36, round(mature_height * 0.68)), mature_height - 1)
    floor = max(60, mature_box[3])
    return height, floor


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--partial", action="store_true", help="allow missing groups/candidates")
    parser.add_argument("--manifest", type=Path, default=YOUNG_DIR / "manifest.json")
    parser.add_argument("--out-dir", type=Path, default=YOUNG_DIR)
    args = parser.parse_args()

    mature = load_json(MATURE_MANIFEST)
    document = load_json(args.manifest)
    groups = document.get("groups", []) if isinstance(document, dict) else document
    failures = list(document.get("failures", [])) if isinstance(document, dict) else []
    expected = {}
    for item in mature:
        axis = item.get("season") or item["theme"]
        key = (item["category"], item["slug"], axis)
        expected[key] = item

    by_key = {}
    for group in groups:
        key = (group.get("category"), group.get("species"), group.get("axis"))
        if key not in expected:
            failures.append({"group": key, "error": "unexpected group"})
        elif key in by_key:
            failures.append({"group": key, "error": "duplicate group"})
        else:
            by_key[key] = group

    missing = sorted(set(expected) - set(by_key))
    if missing and not args.partial:
        failures.append({"error": f"{len(missing)} of {len(expected)} groups missing"})

    records = []
    species_records = {}
    occupancy_warnings = []
    coverage_issues = []
    anchor_drift_groups = []
    for key, mature_group in expected.items():
        group = by_key.get(key)
        if group is None:
            continue
        base_seed = group.get("mature_seed", mature_group.get("seed"))
        variant_seeds = group.get("variant_seeds", {})
        reference_path = output_dir(mature_group) / "v1.png"
        recorded_reference = args.manifest.parent / group.get("mature", "")
        if recorded_reference.resolve() != reference_path.resolve():
            failures.append({"group": key, "error": "mature image reference does not match catalog"})
        with Image.open(reference_path) as reference:
            reference_bbox = reference.getchannel("A").getbbox()
        floor = max(60, reference_bbox[3])
        if group.get("mature_seed") != mature_group.get("seed"):
            failures.append({"group": key, "error": "mature_seed does not match catalog seed"})
        if group.get("stage") != "young":
            failures.append({"group": key, "error": f"stage is {group.get('stage')!r}; expected 'young'"})

        # Compute expected anchor values from current mature image
        try:
            expected_height, expected_floor = compute_expected_anchor(reference_path)
        except Exception:
            expected_height, expected_floor = None, None

        candidates = group.get("candidates", [])
        by_index = {}
        for candidate in candidates:
            index = candidate.get("index", candidate.get("variant"))
            if not isinstance(index, int) or not 1 <= index <= 8:
                failures.append({"group": key, "candidate": index, "error": "unexpected candidate index; expected 1..8"})
                continue
            if index in by_index:
                failures.append({"group": key, "candidate": index, "error": "duplicate candidate index"})
            by_index[index] = candidate
        for index in range(1, 9):
            candidate = by_index.get(index)
            if candidate is None:
                if not args.partial:
                    coverage_issues.append({"group": key, "candidate": index, "issue": "missing candidate"})
                continue
            expected_seed = base_seed + index - 1 if isinstance(base_seed, int) else None
            expected_seed = variant_seeds.get(str(index), expected_seed)
            if candidate.get("seed") != expected_seed:
                failures.append({"group": key, "candidate": index,
                                 "error": f"seed {candidate.get('seed')!r}; expected {expected_seed!r}"})
            relative_file = candidate.get("file")
            if relative_file != f"{key[2]}/{key[1]}/v{index}.png":
                failures.append({"group": key, "candidate": index, "error": "invalid file path"})
                continue
            image_path = Path(relative_file)
            if not image_path.is_absolute():
                image_path = args.manifest.parent / image_path
            if not image_path.exists():
                failures.append({"file": relative_file, "error": "file missing"})
                continue
            try:
                info = bbox_mask(image_path, floor)
            except Exception as exc:
                failures.append({"file": relative_file, "error": str(exc)})
                continue
            if info["issues"]:
                failures.append({"file": relative_file, "error": "; ".join(info["issues"])})
            if info["occupancy"] != candidate.get("occupancy") or info["bbox"] != candidate.get("bbox"):
                failures.append({"file": relative_file, "error": "alpha bounds do not match manifest"})
            low, high = OCCUPANCY_RANGE
            if not low <= info["occupancy"] <= high:
                occupancy_warnings.append({"file": relative_file,
                                           "bbox_height_fraction": info["occupancy"]})
            category, species, axis = key
            label = f"{category}/{species}/{axis} young #{index}"
            record = {
                "label": label, "file": relative(image_path, args.out_dir),
                "variant": index, "seed": candidate.get("seed"),
                "caption": candidate.get("caption"), "axis": axis,
                "species": species, "category": category,
                "bbox": info["bbox"], "occupancy": info["occupancy"],
                "packed": {size: packed_mask(info["mask"], size) for size in (30, 82)},
            }
            records.append(record)
            species_records.setdefault((category, species), []).append(record)

        # Check for anchor drift
        if expected_height is not None and candidates:
            actual_dimensions = set()
            actual_heights = []
            for candidate in candidates:
                bbox = candidate.get("bbox")
                if bbox:
                    height = bbox[3] - bbox[1]
                    bottom = bbox[3]
                    actual_dimensions.add((height, bottom))
                    actual_heights.append(height)

            # Drift occurs if max height doesn't reach target, or if any bottom differs from expected.
            # Nearest-neighbor resampling can drop a thin edge row, so candidates being 1px under
            # the target is normal; only flag if no candidate reaches the target height.
            max_actual_height = max(actual_heights) if actual_heights else None
            has_drift = (max_actual_height != expected_height) or any(b != expected_floor for h, b in actual_dimensions)
            if has_drift:
                anchor_drift_groups.append({
                    "category": key[0],
                    "species": key[1],
                    "axis": key[2],
                    "expected_height": expected_height,
                    "expected_floor": expected_floor,
                    "max_actual_height": max_actual_height,
                    "actual_dimensions": [{"height": h, "bottom": b} for h, b in sorted(actual_dimensions)]
                })

    # Precompute integer bitsets once per candidate and target scale.
    species_keys = sorted(species_records)
    pairwise = []
    for index, species_a in enumerate(species_keys):
        for species_b in species_keys[index + 1:]:
            if species_a[1] == species_b[1]:
                continue
            cross_tier = species_a[0] != species_b[0]
            size, threshold = (30, .60) if cross_tier else (82, .80)
            packed_a = [(r["packed"][size], r) for r in species_records[species_a]]
            packed_b = [(r["packed"][size], r) for r in species_records[species_b]]
            best = (-1.0, None, None)
            for bits_a, record_a in packed_a:
                for bits_b, record_b in packed_b:
                    score = mask_iou(bits_a, bits_b)
                    if score > best[0]:
                        best = (score, record_a, record_b)
            if best[1] is None:
                continue
            pairwise.append({
                "species_a": list(species_a), "species_b": list(species_b),
                "iou": best[0], "scale_px": size, "threshold": threshold,
                "violation": best[0] > threshold,
                "candidate_a": best[1]["label"], "candidate_b": best[2]["label"],
                "file_a": best[1]["file"], "file_b": best[2]["file"],
            })
    pairwise.sort(key=lambda item: (item["scale_px"] == 82, -item["iou"]))
    within = [item for item in pairwise if item["scale_px"] == 82]
    cross = [item for item in pairwise if item["scale_px"] == 30]
    tree_shrub = [item for item in cross
                  if {item["species_a"][0], item["species_b"][0]} == {"trees", "bushes"}]
    heights = [record["occupancy"] for record in records]
    summary = {
        "expected_groups": len(expected), "provided_groups": len(groups),
        "missing_groups": [list(key) for key in missing],
        "candidate_count": len(records), "failures": failures,
        "coverage_issues": coverage_issues,
        "occupancy_warnings": occupancy_warnings,
        "occupancy_target_bbox_height_fraction": list(OCCUPANCY_RANGE),
        "within_tier": {"pair_count": len(within), "violation_count": sum(p["violation"] for p in within),
                         "maximum_iou": max((p["iou"] for p in within), default=None)},
        "cross_tier": {"pair_count": len(cross), "violation_count": sum(p["violation"] for p in cross),
                        "maximum_iou": max((p["iou"] for p in cross), default=None)},
        "tree_vs_shrub": {"pair_count": len(tree_shrub),
                          "violation_count": sum(p["violation"] for p in tree_shrub),
                          "worst_pair": tree_shrub[0] if tree_shrub else None},
        "occupancy": {"min": min(heights), "median": median(heights), "max": max(heights)} if heights else None,
        "pairwise_species_max_iou": pairwise,
        "anchor_drift": anchor_drift_groups,
    }
    args.out_dir.mkdir(parents=True, exist_ok=True)
    (args.out_dir / "audit-summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")

    style = ("<style>body{font:14px system-ui;margin:24px}table{border-collapse:collapse}"
             "td,th{border:1px solid #bbb;padding:4px;vertical-align:top}"
             "img{image-rendering:pixelated;width:128px;height:128px;"
             "background:repeating-conic-gradient(#eee 0 25%,white 0 50%) 0/16px 16px}"
             ".silhouette{background:none;filter:brightness(0)}.bad{background:#ffd6d6}</style>")
    report = ["<!doctype html><meta charset=utf-8><title>AJ3 young art audit</title>", style,
              "<h1>AJ3 young candidate audit</h1>",
              f"<p>{len(records)} readable sprites · {len(groups)}/{len(expected)} groups · "
              f"{len(failures)} validation failures · {len(occupancy_warnings)} occupancy warnings.</p>",
              "<h2>Coverage and validation issues</h2><ul>"]
    issues = coverage_issues + failures
    report.extend(f"<li>{html.escape(str(issue))}</li>" for issue in issues)
    if not issues:
        report.append("<li>None</li>")
    report.append("</ul><h2>Occupancy warnings</h2><ul>")
    report.extend(f"<li>{html.escape(str(issue))}</li>" for issue in occupancy_warnings)
    if not occupancy_warnings:
        report.append("<li>None</li>")
    report.append("</ul><h2>Anchor drift warnings</h2><ul>")
    report.extend(f"<li>{html.escape(str(drift))}</li>" for drift in anchor_drift_groups)
    if not anchor_drift_groups:
        report.append("<li>None</li>")
    report.append("</ul><h2>Pairwise species maximum IoU</h2>")
    report.append(f"<p>Within tier: max {summary['within_tier']['maximum_iou']} across {len(within)} pairs, "
                  f"{summary['within_tier']['violation_count']} above 0.80 at 82px. Cross tier: max "
                  f"{summary['cross_tier']['maximum_iou']} across {len(cross)} pairs, "
                  f"{summary['cross_tier']['violation_count']} above 0.60 at 30px.</p>")
    if tree_shrub:
        report.append(f"<p>Tree vs. shrub at 30px: {summary['tree_vs_shrub']['violation_count']} of "
                      f"{len(tree_shrub)} species pairs above 0.60. The highest is "
                      f"{tree_shrub[0]['iou']:.3f}.</p>")
    report.append("<table><tr><th>Species pair</th><th>IoU / limit</th><th>Highest-overlap candidates</th><th>Silhouettes</th></tr>")
    for pair in pairwise:
        report.append(f"<tr class={'bad' if pair['violation'] else ''}><td>"
                      f"{html.escape(str(pair['species_a']))} ↔ {html.escape(str(pair['species_b']))}</td>"
                      f"<td>{pair['iou']:.3f} / {pair['threshold']:.2f} ({pair['scale_px']}px)</td>"
                      f"<td>{html.escape(pair['candidate_a'])}<br>{html.escape(pair['candidate_b'])}</td>"
                      f"<td><img class=silhouette loading=lazy alt='' src='{html.escape(pair['file_a'])}' style='width:{pair['scale_px']}px;height:{pair['scale_px']}px'>"
                      f"<img class=silhouette loading=lazy alt='' src='{html.escape(pair['file_b'])}' style='width:{pair['scale_px']}px;height:{pair['scale_px']}px'></td></tr>")
    report.append("</table><h2>Candidate inventory</h2><table><tr><th>Candidate</th>"
                  "<th>Bbox height / 64</th><th>Bounding box</th><th>Image</th></tr>")
    for record in records:
        report.append(f"<tr><td>{html.escape(record['label'])}</td><td>{record['occupancy']:.3f}</td>"
                      f"<td>{record['bbox']}</td><td><img loading=lazy alt='' src='{html.escape(record['file'])}'></td></tr>")
    report.append("</table>")
    (args.out_dir / "audit.html").write_text("\n".join(report), encoding="utf-8")
    print(f"Wrote {args.out_dir / 'audit.html'} and audit-summary.json; {len(records)} sprites, "
          f"{len(failures)} failures, {len(pairwise)} species pairs.")
    return 1 if failures or (coverage_issues and not args.partial) else 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Extend the recorded mature Garden batches with variants 5–8."""
from __future__ import annotations

import argparse
import io
import json
from pathlib import Path

from PIL import Image

from render import build_graph, fetch_images, http_json, submit, wait_for_history
from render_theme_catalog import OUT, output_dir

EXPANSION = range(5, 9)


def read_mature_jobs() -> list[dict]:
    jobs = json.loads((OUT / "manifest.json").read_text(encoding="utf-8"))
    paths = {output_dir(job) for job in jobs}
    if len(jobs) != 148 or len(paths) != len(jobs):
        raise ValueError("Expected 148 distinct groups in the recorded mature manifest")
    for job in jobs:
        # The catalog now renders all eight variants in one batch; four is the older layout.
        if job["count"] not in (4, 8) or any(not (output_dir(job) / f"v{i}.png").is_file()
                                             for i in range(1, job["count"] + 1)):
            raise ValueError(f"Original batch is incomplete: {output_dir(job)}")
    return jobs


def check_sprite(data: bytes) -> float:
    with Image.open(io.BytesIO(data)) as image:
        if image.mode != "RGBA" or image.size != (64, 64):
            raise ValueError(f"Expected 64x64 RGBA, got {image.size} {image.mode}")
        alpha = image.getchannel("A")
        if alpha.getextrema() != (0, 255) or len(alpha.getcolors()) != 2:
            raise ValueError("Expected hard edges and a visible sprite on transparent background")
        _, top, _, bottom = alpha.getbbox()
        return (bottom - top) / 64


def expand(job: dict, directory: Path) -> None:
    axis = job["season"] or job["theme"]
    label = f"{axis}_{job['slug']}"
    missing = []
    for index in EXPANSION:
        file = directory / f"v{index}.png"
        if file.exists():
            check_sprite(file.read_bytes())
        else:
            missing.append(index)
    if not missing:
        return
    # Preserve contiguous noise seeds even when retrying a partially downloaded batch.
    first, last = missing[0], missing[-1]
    graph = build_graph({"asset": label, "stage": "mature", "tier": "master",
                         "caption": job["caption"], "seed": job["seed"] + first - 1,
                         "batch_size": last - first + 1, "palette": ""})
    graph["generate"]["inputs"]["guidance"] = 4
    graph["save"]["inputs"]["filename_prefix"] = f"garden-mature-expansion/{label}"
    images = fetch_images(wait_for_history(submit(graph), poll_s=0.5, timeout_s=300))
    if len(images) != last - first + 1:
        raise ValueError(f"Wrong image count for {label}: {len(images)}")
    for index in missing:
        data = images[index - first]
        check_sprite(data)
        file = directory / f"v{index}.png"
        temporary = file.with_suffix(".tmp")
        temporary.write_bytes(data)
        temporary.replace(file)


def write_mature_index(jobs: list[dict]) -> None:
    groups = []
    for job in jobs:
        directory = output_dir(job)
        seeds = job.get("variant_seeds", {})
        candidates = []
        for variant in range(1, 9):
            file = directory / f"v{variant}.png"
            candidates.append({"variant": variant, "file": file.relative_to(OUT).as_posix(),
                               "occupancy": check_sprite(file.read_bytes()),
                               "seed": seeds.get(str(variant), job["seed"] + variant - 1)})
        groups.append({"stage": "mature", "axis": job["season"] or job["theme"], "species": job["slug"],
                       "category": job["category"], "caption": job["caption"], "mature_seed": job["seed"],
                       "candidates": candidates})
    index = OUT / "expanded-manifest.json"
    temporary = index.with_suffix(".tmp")
    temporary.write_text(json.dumps({"groups": groups}, indent=2) + "\n", encoding="utf-8")
    temporary.replace(index)
    print(f"Indexed {len(groups)} mature groups and {sum(len(g['candidates']) for g in groups)} candidates.")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--start", type=int, default=0, help="zero-based first catalog index")
    parser.add_argument("--end", type=int, default=148, help="catalog index after the last batch")
    parser.add_argument("--index-only", action="store_true", help="validate and index the eight files in each group")
    args = parser.parse_args()
    jobs = read_mature_jobs()
    if args.index_only:
        write_mature_index(jobs)
        return 0
    if not 0 <= args.start < args.end <= 148:
        parser.error("require 0 <= start < end <= 148")
    for node in ("RDFlow64Loader", "RDFlow64Generate"):
        if node not in http_json("GET", f"/object_info/{node}"):
            parser.error(f"ComfyUI is missing {node}")
    for index, job in enumerate(jobs[args.start:args.end], args.start + 1):
        directory = output_dir(job)
        try:
            expand(job, directory)
        except (ValueError, OSError, RuntimeError, KeyError) as error:
            print(f"Failed {directory.relative_to(OUT)}: {error}", flush=True)
            return 1
        print(f"{index}/148 {directory.relative_to(OUT)}", flush=True)
    if args.start == 0 and args.end == len(jobs):
        write_mature_index(jobs)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

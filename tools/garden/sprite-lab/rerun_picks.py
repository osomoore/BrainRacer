"""Apply the requested reruns from the offline Garden picker export."""
from __future__ import annotations

import io
import json
import subprocess
import sys
from itertools import groupby
from pathlib import Path

from PIL import Image

from expand_mature_catalog import check_sprite, read_mature_jobs
from render import build_graph, fetch_images, submit, wait_for_history
from render_theme_catalog import output_dir
from render_young_catalog import MATURE, OUT as YOUNG, TIER_HEIGHT, VARIANTS, identity, normalize

HERE = Path(__file__).resolve().parent
PICKS = HERE / "user-picks.json"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def replace_file(path, data):
    pending = path.with_suffix(".tmp")
    pending.write_bytes(data)
    pending.replace(path)


def replace_json(path, value):
    replace_file(path, (json.dumps(value, indent=2) + "\n").encode("utf-8"))


def render_variants(stage, axis, species, caption, base_seed, variants):
    # Batch consecutive slots so each generated image has its designated seed.
    for _, run in groupby(enumerate(variants), key=lambda slot: slot[1] - slot[0]):
        batch = [variant for _, variant in run]
        graph = build_graph({"asset": f"{axis}_{species}", "stage": stage, "tier": "master",
                             "caption": caption, "seed": base_seed + batch[0] - 1,
                             "batch_size": len(batch), "palette": ""})
        graph["generate"]["inputs"]["guidance"] = 4
        graph["save"]["inputs"]["filename_prefix"] = f"garden-aj3-rerun/{stage}_{axis}_{species}"
        images = fetch_images(wait_for_history(submit(graph), poll_s=0.5, timeout_s=300))
        if len(images) != len(batch):
            raise ValueError(f"Expected {len(batch)} outputs, got {len(images)}")
        yield from zip(batch, images)


def normalize_candidate(data, reference, category, candidate, caption, seed):
    with Image.open(io.BytesIO(data)) as raw:
        image, box = normalize(raw, reference, category)  # Also places the baseline.
        raw_box = list(raw.getchannel("A").getbbox())
    with io.BytesIO() as png:
        image.save(png, format="PNG")
        return png.getvalue(), {**candidate, "caption": caption, "seed": seed,
                                "bbox": box, "raw_bbox": raw_box,
                                "occupancy": (box[3] - box[1]) / 64}


def alpha_box(data):
    with Image.open(io.BytesIO(data)) as image:
        return image.getchannel("A").getbbox()


def record_variant_seeds(group, variants, base_seed, replace_all):
    if replace_all:
        group.pop("variant_seeds", None)
    else:
        group.setdefault("variant_seeds", {}).update(
            {str(variant): base_seed + variant - 1 for variant in variants})


def main():
    picks = read_json(PICKS)
    if picks["schema"] != "garden-plant-picks/v1":
        raise ValueError(f"Unsupported picks schema: {picks['schema']}")
    mature_jobs = read_mature_jobs()
    mature_groups = {identity(job): job for job in mature_jobs}
    young_manifest = read_json(YOUNG / "manifest.json")
    if young_manifest["tier_height"] != TIER_HEIGHT:
        raise ValueError("Young manifest tier heights differ from the current catalog")
    young_groups = {(group["axis"], group["species"]): group for group in young_manifest["groups"]}
    selections = {(stage, group["axis"], group["species"]): group
                  for stage, groups in picks["stages"].items() for group in groups}
    # Render and validate everything before replacing catalog files. Process mature
    # first so a requested young rerun uses its new mature v1 when both are rerun.
    pending = {}
    requests = sorted((request for request in picks["reruns"] if request["requested"]),
                      key=lambda request: request["stage"])
    for request in requests:
        stage, axis, species = (request[key] for key in ("stage", "axis", "species"))
        label = f"{stage} {axis}/{species}"
        print(f"Rendering {label}", flush=True)
        job = mature_groups[axis, species]
        selection = selections[stage, axis, species]
        kept = {candidate["variant"] for candidate in selection["candidates"]}
        guidance = request["guidance"]
        replace_all = guidance.startswith(("A young", "A mature"))
        variants = [variant for variant in range(1, VARIANTS + 1) if replace_all or variant not in kept]
        if not variants:
            continue
        directory = output_dir(job)
        mature_v1 = directory / "v1.png"
        base_seed = job["seed"] if replace_all else job["seed"] + 1000
        if stage == "young":
            young = young_groups[axis, species]
            candidates = {candidate["variant"]: candidate for candidate in young["candidates"]}
            caption = guidance if replace_all else candidates[min(kept, default=1)]["caption"]
            if (axis, species) == ("rocky", "tiger-lily") and not replace_all:
                caption = caption.replace(", with only a few white", ", with only a rare touch of white", 1)
            reference = pending[mature_v1] if mature_v1 in pending else mature_v1.read_bytes()
            with Image.open(io.BytesIO(reference)) as mature:
                for variant, data in render_variants(stage, axis, species, caption, base_seed, variants):
                    data, candidate = normalize_candidate(
                        data, mature, job["category"], candidates[variant], caption, base_seed + variant - 1)
                    pending[YOUNG / candidate["file"]] = data
                    candidates[variant] = candidate
            young["candidates"] = list(candidates.values())
            record_variant_seeds(young, variants, base_seed, replace_all)
        else:
            caption = guidance if replace_all else job["caption"]
            for variant, data in render_variants(stage, axis, species, caption, base_seed, variants):
                check_sprite(data)
                pending[directory / f"v{variant}.png"] = data
            record_variant_seeds(job, variants, base_seed, replace_all)
            job["caption"] = caption
            original = mature_v1.read_bytes()
            before = alpha_box(original)
            after = alpha_box(pending.get(mature_v1, original))
            print(f"  mature v1 alpha bbox: {before} -> {after} ({'changed' if before != after else 'unchanged'})",
                  flush=True)
        if replace_all:
            selection["candidates"] = []
        print(f"  Mode {'A' if replace_all else 'B'}: rendered {variants}", flush=True)

    for path, data in pending.items():
        replace_file(path, data)
    replace_json(MATURE / "manifest.json", mature_jobs)
    replace_json(YOUNG / "manifest.json", young_manifest)
    subprocess.run([sys.executable, str(HERE / "expand_mature_catalog.py"), "--index-only"], check=True)
    replace_json(PICKS, picks)
    print(f"Completed {len(requests)} requests, replaced {len(pending)} sprites.", flush=True)


if __name__ == "__main__":
    main()

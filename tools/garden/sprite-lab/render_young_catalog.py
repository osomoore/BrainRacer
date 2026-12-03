"""Render AJ3 candidates from the recorded mature Garden batches."""
from __future__ import annotations

import argparse
import io
import json
import time
import urllib.error
from pathlib import Path

from PIL import Image

from render import build_graph, fetch_images, submit, wait_for_history
from render_theme_catalog import OUT as MATURE, SHAPES, output_dir, season_base
from young_gallery import write_gallery

OUT = MATURE.with_name("theme-render-young")
VARIANTS = 8
TIER_HEIGHT = {"flowers": 36, "bushes": 40, "trees": 44}

# Keep each recorded theme/season and rendering-style clause. Only replace the
# botanical description with an earlier instance of the same plant.
YOUNG_SHAPES = {
    "lilac": "a low bushlet with one cone-shaped cluster of small four-petaled blossoms",
    "forsythia": "a low shrublet with two arching stems and a few tiny blossoms",
    "hydrangea": "a low broad-leaved bushlet with one small round flower globe",
    "rose": "a low bushlet with toothed leaves and one small layered rosette bud",
    "spirea": "a low bushlet with two arching branches tipped with tiny blossoms",
    "butterfly-bush": "a low spreading bushlet with one slender upright flower spike",
    "rhododendron": "a low rounded bushlet with broad leaves and one small trumpet-shaped bud",
    "smokebush": "a low bushlet with rounded leaves and one small wispy plume",
    "buttonbush": "a low rounded bushlet with one small spherical flower head and projecting stamens",
    "bottlebrush": "a low bushlet with narrow leaves and one small bristly cylindrical flower cluster",
    "tiger-lily": "one short upright stem with a small opening bud and spotted recurved petal tips",
    "sunflower": "one short upright stem with sparse leaves and a small budding head",
    "tulip": "one short stem with a closed cup-shaped bud and two long leaves",
    "daffodil": "one short stem with a small opening trumpet bud and sparse leaves",
    "iris": "one short stem with sword-like leaves and a partly closed folded bud",
    "bluebells": "one short stem with two small drooping bell buds and narrow leaves",
    "daisy": "one short thin stem with a small partly opened radial flower head and a few leaves",
    "morning-glory": "one short curling stem with heart-shaped leaves and a small folded funnel bud",
    "bleeding-heart": "one short arching stem with two dangling heart-shaped buds",
    "foxglove": "one short narrow spike with basal leaves and two hanging bell buds",
    "cherry-blossom": "a thin exposed trunk beneath a small branching canopy with a few five-petaled blossoms",
    "magnolia": "a thin exposed trunk beneath a small canopy of glossy leaves and one cup-shaped bud",
}

YOUNG_TREES = {
    "maple": "A young maple sapling with a thin exposed trunk beneath a small rounded crown of lobed green leaves.",
    "oak": "A young oak sapling with a thin exposed trunk, small spreading branches and a small crown of lobed green leaves.",
    "weeping-willow": "A young weeping willow sapling with a thin exposed trunk beneath a small crown of drooping narrow green leaves.",
    "birch": "A young birch sapling with a thin exposed white trunk, dark horizontal marks and a small airy crown of green leaves.",
    "spruce": "A young spruce sapling with a thin exposed trunk beneath two small triangular tiers of dark evergreen needles.",
    "pine": "A young pine sapling with a thin exposed trunk, short horizontal branches and a small crown of long green needles.",
    "poplar": "A young poplar sapling with a thin exposed trunk and a small narrow column of upright green leaves.",
    "palm": "A young palm with a thin exposed curved brown trunk topped by a small crown of radiating green fronds.",
    "baobab": "A young baobab sapling with an exposed cylindrical gray-brown trunk below a small flat crown of green leaves.",
}


def caption_for(job: dict) -> str:
    species = job["slug"]
    caption = job["caption"]
    if species in YOUNG_TREES:
        young = YOUNG_TREES[species]
        if job["season"] == "fall":
            young = young.replace(" green ", " ")
        return caption.replace(season_base(species, job["season"]), young, 1)
    return (caption.replace(f"A mature {job['name']}", f"A young {job['name']}", 1)
            .replace(SHAPES[species], YOUNG_SHAPES[species], 1)
            .replace("Full healthy growth", "Half-grown and healthy", 1))


def identity(job: dict) -> tuple[str, str]:
    return job["season"] or job["theme"], job["slug"]


def write_manifest(state: dict) -> None:
    target = OUT / "manifest.json"
    pending = target.with_suffix(".tmp")
    pending.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    pending.replace(target)


def place_baseline(image: Image.Image, floor: int) -> tuple[Image.Image, list[int]]:
    box = image.getchannel("A").getbbox()
    if not box:
        raise ValueError("empty silhouette after scaling")
    # Nearest-neighbor sampling can skip a thin bottom row of the cropped source.
    shift = floor - box[3]
    if shift:
        aligned = Image.new("RGBA", image.size)
        aligned.paste(image, (0, shift))
        image = aligned
    return image, [box[0], box[1] + shift, box[2], box[3] + shift]


def normalize(image: Image.Image, mature: Image.Image, category: str) -> tuple[Image.Image, list[int]]:
    """Place the native drawing at Garden scale using a pixel-only transform."""
    if image.mode != "RGBA" or image.size != (64, 64):
        raise ValueError(f"expected 64x64 RGBA, got {image.size} {image.mode}")
    alpha = image.getchannel("A")
    box = alpha.getbbox()
    if not box or alpha.getextrema() != (0, 255) or len(alpha.getcolors()) != 2:
        raise ValueError("expected non-empty sprite with binary transparency")
    mature_box = mature.getchannel("A").getbbox()
    mature_height = mature_box[3] - mature_box[1]
    crop = image.crop(box)
    # Respect the individual mature size, with a 55–70% young-stage guide.
    height = min(44, max(36, round(mature_height * 0.68)), mature_height - 1)
    scale = min(height / crop.height, 62 / crop.width)
    crop = crop.resize((max(1, round(crop.width * scale)), max(1, round(crop.height * scale))),
                       Image.Resampling.NEAREST)
    result = Image.new("RGBA", (64, 64))
    # Use the mature art's ground contact; cap its transparent foot margin.
    floor = max(60, mature_box[3])
    result.paste(crop, ((64 - crop.width) // 2, floor - crop.height))
    return place_baseline(result, floor)


def render_young(job: dict) -> dict:
    axis, species = identity(job)
    caption = caption_for(job)
    if caption == job["caption"]:
        raise ValueError("caption did not change")
    graph = build_graph({"asset": f"{axis}_{species}", "stage": "young", "tier": "master",
                         "caption": caption, "seed": job["seed"], "batch_size": VARIANTS, "palette": ""})
    graph["generate"]["inputs"]["guidance"] = 4
    graph["save"]["inputs"]["filename_prefix"] = f"garden-aj3/{axis}_{species}"
    entry = wait_for_history(submit(graph), poll_s=0.5, timeout_s=300)
    renders = fetch_images(entry)
    if len(renders) != VARIANTS:
        raise ValueError(f"expected {VARIANTS} outputs, got {len(renders)}")
    mature = output_dir(job) / "v1.png"
    dest = OUT / axis / species
    dest.mkdir(parents=True, exist_ok=True)
    candidates = []
    for variant, data in enumerate(renders, 1):
        file = dest / f"v{variant}.png"
        with Image.open(io.BytesIO(data)) as raw, Image.open(mature) as reference:
            image, box = normalize(raw, reference, job["category"])
            raw_box = raw.getchannel("A").getbbox()
        temp = file.with_suffix(".tmp")
        image.save(temp, format="PNG")
        temp.replace(file)
        candidates.append({"stage": "young", "variant": variant, "file": file.relative_to(OUT).as_posix(),
                           "caption": caption, "seed": job["seed"] + variant - 1, "palette": None,
                           "bbox": box, "raw_bbox": list(raw_box), "occupancy": (box[3] - box[1]) / 64})
    return {"stage": "young", "axis": axis, "species": species, "category": job["category"],
            "mature": "../" + mature.relative_to(MATURE.parent).as_posix(),
            "mature_seed": job["seed"], "candidates": candidates}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--pilot", action="store_true", help="render a representative flower, shrub and tree")
    mode.add_argument("--gallery-only", action="store_true", help="rebuild the offline pages from the saved manifest")
    args = parser.parse_args()
    manifest = OUT / "manifest.json"
    if args.gallery_only:
        state = json.loads(manifest.read_text(encoding="utf-8"))
        elapsed = manifest.stat().st_mtime - state["started"]
        write_gallery(OUT, state["groups"], state["failures"], elapsed, final=True)
        return 0
    from render import http_json
    for node in ("RDFlow64Loader", "RDFlow64Generate"):
        if node not in http_json("GET", f"/object_info/{node}"):
            parser.error(f"ComfyUI is missing {node}")

    jobs = json.loads((MATURE / "manifest.json").read_text(encoding="utf-8"))
    if len(jobs) != 148 or len({identity(job) for job in jobs}) != 148:
        parser.error("Mature manifest must have 148 distinct species and axis combinations.")
    pilot = {("meadow", "lilac"), ("meadow", "daisy"), ("fall", "maple")}
    if args.pilot:
        jobs = [job for job in jobs if identity(job) in pilot]
    OUT.mkdir(parents=True, exist_ok=True)
    state = (json.loads(manifest.read_text(encoding="utf-8")) if manifest.exists() else
             {"renderer": "RD Flow 64", "steps": 16, "guidance": 4, "scale": 1,
              "started": time.time(), "groups": [], "failures": []})
    done = {(group["axis"], group["species"]) for group in state["groups"]
            if len(group["candidates"]) == VARIANTS and
            all((OUT / candidate["file"]).is_file() for candidate in group["candidates"])}
    if state.get("tier_height") != TIER_HEIGHT:
        state = {**state, "tier_height": TIER_HEIGHT, "started": time.time(), "groups": [], "failures": []}
        done.clear()
        write_manifest(state)
    if len(done) != len(state["groups"]):
        state["groups"] = [group for group in state["groups"] if (group["axis"], group["species"]) in done]
    pending = [job for job in jobs if identity(job) not in done]
    write_gallery(OUT, state["groups"], state["failures"], time.time() - state["started"])
    for index, job in enumerate(pending, 1):
        axis, species = identity(job)
        label = f"{axis}/{species}:"
        state["failures"] = [failure for failure in state["failures"] if not failure.startswith(label)]
        try:
            result = render_young(job)
        except (ValueError, RuntimeError, TimeoutError, OSError, KeyError) as error:
            failure = f"{label} {error}"
            print(f"FAILED {failure}", flush=True)
            state["failures"].append(failure)
            write_manifest(state)
            write_gallery(OUT, state["groups"], state["failures"], time.time() - state["started"])
            if isinstance(error, (urllib.error.URLError, TimeoutError)):
                return 1
        else:
            state["groups"].append(result)
            write_manifest(state)
            print(f"{len(state['groups'])}/148 {axis}/{species}", flush=True)
        if index % 5 == 0 or index == len(pending):
            write_gallery(OUT, state["groups"], state["failures"], time.time() - state["started"])
    write_gallery(OUT, state["groups"], state["failures"], time.time() - state["started"], final=True)
    return int(bool(state["failures"]))


if __name__ == "__main__":
    raise SystemExit(main())

"""Render mature flowering plants in six Garden theme colorways, plus reusable seasonal trees."""
from __future__ import annotations

import io
import json
import argparse
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

from render_catalog import PLANTS

HOST = "http://127.0.0.1:8188"
HERE = Path(__file__).resolve().parent
OUT = HERE / "theme-render"
GROUPS = {"meadow": "Meadow", "wetland": "Wetland", "hills": "Hills",
          "woodland": "Woodland", "rocky": "Rocky", "sandy": "Sandy"}
BATCH_SIZE = 8

# Foliage, then one main blossom color and one occasional second color. Listing
# four blossom colors made RD Flow 64 paint four-color single flowers, so each
# region now gets a single saturated main hue and keeps its foliage note.
THEME_COLOR = {
    "meadow": ("bright grass green", "magenta pink", "white"),
    "wetland": ("blue green and teal", "golden yellow", "royal blue"),
    "hills": ("muted olive and leaf green", "deep orange", "white"),
    "woodland": ("deep forest green", "rich purple", "bright yellow"),
    "rocky": ("sage green with cool blue gray accents", "scarlet red", "white"),
    "sandy": ("warm olive and sage green", "royal blue", "bright yellow"),
}

# Shape-only descriptions let the region color notes do the color work without palette locking.
SHAPES = {
    "lilac": "a tall shrub with several broad cone-shaped clusters of many small four-petaled blossoms",
    "forsythia": "a tall spreading shrub with long arching stems covered in tiny blossoms",
    "hydrangea": "a medium broad shrub with huge dense round globes made of many tiny flowers and broad leaves",
    "rose": "a medium leafy shrub with several large layered rosette flowers and toothed leaves",
    "spirea": "a medium cascading shrub with arching branches lined in continuous ribbons of tiny blossoms",
    "butterfly-bush": "a tall spreading shrub with open branches and slender upright flower spikes",
    "rhododendron": "a broad rounded shrub with very dense foliage and large open trumpet-shaped flowers",
    "smokebush": "a tall broad shrub with airy wispy clouds of fine plumes above rounded leaves",
    "buttonbush": "a medium rounded shrub with small spherical flower heads covered in fine projecting stamens",
    "bottlebrush": "a tall irregular shrub with sparse narrow leaves and bristly cylindrical flower clusters",
    "tiger-lily": "a tall upright lily with large recurved petals, dark spots and long dangling stamens",
    "sunflower": "a very tall upright flower with sparse leaves, a giant circular seed disk and radial petals",
    "tulip": "a medium narrow plant with several smooth upright cup-shaped blooms and long leaves",
    "daffodil": "a medium narrow plant with central trumpets surrounded by flat petals and sparse leaves",
    "iris": "a medium spreading plant with sword-like leaves and elaborate upright and drooping petals",
    "bluebells": "a short rounded plant with dense leaves and clusters of small drooping bell-shaped flowers",
    "daisy": "a medium spreading plant with sparse stems and flat radial petals around contrasting centers",
    "morning-glory": "a tall climbing vine with medium heart-shaped leaves and broad funnel-shaped flowers",
    "bleeding-heart": "a medium arching plant with rows of dangling heart-shaped blooms along curved stems",
    "foxglove": "a very tall narrow flower spike with dense leaves at the base and sparse leaves above, lined with hanging bells",
    "cherry-blossom": "a medium spreading tree with dark branching limbs covered densely in five-petaled blossoms",
    "magnolia": "a medium spreading tree with large individual cup-shaped blossoms among glossy leaves",
}

TREE_BASE = {
    "maple": "A mature maple tree with a tall rounded crown of broad lobed green leaves and a sturdy branching trunk.",
    "oak": "A mature oak tree with a thick gnarled trunk, spreading irregular branches and a broad crown of green leaves.",
    "weeping-willow": "A mature weeping willow with a broad crown and long dense curtains of narrow green leaves hanging from arching branches.",
    "birch": "A mature slender birch tree with bright white trunks marked by dark horizontal patches and an airy crown of small green leaves.",
    "spruce": "A mature spruce tree with very dense symmetrical triangular tiers of dark evergreen needles.",
    "pine": "A mature pine tree with a tall irregular trunk, horizontal branches and distinct clusters of long green needles.",
    "poplar": "A mature very tall poplar tree with a narrow column-shaped silhouette and dense upright green foliage.",
    "palm": "A mature tall palm tree with a bare curved brown trunk topped by sparse radiating green fronds.",
    "baobab": "A mature baobab tree with an enormous cylindrical gray-brown trunk and a flattened crown of sparse green foliage.",
}
# Fall notes keep at most two leaf colors; three read as confetti at 64x64.
TREE_SEASONS = {
    "maple": {"fall": "Its broad lobed leaves are scarlet and orange."},
    "oak": {"fall": "Its dense irregular leaves are warm russet and copper."},
    "weeping-willow": {"fall": "Its long hanging leaves are golden yellow."},
    "birch": {"fall": "Its airy leaves are golden yellow around the white marked trunks."},
    "poplar": {"fall": "Its narrow column of leaves is vivid golden yellow."},
    "spruce": {"snow": "Soft clean snow rests on each tier of dark green needles."},
    "pine": {"snow": "Soft clean snow rests on the horizontal branches between the dark green needle clusters."},
}


# The AJ1 map-tier view clause (RENDER_SPEC.md). Without it RD Flow 64 drifts to
# near top-down on dense round species like hydrangea, which cannot sit on the
# Garden's hex map; "side view" over-corrects into a flat elevation instead.
VIEW = "The view is front-facing, framing the whole {subject} from its base to its highest leaf."
TREE_TAIL = (" Shown alone and whole. " + VIEW.format(subject="tree") +
             " Vivid natural colors, crisp hard-edged shading, dark outlines, transparent background.")


def season_base(slug, season):
    """Fall notes recolor the leaves, so the base must not also call them green."""
    base = TREE_BASE[slug]
    return base.replace(" green ", " ") if season == "fall" else base


def make_jobs():
    jobs = []
    for plant in PLANTS:
        name, slug, group, _form, _details = plant
        if slug in SHAPES:
            for theme, theme_name in GROUPS.items():
                foliage, main, second = THEME_COLOR[theme]
                caption = (f"A mature {name}, shown alone and whole. {SHAPES[slug]}. "
                           f"For a {theme_name.lower()} garden, use {foliage} foliage "
                           f"and {main} blossoms, with only a few {second}. "
                           f"Full healthy growth. {VIEW.format(subject='plant')} "
                           "Clear silhouette, vivid natural colors, dark outlines, "
                           "crisp hard-edged shading, transparent background.")
                jobs.append({"name": name, "slug": slug, "category": group.lower(),
                             "theme": theme, "season": "", "caption": caption})
        elif group == "Trees":
            jobs.append({"name": name, "slug": slug, "category": "trees", "theme": "shared",
                         "season": "natural", "caption": TREE_BASE[slug] + TREE_TAIL})
            for season, note in TREE_SEASONS.get(slug, {}).items():
                jobs.append({"name": name, "slug": slug, "category": "trees", "theme": "shared",
                             "season": season, "caption": season_base(slug, season) + " " + note + TREE_TAIL})
    return jobs


def api(path, payload=None, timeout=30):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(HOST + path, data=data, method="POST" if data else "GET",
                                headers={"Content-Type": "application/json"} if data else {})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return json.loads(response.read())


def wait(prompt_id):
    while True:
        entry = api(f"/history/{prompt_id}").get(prompt_id)
        if entry and (entry.get("status", {}).get("completed") or "outputs" in entry):
            if entry.get("status", {}).get("status_str") == "error":
                raise RuntimeError(f"ComfyUI prompt {prompt_id} failed: {entry['status']}")
            return entry
        time.sleep(2)


def output_dir(job):
    if job["category"] == "trees" and job["season"]:
        return OUT / "trees" / job["slug"] / job["season"]
    return OUT / job["category"] / job["theme"] / job["slug"]


def render(job, index):
    dest = output_dir(job)
    dest.mkdir(parents=True, exist_ok=True)
    if all((dest / f"v{variant}.png").is_file() for variant in range(1, BATCH_SIZE + 1)):
        return {**job, "seed": 92000 + index * 100, "count": BATCH_SIZE, "skipped": True}
    seed = 92000 + index * 100
    graph = {
        "loader": {"class_type": "RDFlow64Loader", "inputs": {
            "text_device": "auto", "model_device": "auto", "precision": "auto"}},
        "generate": {"class_type": "RDFlow64Generate", "inputs": {
            "rd_flow_64": ["loader", 0], "caption": job["caption"], "seed": seed,
            "batch_size": BATCH_SIZE, "background": "transparent", "steps": 16,
            "guidance": 4, "scale": 1, "palette": ""}},
        "save": {"class_type": "SaveImage", "inputs": {
            "images": ["generate", 3], "filename_prefix": f"theme_{job['slug']}_{job['theme']}_{job['season'] or 'color'}"}},
    }
    prompt_id = api("/prompt", {"prompt": graph, "client_id": "garden-theme-catalog"})["prompt_id"]
    entry = wait(prompt_id)
    for variant, meta in enumerate(entry["outputs"]["save"]["images"], 1):
        query = urllib.parse.urlencode({"filename": meta["filename"],
            "subfolder": meta.get("subfolder", ""), "type": meta.get("type", "output")})
        with urllib.request.urlopen(HOST + "/view?" + query, timeout=30) as response:
            image = Image.open(io.BytesIO(response.read())).convert("RGBA")
        if image.size != (64, 64) or image.getchannel("A").getextrema() == (255, 255):
            raise ValueError(f"{job['name']} {job['theme']} v{variant}: expected transparent 64x64 RGBA, got {image.size}")
        image.save(dest / f"v{variant}.png")
    return {**job, "seed": seed, "count": BATCH_SIZE, "skipped": False}


def write_gallery(jobs, completed):
    done = {(r["category"], r["theme"], r["slug"], r["season"]) for r in completed}
    sections = []
    for category, label in (("bushes", "Bushes"), ("flowers", "Flowers"), ("trees", "Trees")):
        cards = []
        for job in jobs:
            if job["category"] != category:
                continue
            key = (category, job["theme"], job["slug"], job["season"])
            if category == "trees" and job["season"]:
                path = f"trees/{job['slug']}/{job['season']}"
                sub = f"{job['name']} · {job['season']}"
            else:
                path = f"{category}/{job['theme']}/{job['slug']}"
                sub = f"{job['name']} · {GROUPS[job['theme']]}" if job["theme"] != "shared" else job['name']
            state = "ready" if key in done else "queued"
            variants = "".join(
                f'<a href="{path}/v{v}.png"><img loading="lazy" src="{path}/v{v}.png" alt="{sub}, variant {v}"><small>{"v1 · selected" if v == 1 else f"v{v}"}</small></a>'
                for v in range(1, BATCH_SIZE + 1)) if state == "ready" else '<p class="queued">Queued</p>'
            cards.append(f'<article data-state="{state}"><h3>{sub}</h3><div class="variants">{variants}</div></article>')
        sections.append(f'<section id="{category}"><h2>{label}</h2><div class="grid">{"".join(cards)}</div></section>')
    page = '''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>JBQ Garden — themed mature plants</title>
<style>body{font:16px system-ui,sans-serif;margin:24px;background:#17221b;color:#f1f5e9}h1{margin-bottom:4px}p,small{color:#c7d2c5}nav{position:sticky;top:0;background:#17221b;padding:12px 0;z-index:2}nav a{color:#b9e986;margin-right:18px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:14px}article{background:#243328;border:1px solid #465c49;border-radius:10px;padding:12px}h3{margin:0 0 9px;font-size:17px}.variants{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}.variants a{display:block;text-align:center;color:#d9e8d4}.variants img{width:100%;aspect-ratio:1;object-fit:contain;image-rendering:pixelated;background:#303c35;border-radius:5px}.variants small{display:block}.queued{grid-column:1/-1;background:#303c35;padding:16px;border-radius:5px;text-align:center}section{scroll-margin-top:55px;margin:30px 0}body[data-filter="ready"] article[data-state="queued"]{display:none}</style>
<h1>JBQ Garden: themed mature art</h1><p>Four unrestricted-color RD Flow 64 variants per flowering species and theme; reusable natural, fall and snow tree variants too. Variant v1 is currently integrated in the game. Click any candidate to open it at 64×64.</p><nav><a href="#bushes">Bushes</a><a href="#flowers">Flowers</a><a href="#trees">Trees</a><button onclick="document.body.dataset.filter=document.body.dataset.filter?'':'ready'">Toggle queued</button></nav>__SECTIONS__</html>'''
    (OUT / "index.html").write_text(page.replace("__SECTIONS__", "".join(sections)), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, help="render only the first N jobs (useful for prompt checks)")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = make_jobs()
    if args.limit is not None:
        jobs = jobs[:max(0, args.limit)]
    (OUT / "jobs.json").write_text(json.dumps(jobs, indent=2), encoding="utf-8")
    state_path = OUT / "manifest.json"
    completed = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else []
    completed_keys = {(r["category"], r["theme"], r["slug"], r["season"]) for r in completed}
    write_gallery(jobs, completed)
    for index, job in enumerate(jobs):
        key = (job["category"], job["theme"], job["slug"], job["season"])
        if key in completed_keys:
            continue
        result = render(job, index)
        completed.append(result)
        completed_keys.add(key)
        state_path.write_text(json.dumps(completed, indent=2), encoding="utf-8")
        write_gallery(jobs, completed)
        print(f"DONE {len(completed)}/{len(jobs)}: {job['category']} / {job['name']} / {job['theme'] or job['season']}", flush=True)
    print(f"COMPLETE: {len(completed)} jobs, {sum(x['count'] for x in completed)} variants in {OUT}", flush=True)


if __name__ == "__main__":
    main()

"""Render four mature variants for the JBQ Garden plant catalog via local ComfyUI."""
import io
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

HOST = "http://127.0.0.1:8188"
HERE = Path(__file__).resolve().parent
GALLERY = HERE / "gallery"
BATCH = 4

# name, slug, group, defining form, natural color cues
PLANTS = [
    ("Lilac", "lilac", "Bushes", "a tall shrub with several broad cone-shaped flower clusters", "purple and lavender blossoms with green leaves"),
    ("Forsythia", "forsythia", "Bushes", "a tall spreading shrub with long arching stems", "many tiny bright yellow blossoms spaced along sparse green stems"),
    ("Hydrangea", "hydrangea", "Bushes", "a medium-height broad shrub", "huge dense round globes made of many small blue, violet and pink flowers among broad green leaves"),
    ("Rose", "rose", "Bushes", "a medium-height leafy shrub", "several layered red and pink rosette blooms among rich green leaves"),
    ("Spirea", "spirea", "Bushes", "a medium-height cascading shrub with arching branches", "continuous ribbons of tiny white and pale pink blossoms along the branches"),
    ("Butterfly Bush", "butterfly-bush", "Bushes", "a tall spreading shrub with open branches", "slender upright purple flower spikes with sparse green leaves"),
    ("Rhododendron", "rhododendron", "Bushes", "a broad rounded shrub with very dense foliage", "large open pink and magenta trumpet-shaped flowers among dark green leaves"),
    ("Smokebush", "smokebush", "Bushes", "a tall broad shrub", "airy wispy clouds of smoky mauve-purple plumes above rounded green leaves"),
    ("Buttonbush", "buttonbush", "Bushes", "a medium rounded shrub", "small white spherical flower heads covered in fine projecting spikes among green leaves"),
    ("Bottlebrush", "bottlebrush", "Bushes", "a tall irregular shrub with sparse narrow leaves", "bright red bristly cylindrical flowers clustered along its branches"),
    ("Tiger Lily", "tiger-lily", "Flowers", "a tall upright lily", "large orange recurved petals covered with dark spots and long dangling stamens"),
    ("Sunflower", "sunflower", "Flowers", "a very tall upright flower with a sturdy stem and sparse leaves", "one giant circular dark brown seed disk surrounded by broad golden yellow radial petals"),
    ("Tulip", "tulip", "Flowers", "a medium-height narrow plant with sparse long leaves", "several upright red tulip cups, smooth and clearly shaped"),
    ("Daffodil", "daffodil", "Flowers", "a medium-height narrow plant with sparse leaves", "yellow central trumpets surrounded by flat yellow petals"),
    ("Iris", "iris", "Flowers", "a medium-height spreading plant with upright sword-shaped leaves", "elaborate purple and blue flowers with upright petals and softly drooping petals"),
    ("Bluebells", "bluebells", "Flowers", "a short rounded plant with dense leaves", "clusters of small drooping cobalt blue bell-shaped flowers"),
    ("Daisy", "daisy", "Flowers", "a medium-height spreading plant with sparse stems and leaves", "flat white radial petals around bright golden yellow centers"),
    ("Morning Glory", "morning-glory", "Flowers", "a tall climbing vine with medium heart-shaped leaves", "broad blue and violet funnel-shaped flowers among the climbing stems"),
    ("Bleeding Heart", "bleeding-heart", "Flowers", "a medium-height arching plant with leafy stems", "rows of dangling pink heart-shaped flowers along graceful curved stems"),
    ("Foxglove", "foxglove", "Flowers", "a very tall narrow flower spike with dense leaves at the base and sparse leaves above", "a vertical column of hanging pink and purple bells with small dark spots inside"),
    ("Maple", "maple", "Trees", "a tall tree with a rounded dense crown", "many broad, clearly lobed green maple leaves"),
    ("Oak", "oak", "Trees", "a tall wide tree with a thick trunk", "gnarled spreading branches and a dense irregular crown of broad green oak leaves"),
    ("Weeping Willow", "weeping-willow", "Trees", "a tall tree with a graceful broad crown", "long dense curtains of narrow green foliage hanging from arching branches"),
    ("Birch", "birch", "Trees", "a tall slender tree with an airy sparse crown", "bright white trunks marked with short dark horizontal patches and small green leaves"),
    ("Spruce", "spruce", "Trees", "a tall evergreen tree", "very dense symmetrical triangular tiers of dark green needles"),
    ("Pine", "pine", "Trees", "a very tall irregular evergreen", "horizontal branches with distinct clustered tufts of long green needles"),
    ("Cherry Blossom", "cherry-blossom", "Trees", "a medium-height spreading tree", "dark branching limbs covered densely in soft pink and pale rose blossoms"),
    ("Magnolia", "magnolia", "Trees", "a medium-height spreading tree", "large individual white and pale pink cup-shaped blossoms among glossy green leaves"),
    ("Poplar", "poplar", "Trees", "a very tall narrow column-shaped tree", "dense upright green foliage hugging the vertical silhouette"),
    ("Palm", "palm", "Trees", "a tall narrow tropical tree", "a bare curved brown trunk topped by sparse radiating green fronds"),
    ("Baobab", "baobab", "Trees", "a tall massive tree", "an enormous cylindrical gray-brown trunk with a flattened crown of sparse green foliage"),
]


def caption_for(plant):
    name, _, _, form, details = plant
    return (f"A mature {name}, shown alone and whole. It is {form}. It has {details}. "
            "The plant fills most of the frame, with a clear silhouette, vivid natural colors, "
            "dark outlines and crisp hard-edged shading. Transparent background.")


def request(path, payload=None, timeout=30):
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(HOST + path, data=data, method="POST" if data else "GET",
                                headers={"Content-Type": "application/json"} if data else {})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        raw = response.read()
    return json.loads(raw) if payload is not None or path != "/queue" else json.loads(raw)


def wait_for(prompt_id):
    while True:
        history = request(f"/history/{prompt_id}")
        entry = history.get(prompt_id)
        if entry and (entry.get("status", {}).get("completed") or "outputs" in entry):
            if entry.get("status", {}).get("status_str") == "error":
                raise RuntimeError(f"ComfyUI job failed: {entry['status']}")
            return entry
        time.sleep(2)


def render_one(plant, index):
    name, slug, group, _, _ = plant
    seed = 91000 + index * 100
    graph = {
        "loader": {"class_type": "RDFlow64Loader", "inputs": {
            "text_device": "auto", "model_device": "auto", "precision": "auto"}},
        "generate": {"class_type": "RDFlow64Generate", "inputs": {
            "rd_flow_64": ["loader", 0], "caption": caption_for(plant), "seed": seed,
            "batch_size": BATCH, "background": "transparent", "steps": 16,
            "guidance": 4, "scale": 1, "palette": ""}},
        "save": {"class_type": "SaveImage", "inputs": {
            "images": ["generate", 3], "filename_prefix": f"garden_mature_{slug}"}},
    }
    started = time.monotonic()
    prompt_id = request("/prompt", {"prompt": graph, "client_id": "garden-mature-catalog"})["prompt_id"]
    entry = wait_for(prompt_id)
    images = entry["outputs"]["save"]["images"]
    dest = GALLERY / group.lower().replace(" ", "-") / slug
    dest.mkdir(parents=True, exist_ok=True)
    for variant, meta in enumerate(images, 1):
        query = urllib.parse.urlencode({"filename": meta["filename"],
            "subfolder": meta.get("subfolder", ""), "type": meta.get("type", "output")})
        with urllib.request.urlopen(HOST + "/view?" + query, timeout=30) as response:
            image = Image.open(io.BytesIO(response.read())).convert("RGBA")
        if image.size != (64, 64):
            raise ValueError(f"{name} variant {variant}: got {image.size}, expected 64x64")
        image.save(dest / f"v{variant}.png")
    return {"name": name, "slug": slug, "group": group, "count": len(images),
            "seed": seed, "caption": caption_for(plant),
            "seconds": round(time.monotonic() - started, 1)}


def write_gallery(manifest):
    rows = []
    for group in ("Bushes", "Flowers", "Trees"):
        plants = [item for item in manifest if item["group"] == group]
        cards = []
        for plant in plants:
            slug = plant["slug"]
            folder = group.lower()
            images = "".join(
                f'<a href="{folder}/{slug}/v{v}.png"><img loading="lazy" src="{folder}/{slug}/v{v}.png" alt="{plant["name"]}, mature variant {v}"><small>v{v}</small></a>'
                for v in range(1, BATCH + 1))
            cards.append(f'<article><h3>{plant["name"]}</h3><div class="variants">{images}</div><details><summary>Prompt</summary><p>{plant["caption"]}</p></details></article>')
        rows.append(f'<section id="{group.lower()}"><h2>{group} ({len(plants)})</h2><div class="grid">{"".join(cards)}</div></section>')
    page = '''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>JBQ Garden — mature plant renders</title>
<style>body{font:16px system-ui,sans-serif;margin:24px;background:#17221b;color:#f1f5e9}h1{margin-bottom:4px}p,small{color:#c7d2c5}nav{position:sticky;top:0;background:#17221b;padding:12px 0;z-index:2}nav a{color:#b9e986;margin-right:18px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}article{background:#243328;border:1px solid #465c49;border-radius:10px;padding:14px}h3{margin:0 0 10px}.variants{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.variants a{display:block;text-align:center;color:#d9e8d4}.variants img{width:100%;aspect-ratio:1;object-fit:contain;image-rendering:pixelated;background:#303c35;border-radius:6px}.variants small{display:block}details{margin-top:10px;font-size:13px}section{scroll-margin-top:55px;margin:30px 0}</style>
<h1>JBQ Garden: mature plant renders</h1><p>Four unrestricted-color RD Flow 64 variants per plant. Click a variant to open it at native 64×64.</p><nav><a href="#bushes">Bushes</a><a href="#flowers">Flowers</a><a href="#trees">Trees</a></nav>__SECTIONS__</html>'''
    (GALLERY / "index.html").write_text(page.replace("__SECTIONS__", "".join(rows)), encoding="utf-8")


def main():
    GALLERY.mkdir(parents=True, exist_ok=True)
    write_gallery([{"name": n, "slug": s, "group": g, "caption": caption_for(p)}
                   for p in PLANTS for n, s, g in [(p[0], p[1], p[2])]])
    results = []
    total = len(PLANTS)
    for idx, plant in enumerate(PLANTS):
        result = render_one(plant, idx)
        results.append(result)
        (GALLERY / "manifest.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
        write_gallery(results)
        print(f"DONE {len(results)}/{total}: {result['group']} — {result['name']} ({result['count']} variants, {result['seconds']}s)", flush=True)
    print(f"COMPLETE: {len(results)} plants, {sum(x['count'] for x in results)} images at {GALLERY}", flush=True)


if __name__ == "__main__":
    main()

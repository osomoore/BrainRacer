"""Render four pixel-art candidates for each JBQ Garden action icon."""
import io
import json
from pathlib import Path

from PIL import Image

from render import fetch_images, submit, wait_for_history

HERE = Path(__file__).resolve().parent
OUT = HERE / "action-icons"
BATCH = 4
ICONS = [
    ("settings", "Three horizontal menu bars, evenly spaced, centered, simple bold icon"),
    ("advance-day", "A small round clock face with two clear hands pointing to the next day, simple bold icon"),
    ("cultivate", "A short garden shovel blade pressed into a small mound of dark soil, handle angled upward, simple bold icon"),
    ("replant", "A gardener's hand gently pulling a small leafy plant upward from a little patch of soil, roots visible, simple bold icon"),
    ("water", "A classic watering can tilted with a short stream of water drops falling from its spout, simple bold icon"),
    ("collect-seeds", "A small open seed pouch with a few distinct seeds spilling out, simple bold icon"),
    ("settings-retry", "Exactly three short, straight, thick horizontal golden yellow lines stacked vertically with equal spacing, each the same length, a clean hamburger menu symbol. Nothing else in the image."),
]

def caption(desc):
    return (f"A standalone pixel art game UI icon of {desc.lower()}. "
        "Centered and fully visible, occupying most of the square frame. "
        "Warm garden palette: leaf green, golden yellow, terracotta, dark soil brown, "
        "small cream highlights. Thick dark brown outlines, crisp hard-edged pixel shading, "
        "high contrast, no text, no letters, no border, transparent background.")

def render(index, name, desc):
    seed = 94200 + index * 100
    graph = {
        "loader": {
            "class_type": "RDFlow64Loader",
            "inputs": {"text_device": "auto", "model_device": "auto", "precision": "auto"},
        },
        "generate": {
            "class_type": "RDFlow64Generate",
            "inputs": {
                "rd_flow_64": ["loader", 0], "caption": caption(desc), "seed": seed,
                "batch_size": BATCH, "background": "transparent", "steps": 16,
                "guidance": 4, "scale": 1, "palette": "",
            },
        },
        "save": {
            "class_type": "SaveImage",
            "inputs": {"images": ["generate", 3], "filename_prefix": f"garden_action_{name}"},
        },
    }
    prompt_id = submit(graph)
    images = fetch_images(wait_for_history(prompt_id))
    if len(images) != BATCH:
        raise ValueError(f"{name}: expected {BATCH} candidates, received {len(images)}")
    dest = OUT / name
    dest.mkdir(parents=True, exist_ok=True)
    candidates = []
    for index, png in enumerate(images, 1):
        with Image.open(io.BytesIO(png)) as source:
            image = source.convert("RGBA")
        if image.size != (64, 64):
            raise ValueError(f"{name} candidate {index}: {image.size}")
        path = dest / f"v{index}.png"
        image.save(path)
        candidates.append(path.relative_to(OUT).as_posix())
    return {"key": name, "seed": seed, "caption": caption(desc),
            "prompt_id": prompt_id, "candidates": candidates}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []
    for i, (name, desc) in enumerate(ICONS):
        row = render(i, name, desc)
        rows.append(row)
        (OUT / "manifest.json").write_text(json.dumps(rows, indent=2) + "\n", encoding="utf-8")
        print(f"DONE {name}: {len(row['candidates'])} candidates",flush=True)
    print(f"COMPLETE {len(rows)} icon groups at {OUT}",flush=True)

if __name__ == "__main__":
    main()

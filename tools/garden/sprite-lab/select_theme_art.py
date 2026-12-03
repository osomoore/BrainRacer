"""Choose a reviewable RD64 candidate and prepare the importer source tree.

Default selection is v1. Non-flowering trees reuse their natural image, with
autumn variants in Hills/Woodland and available snow variants in Rocky.
"""
import argparse
import json
import shutil
from pathlib import Path

from render_catalog import PLANTS
from render_theme_catalog import GROUPS, SHAPES, TREE_SEASONS

HERE = Path(__file__).resolve().parent
ROOT = HERE / "theme-render"
THEMES = list(GROUPS)


def tree_season(slug: str, theme: str) -> str:
    options = TREE_SEASONS.get(slug, {})
    if theme == "rocky" and "snow" in options:
        return "snow"
    if theme in ("hills", "woodland") and "fall" in options:
        return "fall"
    return "natural"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--variant", type=int, default=1, choices=(1, 2, 3, 4))
    args = parser.parse_args()
    selected = ROOT / "selected"
    selections = []
    copied = 0
    for name, slug, group, _form, _details in PLANTS:
        category = {"Bushes": "shrub", "Flowers": "flower", "Trees": "tree"}[group]
        for theme in THEMES:
            if slug in SHAPES:
                source = ROOT / group.lower() / theme / slug / f"v{args.variant}.png"
            else:
                season = tree_season(slug, theme)
                source = ROOT / "trees" / slug / season / f"v{args.variant}.png"
                if not source.exists():
                    source = ROOT / "trees" / slug / "natural" / f"v{args.variant}.png"
            if not source.is_file():
                raise FileNotFoundError(f"Missing candidate for {name}/{theme}: {source}")
            target = selected / theme / category / f"{slug}.png"
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
            copied += 1
        selections.append({"category": category, "species": slug, "themes": THEMES})
    (ROOT / "selected_manifest.json").write_text(json.dumps({"selections": selections}, indent=2), encoding="utf-8")
    print(f"Prepared {copied} species/theme source images ({len(selections)} species, variant v{args.variant}).")
    print(f"Importer input root: {selected}")
    print(f"Importer manifest: {ROOT / 'selected_manifest.json'}")


if __name__ == "__main__":
    main()

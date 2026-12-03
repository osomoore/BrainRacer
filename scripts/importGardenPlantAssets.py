#!/usr/bin/env python3
"""Import approved transparent garden plant art into variant-addressed map tiers.

Manifest JSON schema::

    {
      "selections": [
        {"category": "flower", "species": "daisy", "themes": ["meadow", "hills"]}
      ]
    }

Flower and shrub sources are INPUT_ROOT/<plural-category>/<theme>/<species>/vN.png.
Tree sources are INPUT_ROOT/trees/<species>/natural/vN.png. Outputs are 64x64
masters at garden/plants/mature/map/<axis>/<species>/vN.png; panel art is scaled
from these masters at runtime.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path
from typing import Any

THEMES = {"meadow", "wetland", "hills", "woodland", "rocky", "sandy"}
INPUT_CATEGORIES = {"flower": "flowers", "shrub": "bushes", "tree": "trees"}
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def parse_manifest(path: Path) -> list[tuple[str, str, str, str]]:
    try:
        data: Any = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"cannot read manifest {path}: {exc}") from exc
    if not isinstance(data, dict) or not isinstance(data.get("selections"), list):
        raise ValueError("manifest must be an object with a 'selections' array")
    rows: list[tuple[str, str, str, str]] = []
    seen: set[tuple[str, str, str, str]] = set()
    for index, item in enumerate(data["selections"]):
        if not isinstance(item, dict):
            raise ValueError(f"selections[{index}] must be an object")
        category, species, themes = item.get("category"), item.get("species"), item.get("themes")
        if not isinstance(category, str) or not category.strip():
            raise ValueError(f"selections[{index}].category must be a non-empty string")
        if category.strip() not in INPUT_CATEGORIES:
            raise ValueError(f"selections[{index}].category must be one of the singular directory names: {', '.join(sorted(INPUT_CATEGORIES))}")
        if not isinstance(species, str) or not species.strip():
            raise ValueError(f"selections[{index}].species must be a non-empty string")
        if not SLUG.fullmatch(category.strip()) or not SLUG.fullmatch(species.strip()):
            raise ValueError(f"selections[{index}] category and species must be lowercase slugs (letters, digits, and single hyphens)")
        if not isinstance(themes, list) or not themes:
            raise ValueError(f"selections[{index}].themes must be a non-empty array")
        for theme in themes:
            axis = "natural" if category == "tree" and species not in {"cherry-blossom", "magnolia"} else theme
            if axis not in THEMES and axis != "natural":
                raise ValueError(f"selections[{index}] has invalid theme {axis!r}")
            row = (axis, category.strip(), species.strip(), str(theme))
            if row not in seen:
                seen.add(row)
                rows.append(row)
    if not rows:
        raise ValueError("manifest contains no plant assets")
    return rows


def validate_source(path: Path) -> None:
    try:
        from PIL import Image
    except ImportError as exc:
        raise RuntimeError("Pillow is required; install it with: python -m pip install Pillow") from exc
    if not path.is_file():
        raise ValueError(f"missing source asset: {path}")
    try:
        with Image.open(path) as image:
            if image.format != "PNG":
                raise ValueError(f"source must be PNG (lossless): {path}")
            if image.size != (64, 64):
                raise ValueError(f"source must be 64x64 pixels, got {image.width}x{image.height}: {path}")
            if image.mode != "RGBA":
                raise ValueError(f"source must be RGBA with transparency: {path} (mode is {image.mode})")
            image.load()
    except (OSError, SyntaxError) as exc:
        raise ValueError(f"invalid PNG source {path}: {exc}") from exc


def import_assets(rows: list[tuple[str, str, str, str]], input_root: Path, output_root: Path) -> int:
    try:
        from PIL import Image
        from PIL.Image import Resampling
    except ImportError as exc:
        raise RuntimeError("Pillow is required; install it with: python -m pip install Pillow") from exc
    for axis, category, species, source_axis in rows:
        if category == "tree" and species not in {"cherry-blossom", "magnolia"}:
            tree_root = input_root / "trees" / species
            axes = sorted(path.name for path in tree_root.iterdir() if path.is_dir())
            sources = [(tree_root / tree_axis, tree_axis) for tree_axis in axes]
        else:
            sources = [(input_root / INPUT_CATEGORIES[category] / source_axis / species, axis)]
        for source_folder, output_axis in sources:
            for variant in range(1, 5):
                source = source_folder / f"v{variant}.png"
                validate_source(source)
                map_path = output_root / "garden" / "plants" / "mature" / "map" / output_axis / species / f"v{variant}.png"
                map_path.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, map_path)
    return len(rows)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, help="JSON selection manifest")
    parser.add_argument("input_root", type=Path, help="root containing theme/category/species PNGs")
    parser.add_argument("output_root", type=Path, help="public directory receiving garden/plants paths")
    args = parser.parse_args()
    try:
        rows = parse_manifest(args.manifest)
        count = import_assets(rows, args.input_root, args.output_root)
    except (ValueError, RuntimeError) as exc:
        print(f"garden plant asset import failed: {exc}", file=sys.stderr)
        return 1
    print(f"Imported {count} plant asset selections as four mature map variants each.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

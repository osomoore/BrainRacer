#!/usr/bin/env python3
"""Import approved transparent garden plant art into map and panel tiers.

Manifest JSON schema::

    {
      "selections": [
        {"category": "flower", "species": "daisy", "themes": ["meadow", "hills"]}
      ]
    }

Each source is read from INPUT_ROOT/<theme>/<category>/<species>.png. For every
selection the original RGBA 64x64 PNG is copied byte-for-byte to
OUTPUT_ROOT/garden/plants/mature/map/<theme>/<species>.png. A 4x nearest-neighbor
enlargement is written to the matching panel path. OUTPUT_ROOT is typically the
project's public directory. PNG is the only accepted input and output format.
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
INPUT_CATEGORIES = {"flower", "shrub", "tree"}
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def parse_manifest(path: Path) -> list[tuple[str, str, str]]:
    try:
        data: Any = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"cannot read manifest {path}: {exc}") from exc
    if not isinstance(data, dict) or not isinstance(data.get("selections"), list):
        raise ValueError("manifest must be an object with a 'selections' array")
    rows: list[tuple[str, str, str]] = []
    seen: set[tuple[str, str, str]] = set()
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
            if theme not in THEMES:
                raise ValueError(f"selections[{index}] has invalid theme {theme!r}; expected one of {', '.join(sorted(THEMES))}")
            row = (theme, category.strip(), species.strip())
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


def import_assets(rows: list[tuple[str, str, str]], input_root: Path, output_root: Path) -> int:
    try:
        from PIL import Image
        from PIL.Image import Resampling
    except ImportError as exc:
        raise RuntimeError("Pillow is required; install it with: python -m pip install Pillow") from exc
    for theme, category, species in rows:
        source = input_root / theme / category / f"{species}.png"
        validate_source(source)
        map_path = output_root / "garden" / "plants" / "mature" / "map" / theme / f"{species}.png"
        panel_path = output_root / "garden" / "plants" / "mature" / "panel" / theme / f"{species}.png"
        map_path.parent.mkdir(parents=True, exist_ok=True)
        panel_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, map_path)
        with Image.open(source) as image:
            image.resize((256, 256), Resampling.NEAREST).save(panel_path, format="PNG")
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
    print(f"Imported {count} plant asset selection(s) as map and panel PNGs.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

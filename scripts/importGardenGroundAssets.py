#!/usr/bin/env python3
"""Import the reviewed garden ground textures into variant-addressed public assets.

The picker exports ``picks.json`` with four render IDs per theme/state pair.
Render IDs such as ``r4/07`` resolve under INPUT_ROOT/<theme>/<state>/.
Outputs are written to public/garden/ground/<theme>/<state>/vN.png.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path
from typing import Any

THEMES = {"meadow", "wetland", "hills", "woodland", "rocky", "sandy", "yard"}
STATES = {"wild", "cleared"}
PICK_FORMAT = "jbq-garden-ground-picker-v2"
RENDER_ID = re.compile(r"^r[1-9][0-9]*/(?:0[1-9]|[1-9][0-9]*)$")


def parse_picks(path: Path) -> list[tuple[str, str, str]]:
    try:
        data: Any = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"cannot read picks file {path}: {exc}") from exc
    if not isinstance(data, dict) or data.get("format") != PICK_FORMAT:
        raise ValueError(f"picks file must use format {PICK_FORMAT!r}")
    picks = data.get("picks")
    if not isinstance(picks, dict):
        raise ValueError("picks file must contain a 'picks' object")
    expected = {f"{theme}/{state}" for theme in THEMES for state in STATES}
    if set(picks) != expected:
        missing, extra = sorted(expected - set(picks)), sorted(set(picks) - expected)
        raise ValueError(f"picks must cover every theme/state pair (missing={missing}, extra={extra})")
    rows: list[tuple[str, str, str]] = []
    for key in sorted(expected):
        selected = picks[key]
        if not isinstance(selected, list) or len(selected) != 4:
            raise ValueError(f"picks[{key!r}] must contain exactly four render IDs")
        if any(not isinstance(item, str) or not RENDER_ID.fullmatch(item) for item in selected):
            raise ValueError(f"picks[{key!r}] contains an invalid render ID")
        if len(set(selected)) != 4:
            raise ValueError(f"picks[{key!r}] contains duplicate render IDs")
        theme, state = key.split("/")
        rows.extend((theme, state, render_id) for render_id in selected)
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
            if image.mode not in {"RGB", "RGBA"}:
                raise ValueError(f"source must be RGB or RGBA: {path} (mode is {image.mode})")
            if image.mode == "RGBA" and image.getchannel("A").getextrema() != (255, 255):
                raise ValueError(f"source must be fully opaque: {path}")
            image.load()
    except (OSError, SyntaxError) as exc:
        raise ValueError(f"invalid PNG source {path}: {exc}") from exc


def import_assets(rows: list[tuple[str, str, str]], input_root: Path, output_root: Path) -> int:
    for theme, state, render_id in rows:
        source = input_root / theme / state / f"{render_id}.png"
        validate_source(source)
    counts: dict[tuple[str, str], int] = {}
    for theme, state, render_id in rows:
        pair = (theme, state)
        variant = counts.get(pair, 0) + 1
        counts[pair] = variant
        source = input_root / theme / state / f"{render_id}.png"
        destination = output_root / "public" / "garden" / "ground" / theme / state / f"v{variant}.png"
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)
    return len(rows)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("picks", type=Path, help="ground picker picks.json")
    parser.add_argument("input_root", type=Path, help="renders directory containing theme/state/render PNGs")
    parser.add_argument("output_root", type=Path, help="repository root receiving public/garden/ground paths")
    args = parser.parse_args()
    try:
        rows = parse_picks(args.picks)
        count = import_assets(rows, args.input_root, args.output_root)
    except (ValueError, RuntimeError) as exc:
        print(f"garden ground asset import failed: {exc}", file=sys.stderr)
        return 1
    print(f"Imported {count} selected ground textures (four variants per theme/state).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

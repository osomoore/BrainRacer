#!/usr/bin/env python3
"""Import selected garden plant PNGs from sprite-lab selection manifests.

Run with the young and mature selected manifests, their respective render roots,
and the repository root. Each stage's map tree is replaced atomically after all
selected files have passed validation; other tiers are left untouched.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path, PurePosixPath
from typing import Any

SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
SCHEMAS = {"garden-young-picks/v1": "young", "garden-mature-picks/v1": "mature"}


def load_manifest(path: Path) -> tuple[str, list[tuple[str, str, int, Path]]]:
    try:
        data: Any = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"cannot read manifest {path}: {exc}") from exc
    if not isinstance(data, dict) or data.get("schema") not in SCHEMAS or not isinstance(data.get("groups"), list):
        raise ValueError("manifest must have a supported garden pick schema and a groups array")
    stage = SCHEMAS[data["schema"]]
    selected: list[tuple[str, str, int, Path]] = []
    seen: set[tuple[str, str, int]] = set()
    for gi, group in enumerate(data["groups"]):
        if not isinstance(group, dict):
            raise ValueError(f"groups[{gi}] must be an object")
        axis, species, candidates = group.get("axis"), group.get("species"), group.get("candidates")
        if not isinstance(axis, str) or not SLUG.fullmatch(axis) or not isinstance(species, str) or not SLUG.fullmatch(species):
            raise ValueError(f"groups[{gi}] has an invalid axis or species slug")
        if not isinstance(candidates, list) or len(candidates) != 4:
            raise ValueError(f"groups[{gi}] must contain exactly four selected candidates")
        for output_variant, candidate in enumerate(candidates, 1):
            if not isinstance(candidate, dict) or type(candidate.get("variant")) is not int or candidate["variant"] < 1:
                raise ValueError(f"groups[{gi}] has an invalid candidate variant")
            rel = candidate.get("file")
            if not isinstance(rel, str):
                raise ValueError(f"groups[{gi}] candidate file must be a relative POSIX path")
            p = PurePosixPath(rel)
            parts = p.parts
            expected_parts = 3 if data["schema"] == "garden-young-picks/v1" else 4
            ornamental_tree = expected_parts == 4 and parts[0] == "trees" and species in {"cherry-blossom", "magnolia"}
            species_part = parts[-2] if expected_parts == 3 or ornamental_tree or parts[0] != "trees" else parts[-3]
            if p.is_absolute() or ".." in parts or len(parts) != expected_parts or parts[-1] != f"v{candidate['variant']}.png" or species_part != species:
                raise ValueError(f"groups[{gi}] candidate file has an invalid path: {rel}")
            prefix, file_axis = ("", parts[0]) if expected_parts == 3 else (parts[0], parts[1] if ornamental_tree or parts[0] != "trees" else parts[2])
            if prefix and prefix not in {"flowers", "bushes", "trees"}:
                raise ValueError(f"groups[{gi}] candidate has invalid category path: {rel}")
            target_axis = axis
            if file_axis != axis:
                raise ValueError(f"candidate path axis disagrees with group axis: {rel}")
            key = (target_axis, species, output_variant)
            if key in seen:
                raise ValueError(f"duplicate selected asset: {key}")
            seen.add(key)
            selected.append((target_axis, species, output_variant, Path(*parts)))
    if not selected:
        raise ValueError("manifest contains no selected plant assets")
    return stage, selected


def validate_png(path: Path) -> None:
    try:
        from PIL import Image
    except ImportError as exc:
        raise RuntimeError("Pillow is required; install it with: python -m pip install Pillow") from exc
    if not path.is_file():
        raise ValueError(f"missing source asset: {path}")
    try:
        with Image.open(path) as image:
            if image.format != "PNG" or image.size != (64, 64) or image.mode != "RGBA":
                raise ValueError(f"source must be a 64x64 RGBA PNG: {path} (got {image.format}, {image.size}, {image.mode})")
            image.load()
            alpha = image.getchannel("A").tobytes()
            if any(value not in (0, 255) for value in alpha):
                raise ValueError(f"source PNG alpha must be binary (0 or 255): {path}")
    except (OSError, SyntaxError) as exc:
        raise ValueError(f"invalid PNG source {path}: {exc}") from exc


def import_manifest(manifest: Path, input_root: Path, output_root: Path) -> tuple[str, int]:
    stage, selected = load_manifest(manifest)
    # Build the complete replacement alongside the destination, validating all
    # sources before the existing map tree is moved.
    stage_root = output_root / "images" / "garden" / "plants" / stage
    stage_root.mkdir(parents=True, exist_ok=True)
    temp = Path(tempfile.mkdtemp(prefix=".map-import-", dir=stage_root))
    replacement = temp / "map"
    try:
        for axis, species, variant, rel in selected:
            source = input_root / rel
            validate_png(source)
            dest = replacement / axis / species / f"v{variant}.png"
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, dest)
        target = stage_root / "map"
        backup = temp / "previous-map"
        had_target = target.exists()
        try:
            if had_target:
                os.replace(target, backup)
            os.replace(replacement, target)
        except Exception:
            if had_target and backup.exists() and not target.exists():
                os.replace(backup, target)
            raise
    finally:
        shutil.rmtree(temp, ignore_errors=True)
    return stage, len(selected)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", nargs="+", type=Path, help="one or more selected manifest JSON files")
    parser.add_argument("--input-root", required=True, type=Path, help="sprite-lab theme-render root")
    parser.add_argument("--output-root", required=True, type=Path, help="repository root receiving images/garden/plants")
    args = parser.parse_args()
    try:
        for manifest in args.manifest:
            stage, count = import_manifest(manifest, args.input_root, args.output_root)
            print(f"Imported {count} selected {stage} plant PNGs into images/garden/plants/{stage}/map.")
    except (ValueError, RuntimeError, OSError) as exc:
        print(f"garden plant asset import failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

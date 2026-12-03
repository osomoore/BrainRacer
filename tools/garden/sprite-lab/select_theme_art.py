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


def read_picker_picks(path: Path, stage: str) -> None:
    source_root = ROOT if stage == "mature" else HERE / "theme-render-young"
    catalog = "expanded-manifest.json" if stage == "mature" else "manifest.json"
    schema = f"garden-{stage}-picks/v1"
    export = json.loads(path.read_text(encoding="utf-8"))
    stage_picks = None
    if export.get("schema") == schema:
        stage_picks = export.get("picks")
    elif export.get("schema") == "garden-plant-picks/v1":
        stage_picks = export.get("stages", {}).get(stage)
    if not isinstance(stage_picks, list):
        raise ValueError(f"Expected {stage} selections from the Garden picker")

    manifest = json.loads((source_root / catalog).read_text(encoding="utf-8"))
    groups = {(group["axis"], group["species"]): group for group in manifest["groups"]}
    resolved = {}
    for group in stage_picks:
        key = group["axis"], group["species"]
        if key not in groups or key in resolved:
            raise ValueError(f"Unknown or duplicate {stage} group: {key}")
        available = {candidate["variant"]: candidate for candidate in groups[key]["candidates"]}
        candidates = group["candidates"]
        variants = {candidate["variant"] for candidate in candidates}
        if len(candidates) != 4 or len(variants) != 4:
            raise ValueError(f"Choose four distinct candidates for {key}")
        entries = []
        for candidate in candidates:
            variant = candidate["variant"]
            entry = available.get(variant)
            file = candidate["file"]
            if (type(variant) is not int or entry is None or entry["file"] != file
                or not (source_root / file).is_file()):
                raise ValueError(f"Invalid {stage} candidate: {file}")
            entries.append(entry)
        resolved[key] = {"axis": key[0], "species": key[1], "candidates": entries}
    if resolved.keys() != groups.keys():
        raise ValueError(f"Expected picks for all {len(groups)} rendered groups, got {len(resolved)}")
    target = source_root / ("expanded-selected-manifest.json" if stage == "mature" else "selected_manifest.json")
    target.write_text(json.dumps({"schema": schema, "groups": list(resolved.values())}, indent=2) + "\n",
                      encoding="utf-8")
    print(f"Validated {len(resolved)} {stage} groups. Selection manifest: {target}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--variant", type=int, default=1, choices=(1, 2, 3, 4))
    export = parser.add_mutually_exclusive_group()
    export.add_argument("--young-picks", type=Path, help="validate a young picker export")
    export.add_argument("--mature-picks", type=Path, help="validate a mature picker export")
    args = parser.parse_args()
    if args.young_picks or args.mature_picks:
        if args.mature_picks:
            read_picker_picks(args.mature_picks, "mature")
        else:
            read_picker_picks(args.young_picks, "young")
        return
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

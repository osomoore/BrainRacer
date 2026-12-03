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


def read_young_picks(path: Path) -> None:
    source_root = HERE / "theme-render-young"
    picks = json.loads(path.read_text(encoding="utf-8"))
    if picks.get("schema") != "garden-young-picks/v1" or not isinstance(picks.get("picks"), list):
        raise ValueError("Expected a garden-young-picks/v1 picker export")

    manifest = json.loads((source_root / "manifest.json").read_text(encoding="utf-8"))
    groups = {(group["axis"], group["species"]): group for group in manifest["groups"]}
    resolved = {}
    for group in picks["picks"]:
        key = group["axis"], group["species"]
        if key not in groups or key in resolved:
            raise ValueError(f"Unknown or duplicate young group: {key}")
        available = {candidate["variant"]: candidate for candidate in groups[key]["candidates"]}
        candidates = group["candidates"]
        variants = {candidate["variant"] for candidate in candidates}
        if len(candidates) != 4 or len(variants) != 4:
            raise ValueError(f"Choose four distinct candidates for {key}")
        entries = []
        for candidate in candidates:
            variant = candidate["variant"]
            file = f"{key[0]}/{key[1]}/v{variant}.png"
            if (type(variant) is not int or variant not in range(1, 9)
                or available.get(variant, {}).get("file") != file or candidate["file"] != file
                or not (source_root / file).is_file()):
                raise ValueError(f"Invalid young candidate: {file}")
            entries.append(available[variant])
        resolved[key] = {"axis": key[0], "species": key[1], "candidates": entries}
    if resolved.keys() != groups.keys():
        raise ValueError(f"Expected picks for all {len(groups)} rendered groups, got {len(resolved)}")
    target = source_root / "selected_manifest.json"
    target.write_text(json.dumps({"schema": picks["schema"], "groups": list(resolved.values())}, indent=2) + "\n",
                      encoding="utf-8")
    print(f"Validated {len(resolved)} young groups. Selection manifest: {target}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--variant", type=int, default=1, choices=(1, 2, 3, 4))
    parser.add_argument("--young-picks", type=Path, help="validate a young picker export")
    args = parser.parse_args()
    if args.young_picks:
        read_young_picks(args.young_picks)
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

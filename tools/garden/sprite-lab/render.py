"""AJ1 render driver for RD Flow 64 via the ComfyUI HTTP API.

Reads jobs from captions.json (asset/stage/tier/seed/palette/caption, already assembled —
this script does not touch caption text), builds one RDFlow64Loader -> RDFlow64Generate ->
SaveImage graph per job, reusing the same loader node inputs across jobs so the model loads
once, and writes the batch's RGBA PNGs to out/<asset>-<stage>-<tier>/v<n>.png.

Usage:
    python render.py              # run every job in captions.json
    python render.py --first      # run only the first job (timing probe), then stop
    python render.py --job flower mature panel   # run a single job by asset/stage/tier
    python render.py --verify-only               # skip generation, just re-verify out/*
"""
from __future__ import annotations

import argparse
import io
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

HOST = "http://127.0.0.1:8188"
HERE = Path(__file__).resolve().parent
CAPTIONS_PATH = HERE / "captions.json"
OUT_DIR = HERE / "out"

LOADER_INPUTS = {"text_device": "auto", "model_device": "auto", "precision": "auto"}


def http_json(method: str, path: str, payload=None, timeout=30):
    url = HOST + path
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method,
                                  headers={"Content-Type": "application/json"} if data else {})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_bytes(path: str, timeout=30) -> bytes:
    with urllib.request.urlopen(HOST + path, timeout=timeout) as resp:
        return resp.read()


def build_graph(job: dict) -> dict:
    prefix = f"aj1_{job['asset']}_{job['stage']}_{job['tier']}"
    return {
        "loader": {
            "class_type": "RDFlow64Loader",
            "inputs": dict(LOADER_INPUTS),
        },
        "generate": {
            "class_type": "RDFlow64Generate",
            "inputs": {
                "rd_flow_64": ["loader", 0],
                "caption": job["caption"],
                "seed": job["seed"],
                "batch_size": job["batch_size"],
                "background": "transparent",
                "steps": 16,
                "guidance": 3.5,
                "scale": 1,
                "palette": job["palette"],
            },
        },
        "save": {
            "class_type": "SaveImage",
            "inputs": {
                # rgba is RETURN_NAMES[3] of RDFlow64Generate
                "images": ["generate", 3],
                "filename_prefix": prefix,
            },
        },
    }


def submit(graph: dict) -> str:
    resp = http_json("POST", "/prompt", {"prompt": graph, "client_id": "aj1-render"})
    if "prompt_id" not in resp:
        raise RuntimeError(f"ComfyUI rejected the prompt: {resp}")
    return resp["prompt_id"]


def wait_for_history(prompt_id: str, poll_s=2.0, timeout_s=600.0) -> dict:
    start = time.time()
    while True:
        try:
            hist = http_json("GET", f"/history/{prompt_id}", timeout=30)
        except urllib.error.URLError:
            hist = {}
        if prompt_id in hist:
            entry = hist[prompt_id]
            status = entry.get("status", {})
            if status.get("completed") or "outputs" in entry:
                return entry
            if status.get("status_str") == "error":
                raise RuntimeError(f"ComfyUI job errored: {status}")
        if time.time() - start > timeout_s:
            raise TimeoutError(f"Timed out waiting for prompt {prompt_id}")
        time.sleep(poll_s)


def fetch_images(entry: dict) -> list[bytes]:
    images_meta = entry["outputs"]["save"]["images"]
    out = []
    for meta in images_meta:
        qs = f"filename={urllib.parse.quote(meta['filename'])}&subfolder={urllib.parse.quote(meta.get('subfolder',''))}&type={meta.get('type','output')}"
        out.append(http_bytes(f"/view?{qs}"))
    return out


def verify_png(png_bytes: bytes, allowed_hex: set[str]) -> list[str]:
    """Returns a list of problems (empty = passes)."""
    problems = []
    im = Image.open(io.BytesIO(png_bytes))
    if im.mode != "RGBA":
        im = im.convert("RGBA")
    if im.size != (64, 64):
        problems.append(f"size is {im.size}, expected (64, 64)")
    arr = np.asarray(im)
    alpha = arr[..., 3]
    if not np.any(alpha < 255):
        problems.append("no transparent pixels found (alpha channel looks opaque everywhere)")
    opaque_mask = alpha > 0
    opaque_px = arr[opaque_mask][..., :3]
    seen = {tuple(p) for p in opaque_px.reshape(-1, 3).tolist()} if opaque_px.size else set()
    allowed_rgb = {tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in allowed_hex}
    bad = seen - allowed_rgb
    if bad:
        bad_hex = sorted("#%02x%02x%02x" % c for c in bad)
        problems.append(f"{len(bad)} colour(s) outside the locked palette: {bad_hex[:10]}")
    return problems


def run_job(job: dict, allowed_hex: set[str]) -> dict:
    out_dir = OUT_DIR / f"{job['asset']}-{job['stage']}-{job['tier']}"
    out_dir.mkdir(parents=True, exist_ok=True)
    graph = build_graph(job)
    t0 = time.time()
    prompt_id = submit(graph)
    entry = wait_for_history(prompt_id)
    elapsed = time.time() - t0
    pngs = fetch_images(entry)
    problems_by_file = {}
    for i, png_bytes in enumerate(pngs, start=1):
        dest = out_dir / f"v{i}.png"
        dest.write_bytes(png_bytes)
        problems = verify_png(png_bytes, allowed_hex)
        if problems:
            problems_by_file[str(dest)] = problems
    return {
        "asset": job["asset"], "stage": job["stage"], "tier": job["tier"], "seed": job["seed"],
        "elapsed_s": round(elapsed, 1), "count": len(pngs), "problems": problems_by_file,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--first", action="store_true", help="run only the first job in captions.json")
    ap.add_argument("--job", nargs=3, metavar=("ASSET", "STAGE", "TIER"), help="run a single job")
    ap.add_argument("--verify-only", action="store_true", help="skip generation, verify out/ only")
    args = ap.parse_args()

    jobs = json.loads(CAPTIONS_PATH.read_text(encoding="utf-8"))
    allowed_hex = {c.strip().lower() for c in jobs[0]["palette"].split(",")}

    if args.verify_only:
        report = []
        for job in jobs:
            out_dir = OUT_DIR / f"{job['asset']}-{job['stage']}-{job['tier']}"
            probs = {}
            for p in sorted(out_dir.glob("v*.png")):
                pr = verify_png(p.read_bytes(), allowed_hex)
                if pr:
                    probs[str(p)] = pr
            report.append({"asset": job["asset"], "stage": job["stage"], "tier": job["tier"], "problems": probs})
        print(json.dumps(report, indent=2))
        return

    if args.job:
        asset, stage, tier = args.job
        jobs = [j for j in jobs if j["asset"] == asset and j["stage"] == stage and j["tier"] == tier]
        if not jobs:
            print("no matching job", file=sys.stderr)
            sys.exit(1)
    elif args.first:
        jobs = jobs[:1]

    results = []
    for job in jobs:
        print(f"[render] {job['asset']}-{job['stage']}-{job['tier']} seed={job['seed']} "
              f"({job['word_count']} words)...", flush=True)
        result = run_job(job, allowed_hex)
        results.append(result)
        print(f"  -> {result['count']} images in {result['elapsed_s']}s"
              + (f"  PROBLEMS: {result['problems']}" if result["problems"] else ""), flush=True)

    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()

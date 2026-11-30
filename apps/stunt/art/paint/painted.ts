/**
 * Stunt painted-art runtime. `public/art/stunt/manifest.json` (same shape as the Workshop's PaintedManifest) maps
 * texture keys to painted PNGs. `stuntTexture(scene, key)` bakes the code shape when nothing is painted and upgrades the
 * canvas texture in place when the PNG arrives (same size only). Missing manifest = code shapes, no errors.
 * `?art=shapes` forces code shapes. URLs are relative to the page.
 */
import type Phaser from 'phaser';
import { stuntJob } from '../textures';

export interface PaintedEntry { file: string; w: number; h: number; specHash: string; srcHash?: string; shapeHash?: string; model?: string; seed?: number }
export interface PaintedManifest { version: 1; model?: string; entries: Record<string, PaintedEntry> }

const BASE = 'art/stunt/';
const images = new Map<string, HTMLImageElement>();
const watching = new Map<string, ((img: HTMLImageElement) => void)[]>();
const listeners = new Set<(key: string) => void>();
let started: Promise<void> | null = null;
let manifest: PaintedManifest | null = null;
let finished = false;

export function paintedEnabled(): boolean {
  if (typeof location === 'undefined') return false;
  return new URLSearchParams(location.search).get('art') !== 'shapes';
}

/** Called with the key whenever a painted PNG replaced a texture (art that composites textures rebuilds). */
export function onStuntPainted(cb: (key: string) => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = url;
  });
}

/** Fetch the manifest and PNGs once. Never rejects. */
export function startStuntPaint(): Promise<void> {
  if (!paintedEnabled()) return Promise.resolve();
  if (started) return started;
  started = (async () => {
    try {
      const res = await fetch(`${BASE}manifest.json`, { cache: 'no-cache' });
      if (!res.ok) return;
      const m = (await res.json()) as PaintedManifest;
      if (m?.version !== 1 || !m.entries) return;
      manifest = m;
      await Promise.all(Object.entries(m.entries).map(async ([key, e]) => {
        const job = stuntJob(key);
        if (!job || e.w !== job.w || e.h !== job.h) return;
        const im = await loadImage(`${BASE}${e.file}`);
        if (!im || im.naturalWidth !== job.w || im.naturalHeight !== job.h) return;
        images.set(key, im);
        for (const apply of watching.get(key) ?? []) { try { apply(im); } catch { /* texture gone */ } }
        watching.delete(key);
      }));
    } catch { /* offline or no art: code shapes */ } finally { finished = true; watching.clear(); }
  })();
  return started;
}

/** Boot helper: wait (bounded) so the first screens already show painted art. */
export function stuntPaintReady(timeoutMs = 3000): Promise<void> {
  return Promise.race([startStuntPaint(), new Promise<void>((r) => setTimeout(r, timeoutMs))]);
}

function applyPainted(g: CanvasRenderingContext2D, img: HTMLImageElement): boolean {
  const c = g.canvas;
  if (img.naturalWidth !== c.width || img.naturalHeight !== c.height) return false;
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0);
  return true;
}

/** Ensure a registered texture exists (painted when available, else the code shape) and return its key. */
export function stuntTexture(scene: Phaser.Scene, key: string): string {
  if (scene.textures.exists(key)) return key;
  const job = stuntJob(key);
  if (!job) throw new Error(`unregistered stunt texture ${key}`);
  const tex = scene.textures.createCanvas(key, job.w, job.h);
  if (!tex) return key;
  const g = tex.getContext();
  const painted = paintedEnabled() ? images.get(key) : undefined;
  if (painted && applyPainted(g, painted)) { tex.refresh(); return key; }
  job.draw(g, job.w, job.h);
  tex.refresh();
  if (paintedEnabled() && !finished && !(manifest && !Object.hasOwn(manifest.entries, key))) {
    const list = watching.get(key) ?? [];
    list.push((img) => {
      if (!scene.textures.exists(key) || !applyPainted(g, img)) return;
      tex.refresh();
      for (const cb of listeners) cb(key);
    });
    watching.set(key, list);
    void startStuntPaint();
  }
  return key;
}

/** The pixel source of a registered texture (for canvas patterns / drawImage in baked composites). */
export function stuntSource(scene: Phaser.Scene, key: string): CanvasImageSource {
  return scene.textures.get(stuntTexture(scene, key)).getSourceImage() as CanvasImageSource;
}

/**
 * Painted art runtime (the ComfyUI paint pass output, see docs/WORKSHOP_ART_PIPELINE.md).
 * `public/art/workshop/manifest.json` maps texture keys to PNGs. The baker uses the same canvas texture for
 * shapes and painted art, so a late paint upgrade keeps all existing sprites, frames and origins.
 * URLs are relative to the page (the site may be served from a sub-path).
 */
import type Phaser from 'phaser';

export interface PaintedCompact { file: string; w: number; h: number }
export interface PaintedEntry { file: string; w: number; h: number; specHash: string; srcHash?: string; shapeHash?: string; model?: string; seed?: number; crop?: { x: number; y: number; w: number; h: number }; compact?: PaintedCompact }
export interface PaintedManifest { version: 1; model?: string; entries: Record<string, PaintedEntry> }

const BASE = 'art/workshop/';
const images = new Map<string, HTMLImageElement>();
const pendingImages = new Map<string, Promise<HTMLImageElement | null>>();
const MAX_CACHED_IMAGES = 8;
const MAX_CONCURRENT_DECODE = 4;
let activeDecodes = 0;
const decodeQueue: (() => void)[] = [];
type FinishPaint = (g: CanvasRenderingContext2D) => void;
const watching = new Map<string, ((image: HTMLImageElement) => void)[]>();
let started: Promise<void> | null = null;
let manifest: PaintedManifest | null = null;
let finished = false;
let storeMode = false;
let preferCompactBackgrounds = false;

/** Opt into demand loading for the store. Call before preloadPaintedArt/startPaintedArt. */
export function configureStorePaintedArt(options: { preferCompactBackgrounds?: boolean } = {}): void {
  storeMode = true;
  preferCompactBackgrounds = options.preferCompactBackgrounds ?? false;
}

/** `?art=shapes` forces the code-drawn shapes (to compare with the painted look). */
export function paintedEnabled(): boolean {
  if (typeof location === 'undefined') return false;
  return new URLSearchParams(location.search).get('art') !== 'shapes';
}

let skipKey: ((key: string) => boolean) | null = null;
/** An app can keep code-drawn shapes for some keys (the Stunt car: painted bodies exist for a few paints only and are stale). */
export function skipPaintedArt(skip: ((key: string) => boolean) | null): void { skipKey = skip; }

export function paintedManifest(): PaintedManifest | null { return manifest; }
export function paintedImageEntry(key: string): PaintedEntry | undefined { return manifest?.entries[key]; }

/** Release the strong source reference after a caller has copied it into a scene texture. */
export function releasePaintedImage(key: string, image: HTMLImageElement): void {
  if (images.get(key) === image) images.delete(key);
}

/** Replace a baked shape texture's pixels with the painted image (same size only). */
function applyPainted(g: CanvasRenderingContext2D, img: HTMLImageElement, finishPaint?: FinishPaint, entry?: PaintedEntry): boolean {
  const c = g.canvas;
  const crop = entry?.crop;
  const canvasW = entry?.w ?? c.width;
  const canvasH = entry?.h ?? c.height;
  const imageMatches = crop
    ? img.naturalWidth === crop.w && img.naturalHeight === crop.h
      && crop.x >= 0 && crop.y >= 0 && crop.x + crop.w <= canvasW && crop.y + crop.h <= canvasH
    : img.naturalWidth === canvasW && img.naturalHeight === canvasH;
  if (c.width === canvasW && c.height === canvasH && imageMatches) {
    g.clearRect(0, 0, c.width, c.height);
    if (crop) g.drawImage(img, crop.x, crop.y);
    else g.drawImage(img, 0, 0);
    finishPaint?.(g);
    return true;
  }
  return false;
}

/** Paint a baked texture by its registered key. Return false when the baker should draw the fallback now. */
export function paintTexture(key: string, g: CanvasRenderingContext2D, refresh: () => void, finishPaint?: FinishPaint): boolean {
  if (!paintedEnabled() || skipKey?.(key)) return false;
  const paint = (image: HTMLImageElement): boolean => {
    const applied = applyPainted(g, image, finishPaint, manifest?.entries[key]);
    if (storeMode && applied) releasePaintedImage(key, image);
    return applied;
  };
  const im = images.get(key);
  if (im) return paint(im);
  if ((!storeMode && finished) || (manifest && !manifest.entries[key])) return false;
  const list = watching.get(key) ?? [];
  list.push((image) => { if (paint(image)) refresh(); });
  watching.set(key, list);
  void loadKeyAndNotify(key);
  return false;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const begin = () => {
      activeDecodes++;
      const im = new Image();
      const done = (result: HTMLImageElement | null) => {
        activeDecodes--;
        decodeQueue.shift()?.();
        resolve(result);
      };
      im.onload = () => done(im);
      im.onerror = () => done(null);
      im.src = url;
    };
    if (activeDecodes < MAX_CONCURRENT_DECODE) begin();
    else decodeQueue.push(begin);
  });
}

function selectedFile(entry: PaintedEntry): string { return storeMode && preferCompactBackgrounds && entry.compact ? entry.compact.file : entry.file; }
function remember(key: string, im: HTMLImageElement): void {
  images.delete(key);
  images.set(key, im);
  while (storeMode && images.size > MAX_CACHED_IMAGES) images.delete(images.keys().next().value!);
}

function fetchPaintedImage(key: string, entry: PaintedEntry): Promise<HTMLImageElement | null> {
  const existing = pendingImages.get(key);
  if (existing) return existing;
  const pending = loadImage(`${BASE}${selectedFile(entry)}`).then((im) => {
    pendingImages.delete(key);
    if (im) remember(key, im);
    return im;
  });
  pendingImages.set(key, pending);
  return pending;
}

async function loadKeyAndNotify(key: string): Promise<HTMLImageElement | null> {
  if (!manifest) await startPaintedArt();
  const entry = manifest?.entries[key];
  if (!entry) { watching.delete(key); return null; }
  const image = images.get(key) ?? await fetchPaintedImage(key, entry);
  if (image) {
    for (const apply of watching.get(key) ?? []) {
      try { apply(image); } catch { /* texture gone */ }
    }
    watching.delete(key);
  } else watching.delete(key);
  return image;
}

/** Fetches the manifest and eagerly used PNGs. The Faery room requests its chosen painting on entry. */
export function startPaintedArt(): Promise<void> {
  if (!paintedEnabled()) return Promise.resolve();
  if (started) return started;
  started = (async () => {
    try {
      const res = await fetch(`${BASE}manifest.json`, { cache: 'no-cache' });
      if (!res.ok) return;
      const m = (await res.json()) as PaintedManifest;
      if (m?.version !== 1 || !m.entries) return;
      manifest = m;
      if (storeMode) return;
      await Promise.all(Object.entries(m.entries).map(async ([key, e]) => {
        if (key.startsWith('ws:bg:faery-room:')) return;
        const im = await fetchPaintedImage(key, e);
        if (!im) return;
        for (const apply of watching.get(key) ?? []) {
          try { apply(im); } catch { /* texture gone */ }
        }
        watching.delete(key);
      }));
    } catch { /* offline or no art: code shapes */ }
    finally {
      finished = true;
      if (!storeMode) watching.clear();
    }
  })();
  return started;
}

/** Boot: kick off loading in preload, wait (bounded) in create so the first screens already show painted art. */
export function preloadPaintedArt(): void { void startPaintedArt(); }
export function paintedReady(timeoutMs = 4000): Promise<void> {
  return Promise.race([startPaintedArt(), new Promise<void>((r) => setTimeout(r, timeoutMs))]);
}

/** Load a backdrop on demand and share the image between room panes. */
export async function loadPaintedImage(key: string): Promise<HTMLImageElement | null> {
  if (!paintedEnabled()) return null;
  return loadKeyAndNotify(key);
}

/** Painted texture key for prompt-only art (backdrops, textures): the key itself when its image is loaded into the scene. */
export function ensurePaintedTexture(scene: Phaser.Scene, key: string): string | null {
  if (!paintedEnabled()) return null;
  if (scene.textures.exists(key)) return key;
  const im = images.get(key);
  if (!im) {
    const textureManager = scene.textures;
    void loadPaintedImage(key).then((loaded) => {
      if (loaded && scene.textures === textureManager && scene.sys?.isActive?.() !== false && !textureManager.exists(key)) {
        textureManager.addImage(key, loaded);
      }
    });
    return null;
  }
  scene.textures.addImage(key, im);
  return key;
}

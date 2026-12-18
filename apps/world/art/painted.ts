import Phaser from 'phaser';
import type { PaintedEntry, PaintedManifest } from '../../workshop/art/paint/painted';

const BASE = 'art/world/';
let manifestRequest: Promise<PaintedManifest | undefined> | undefined;
const painted = new WeakSet<Phaser.Textures.CanvasTexture>();

async function fetchManifest(): Promise<PaintedManifest | undefined> {
  try {
    const response = await fetch(`${BASE}manifest.json`);
    if (response.ok) {
      const manifest = await response.json() as PaintedManifest;
      if (manifest?.version === 1 && manifest.entries && typeof manifest.entries === 'object') return manifest;
    }
  } catch { /* Missing or invalid paint leaves the code shape visible. */ }
  return undefined;
}

/** Upgrade canvases in place so existing images keep their frame, size and origin. */
export function watchWorldPaint(textures: Phaser.Textures.TextureManager): () => void {
  if (new URLSearchParams(location.search).get('art') === 'shapes') return () => {};

  let active = true;
  const onTexture = (key: string, texture: Phaser.Textures.Texture) => {
    const entry = Object.hasOwn(entries, key) ? entries[key] : undefined;
    if (!(texture instanceof Phaser.Textures.CanvasTexture) || painted.has(texture) || !entry ||
        typeof entry.file !== 'string' || !/^[\w.-]+\.png$/i.test(entry.file) ||
        entry.w !== texture.width || entry.h !== texture.height) return;

    const image = new Image();
    image.onload = () => {
      if (!active || textures.get(key) !== texture || image.naturalWidth !== entry.w || image.naturalHeight !== entry.h) return;
      const { context } = texture;
      context.save();
      context.resetTransform();
      context.globalAlpha = 1;
      context.globalCompositeOperation = 'source-over';
      context.clearRect(0, 0, entry.w, entry.h);
      context.drawImage(image, 0, 0);
      context.restore();
      texture.refresh();
      painted.add(texture);
    };
    image.src = `${BASE}${entry.file}`;
  };

  let entries: Record<string, PaintedEntry> = {};
  manifestRequest ??= fetchManifest();
  void manifestRequest.then(manifest => {
    if (!active || !manifest) return;
    entries = manifest.entries;
    textures.on(Phaser.Textures.Events.ADD, onTexture);
    for (const key of Object.keys(entries)) if (textures.exists(key)) onTexture(key, textures.get(key));
  });

  return () => {
    active = false;
    textures.off(Phaser.Textures.Events.ADD, onTexture);
  };
}

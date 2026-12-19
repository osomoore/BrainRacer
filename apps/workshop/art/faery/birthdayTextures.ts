import type Phaser from 'phaser';
import { bakeCanvas, ensureTexture, Q, type PartSpec } from '../bake';
import { birthdayArtUrl } from './birthdayArt';
import type { FaeryView } from './lineupParts';

const pendingImages = new Map<string, Promise<HTMLImageElement | null>>();

export function loadBirthdayImage(url: string): Promise<HTMLImageElement | null> {
  const cached = pendingImages.get(url);
  if (cached) return cached;
  const request = new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  }).then((image) => {
    if (!image) pendingImages.delete(url);
    return image;
  });
  pendingImages.set(url, request);
  return request;
}

/** Keep the parent's exact fitted bounds and pixel origin, including the side-view dress skirt hinge. */
export function birthdayWearable(scene: Phaser.Scene, spec: PartSpec, story: string, view: FaeryView): PartSpec {
  const url = birthdayArtUrl(story, 'wearable', undefined, view);
  const key = url;
  if (!scene.textures.exists(key)) {
    ensureTexture(scene, spec);
    const fallback = scene.textures.get(spec.key).getSourceImage() as HTMLCanvasElement;
    const texture = bakeCanvas(scene, key, spec.w * Q, spec.h * Q, (g) => g.drawImage(fallback, 0, 0));
    void loadBirthdayImage(url).then((source) => {
      if (!source || !texture || !scene.textures?.exists(key)) return;
      const target = texture.getSourceImage() as HTMLCanvasElement;
      const context = target.getContext('2d');
      if (!context || source.naturalWidth !== target.width || source.naturalHeight !== target.height) return;
      context.clearRect(0, 0, target.width, target.height);
      context.drawImage(source, 0, 0);
      texture.source[0]?.update();
    });
  }
  return { ...spec, key };
}

export function addBirthdayPicture(
  scene: Phaser.Scene, url: string, x: number, y: number, w: number, h: number, depth: number,
): Phaser.GameObjects.Container {
  const layer = scene.add.container(x, y).setDepth(depth);
  void loadBirthdayImage(url).then((source) => {
    if (!source || !layer.scene) return;
    if (!scene.textures.exists(url)) scene.textures.addImage(url, source);
    const image = scene.add.image(0, 0, url);
    const scale = Math.max(w / source.naturalWidth, h / source.naturalHeight);
    const cropW = Math.min(source.naturalWidth, w / scale);
    const cropH = Math.min(source.naturalHeight, h / scale);
    image.setCrop(
      (source.naturalWidth - cropW) / 2, (source.naturalHeight - cropH) / 2, cropW, cropH,
    ).setScale(scale);
    layer.addAt(image, 0);
  });
  return layer;
}

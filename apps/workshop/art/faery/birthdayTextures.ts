import type Phaser from 'phaser';
import { bakeCanvas, ensureTexture, Q, type PartSpec } from '../bake';
import { birthdayArtUrl } from './birthdayArt';
import type { FaeryView } from './lineupParts';

const pendingImages = new Map<string, Promise<HTMLImageElement | null>>();
const cachedImages = new Map<string, HTMLImageElement>();
const MAX_BIRTHDAY_SOURCES = 8;
const MAX_BIRTHDAY_DECODES = 3;
let activeBirthdayDecodes = 0;
const birthdayDecodeQueue: (() => void)[] = [];

export function loadBirthdayImage(url: string): Promise<HTMLImageElement | null> {
  const cached = cachedImages.get(url);
  if (cached) {
    cachedImages.delete(url);
    cachedImages.set(url, cached);
    return Promise.resolve(cached);
  }
  const pending = pendingImages.get(url);
  if (pending) return pending;
  const request = new Promise<HTMLImageElement | null>((resolve) => {
    const begin = () => {
      activeBirthdayDecodes++;
      const image = new Image();
      const done = (result: HTMLImageElement | null) => {
        activeBirthdayDecodes--;
        birthdayDecodeQueue.shift()?.();
        resolve(result);
      };
      image.onload = () => done(image);
      image.onerror = () => done(null);
      image.src = url;
    };
    if (activeBirthdayDecodes < MAX_BIRTHDAY_DECODES) begin();
    else birthdayDecodeQueue.push(begin);
  }).then((image) => {
    pendingImages.delete(url);
    if (image) {
      cachedImages.set(url, image);
      if (cachedImages.size > MAX_BIRTHDAY_SOURCES) cachedImages.delete(cachedImages.keys().next().value!);
    }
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
      if (!source || !texture || !scene.textures?.exists(key) || scene.textures.get(key) !== texture) return;
      const target = texture.getSourceImage() as HTMLCanvasElement;
      const context = target.getContext('2d');
      if (!context || source.naturalWidth !== target.width || source.naturalHeight !== target.height) return;
      context.clearRect(0, 0, target.width, target.height);
      context.drawImage(source, 0, 0);
      texture.source[0]?.update();
      if (cachedImages.get(url) === source) cachedImages.delete(url);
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
    const texture = scene.textures.get(url);
    if (!texture || !layer.scene || scene.textures.get(url) !== texture) return;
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

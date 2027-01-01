import { birthdayArtUrl } from '../../art/faery/birthdayArt';
import { addBirthdayPicture } from '../../art/faery/birthdayTextures';
import type Phaser from 'phaser';
import { bakeCanvas } from '../../art/bake';
import {
  DEFAULT_FAERY_ROOM_SCENE, FAERY_ROOM_SCENES, faeryRoomSceneKey, type FaeryRoomScene,
} from '../../art/faery/roomScenes';
import { loadPaintedImage, paintedEnabled, paintedImageEntry, releasePaintedImage } from '../../art/paint/painted';
import { Rng } from '../../core/rng';

type Size = { w: number; h: number };
type Effect = FaeryRoomScene['effect'];

function particleTexture(scene: Phaser.Scene, effect: Effect): string {
  const key = `ws:room:faery:ambient:${effect}`;
  if (scene.textures.exists(key)) return key;
  bakeCanvas(scene, key, 32, 32, (g) => {
    if (effect === 'rain') {
      const streak = g.createLinearGradient(20, 3, 12, 29);
      streak.addColorStop(0, 'transparent');
      streak.addColorStop(1, '#d5ebff');
      g.strokeStyle = streak;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(20, 3);
      g.lineTo(12, 29);
      g.stroke();
      return;
    }
    const halo = g.createRadialGradient(16, 16, 1, 16, 16, 16);
    halo.addColorStop(0, effect === 'snow' ? '#f5f7fc' : '#fff4b6');
    halo.addColorStop(0.19, effect === 'snow' ? '#d5e2f8' : '#f9df86');
    halo.addColorStop(1, 'transparent');
    g.fillStyle = halo;
    g.fillRect(0, 0, 32, 32);
  });
  return key;
}

function wrap(p: number, span: number): number {
  const period = span + 60;
  return ((p + 30) % period + period) % period - 30;
}

function startAtmosphere(layer: Phaser.GameObjects.Container, { w, h }: Size, effect: Effect): void {
  const scene = layer.scene;
  const rain = effect === 'rain';
  const snow = effect === 'snow';
  const rng = new Rng(8103);
  const key = particleTexture(scene, effect);
  const count = Math.round(w / (rain ? 27 : snow ? 46 : 102));
  const sprites = Array.from({ length: count }, () => {
    const y = rng.range(-30, h + 30);
    const x = rng.range(-30, w + 30);
    const image = scene.add.image(x, y, key).setScale(rng.range(0.32, rain ? 1.1 : 0.68));
    layer.add(image);
    return { image, x, y, speed: rng.range(0.6, 1.35), phase: rng.range(0, Math.PI * 2) };
  });
  let time = 0;
  const update = (_now: number, delta: number): void => {
    time += Math.min(delta, 50) / 1000;
    for (const { image, x, y, speed, phase } of sprites) {
      const drift = time * speed;
      const horizontal = rain ? -82 * drift : Math.sin(drift + phase) * (snow ? 28 : 20);
      const vertical = rain || snow ? (rain ? 390 : 45) * drift : Math.cos(drift * 0.56 + phase) * 20;
      image.setPosition(wrap(x + horizontal, w), wrap(y + vertical, h));
      image.setAlpha(rain ? 0.34 : (snow ? 0.5 : 0.48) * (0.65 + 0.35 * Math.sin(drift * 2 + phase)));
    }
  };
  update(0, 0);
  scene.events.on('update', update);
  layer.once('destroy', () => scene.events.off('update', update));
}

/** Overlay a painted, proportionally cropped scene on the meadow fallback. */
/**
 * Draws whatever the profile picked as the room's background. `background` is one saved field holding either a
 * painted room scene earned on the win bar or a birthday story's scene; the two id sets are disjoint, so which
 * kind it is can be read off the id and the picker can offer both in one list.
 */
export function addFaeryRoomPainting(scene: Phaser.Scene, size: Size, background?: string): Phaser.GameObjects.Container {
  const room = FAERY_ROOM_SCENES.find(({ id }) => id === background);
  if (background && !room) {
    const layer = addBirthdayPicture(scene, birthdayArtUrl(background, 'scene'), size.w / 2, size.h / 2, size.w, size.h, -890);
    layer.setName('faery-birthday-room-painting');
    const ambient = scene.add.container(-size.w / 2, -size.h / 2);
    layer.add(ambient);
    startAtmosphere(ambient, size, background === 'snow-queen' ? 'snow' : 'motes');
    return layer;
  }
  const layer = scene.add.container(0, 0).setDepth(-890).setName('faery-room-painting');
  if (!paintedEnabled()) return layer;
  // `?faeryScene=` stays as a dev override for looking at a scene without earning it.
  const requested = new URLSearchParams(location.search).get('faeryScene') ?? background ?? DEFAULT_FAERY_ROOM_SCENE;
  const choice = FAERY_ROOM_SCENES.find(({ id }) => id === requested)
    ?? room
    ?? FAERY_ROOM_SCENES.find(({ id }) => id === DEFAULT_FAERY_ROOM_SCENE)!;
  const key = faeryRoomSceneKey(choice.id);
  void loadPaintedImage(key).then((source) => {
    if (!source || !layer.scene) return;
    const { naturalWidth, naturalHeight } = source;
    const entry = paintedImageEntry(key);
    const crop = entry?.crop;
    const logicalW = entry && crop ? entry.w : naturalWidth;
    const logicalH = entry && crop ? entry.h : naturalHeight;
    const sourceX = crop?.x ?? 0;
    const sourceY = crop?.y ?? 0;
    const cropWidth = Math.min(logicalW, Math.round(logicalH * size.w / size.h));
    const cropKey = `${key}:${cropWidth}`;
    let texture: Phaser.Textures.Texture | undefined = scene.textures.exists(cropKey) ? scene.textures.get(cropKey) : undefined;
    if (!scene.textures.exists(cropKey)) {
      texture = bakeCanvas(scene, cropKey, cropWidth, logicalH, (g) => {
        const left = (logicalW - cropWidth) / 2;
        if (crop) g.drawImage(source, sourceX - left, sourceY);
        else g.drawImage(source, -left, 0);
      }) ?? undefined;
    }
    releasePaintedImage(key, source);
    if (!texture || !layer.scene || scene.textures.get(cropKey) !== texture) return;
    layer.add(scene.add.image(0, 0, cropKey).setOrigin(0).setDisplaySize(size.w, size.h));
    startAtmosphere(layer, size, choice.effect);
  });
  return layer;
}

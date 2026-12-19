import type Phaser from 'phaser';
import { loadBirthdayImage } from './birthdayTextures';

const painted = new Set([
  'beast', 'gerda', 'gretel', 'hansel', 'kai', 'witch',
]);

/** Install the painted cast over its baked stand-in, keeping the actor's floor origin. */
export function paintBirthdayCast(scene: Phaser.Scene, key: string, role: string): void {
  if (role !== 'prince' && !painted.has(role)) return;
  const url = import.meta.env.BASE_URL + 'art/workshop/' +
    (role === 'prince' ? 'faery_supplied_prince.png' : `birthdays/${role}-cast.webp`);
  void loadBirthdayImage(url).then((image) => {
    if (!image || !scene.textures?.exists(key)) return;
    const texture = scene.textures.get(key);
    const canvas = texture.getSourceImage() as HTMLCanvasElement;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(image, (canvas.width - width) / 2, canvas.height - height, width, height);
    texture.source[0]?.update();
  });
}

import type Phaser from 'phaser';
import { loadBirthdayImage } from './birthdayTextures';

const painted = new Set([
  'beast', 'cinderella', 'gerda', 'gretel', 'hansel', 'kai', 'mermaid', 'rapunzel', 'witch',
]);

/** Install the painted cast over its baked stand-in, keeping the actor's floor origin. */
export function paintBirthdayCast(scene: Phaser.Scene, key: string, role: string): void {
  if (!painted.has(role)) return;
  const url = import.meta.env.BASE_URL + 'art/workshop/birthdays/' + role + '-cast.webp';
  void loadBirthdayImage(url).then((image) => {
    if (!image || !scene.textures?.exists(key)) return;
    const texture = scene.textures.get(key);
    const canvas = texture.getSourceImage() as HTMLCanvasElement;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    texture.source[0]?.update();
  });
}

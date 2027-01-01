import type Phaser from 'phaser';

const runTexturePrefix = 'wsr:';
const workshopTexturePrefixes = [
  'ws:r:', 'ws:d:', 'ws:faery:', 'ws:room:', 'ws:bg:faery-room:', 'faery:blink:',
  runTexturePrefix, 'art/workshop/birthdays/', './art/workshop/birthdays/',
];

/** Run scenery is no longer needed once the last active run screen has been destroyed. */
export function releaseRunTextures(textures: Phaser.Textures.TextureManager): void {
  for (const key of textures.getTextureKeys()) {
    if (key.startsWith(runTexturePrefix)) textures.remove(key);
  }
}

/** Call after the workshop screens are destroyed. Title and picker textures have separate keys. */
export function releaseWorkshopTextures(textures: Phaser.Textures.TextureManager): void {
  for (const key of textures.getTextureKeys()) {
    const fittedHead = key.startsWith('faery:head:') && key.endsWith(':curve');
    if (fittedHead || workshopTexturePrefixes.some(prefix => key.startsWith(prefix))) textures.remove(key);
  }
}

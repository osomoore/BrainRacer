import Phaser from 'phaser';
import { worldArtJobs, worldShapes } from './jobs';

class WorldArtExport extends Phaser.Scene {
  create(): void {
    const api = {
      jobs: worldArtJobs,
      png: async (key: string): Promise<string> => {
        const shape = worldShapes.get(key);
        if (!shape) throw new Error(`No World shape for ${key}`);
        const baked = await shape.bake(this);
        try {
          const canvas = this.textures.get(baked).getSourceImage();
          if (baked !== key || !(canvas instanceof HTMLCanvasElement) || canvas.width !== shape.w || canvas.height !== shape.h) {
            throw new Error(`World shape ${key} must bake as ${key} at ${shape.w}x${shape.h}`);
          }
          return canvas.toDataURL('image/png').split(',')[1];
        } finally {
          this.textures.remove(baked);
        }
      },
    };
    Object.assign(window, { __artExport: api });
  }
}

if (import.meta.env.DEV) new Phaser.Game({ type: Phaser.CANVAS, width: 128, height: 128, scene: WorldArtExport });

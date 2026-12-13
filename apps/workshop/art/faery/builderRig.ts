import type Phaser from 'phaser';
import type { ModelRig } from '../../core/runtime';
import type { Model } from '../../core/types';
import { createFaeryComposite } from './composite';
import type { FaeryView } from './lineupParts';
import { FAERY_DEFAULT_WARDROBE, FAERY_WEARABLE_ASPECTS } from './wardrobe';

const GROUND = 261;

/** Envelope for the standing wardrobe, including the widest wings and tallest hat. */
export const FAERY_BUILDER_BOUNDS = { x: -195, y: -435, width: 390, height: 449 };

/** Standing preview interface. The run still uses ModelRig and its side/top camera. */
export type BuilderRig = Pick<ModelRig, 'root' | 'width' | 'height' | 'parts' | 'focus' | 'play' | 'setModel' | 'destroy'>;

const FOCUS: Record<FaeryView, Record<string, readonly [number, number, number]>> = {
  front: {
    clothes: [0, 82, 1.8], wings: [0, 43, 1.15], head: [0, -91, 2.25],
    shoes: [0, 244, 3], wand: [100, 70, 2.7], lantern: [-56, 150, 3.1], extra: [-56, 108, 2.2],
  },
  side: {
    clothes: [0, 82, 1.8], wings: [-83, 43, 1.8], head: [-3, -91, 2.25],
    shoes: [0, 244, 3], wand: [57, 48, 2.7], lantern: [55, 124, 3.1], extra: [55, 89, 2.2],
  },
};

export class FaeryBuilderRig implements BuilderRig {
  readonly root: Phaser.GameObjects.Container;
  readonly width = FAERY_BUILDER_BOUNDS.width;
  readonly height = FAERY_BUILDER_BOUNDS.height;
  readonly parts = {};
  private composite?: Phaser.GameObjects.Container;

  constructor(private readonly scene: Phaser.Scene, private model: Model, private view: FaeryView) {
    this.root = scene.add.container(0, 0).setName('faery-builder-model');
    this.draw();
  }

  setView(view: FaeryView): void {
    if (this.view === view) return;
    this.view = view;
    this.draw();
  }

  setModel(model: Model): void {
    this.model = model;
    this.draw();
  }

  focus(aspect: string) {
    const [x, y, zoom] = FOCUS[this.view][aspect] ?? [0, 44, 1.15];
    // Umbrellas extend above the grip and need the whole character in their swatch.
    if (aspect === 'extra' && this.model.extra === 'extra.umbrella') return { x: 0, y: 45 - GROUND, zoom: 1.05 };
    return { x, y: y - GROUND, zoom };
  }

  play(anim: Parameters<ModelRig['play']>[0]): void {
    const part = this.composite;
    if (!part || anim !== 'happy') return;
    this.scene.tweens.killTweensOf(part);
    part.y = -GROUND;
    this.scene.tweens.add({ targets: part, y: -GROUND - 14, duration: 135, ease: 'Sine.easeOut', yoyo: true });
  }

  destroy(): void {
    if (this.composite) this.scene.tweens.killTweensOf(this.composite);
    this.root.destroy();
  }

  private draw(): void {
    if (this.composite) {
      this.scene.tweens.killTweensOf(this.composite);
      this.composite.destroy();
    }
    const wardrobe = { ...FAERY_DEFAULT_WARDROBE };
    for (const aspect of FAERY_WEARABLE_ASPECTS) wardrobe[aspect] = this.model[aspect] ?? wardrobe[aspect];
    this.composite = createFaeryComposite(this.scene, this.view, wardrobe).root.setY(-GROUND);
    this.root.add(this.composite);
  }
}

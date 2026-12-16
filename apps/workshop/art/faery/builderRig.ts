import type Phaser from 'phaser';
import type { ModelRig } from '../../core/runtime';
import type { Model } from '../../core/types';
import { createFaeryComposite } from './composite';
import type { FaeryView } from './lineupParts';
import { equippedWardrobe } from './wardrobe';

export const FAERY_GROUND = 261;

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
  private wings?: Phaser.GameObjects.Container | null;
  private lantern?: Phaser.GameObjects.Container | null;
  private flutter?: Phaser.Tweens.Tween;
  private lanternDrift?: Phaser.Tweens.Tween;
  private roomIdle = false;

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
    if (aspect === 'extra' && this.model.extra === 'extra.umbrella') return { x: 0, y: 45 - FAERY_GROUND, zoom: 1.05 };
    return { x, y: y - FAERY_GROUND, zoom };
  }

  play(anim: Parameters<ModelRig['play']>[0]): void {
    if (anim === 'idle') {
      this.roomIdle = true;
      this.playFlutter();
      return;
    }
    const part = this.composite;
    if (!part || anim !== 'happy') return;
    this.scene.tweens.killTweensOf(part);
    part.y = -FAERY_GROUND;
    this.scene.tweens.add({ targets: part, y: -FAERY_GROUND - 14, duration: 135, ease: 'Sine.easeOut', yoyo: true });
  }

  destroy(): void {
    this.flutter?.remove();
    this.lanternDrift?.remove();
    if (this.composite) this.scene.tweens.killTweensOf(this.composite);
    this.root.destroy();
  }

  private draw(): void {
    this.flutter?.remove();
    this.flutter = undefined;
    this.lanternDrift?.remove();
    this.lanternDrift = undefined;
    if (this.composite) {
      this.scene.tweens.killTweensOf(this.composite);
      this.composite.destroy();
    }
    const { root, wingPivot, lanternPivot } = createFaeryComposite(this.scene, this.view, equippedWardrobe(this.model), undefined, this.model.element);
    this.composite = root.setY(-FAERY_GROUND);
    this.wings = wingPivot;
    this.lantern = lanternPivot;
    this.root.add(this.composite);
    if (this.roomIdle) this.playFlutter();
  }

  private playFlutter(): void {
    if (!this.flutter && this.wings) {
      this.flutter = this.scene.tweens.add({
        targets: this.wings, scaleX: 0.93, angle: this.view === 'side' ? 3 : 0,
        duration: 390, yoyo: true, repeat: -1, repeatDelay: 480, ease: 'Sine.inOut',
      });
    }
    // The lantern drifts on its own, slower than the wings and out of step with them, so the light looks
    // like it is floating beside her rather than being carried.
    if (!this.lanternDrift && this.lantern) {
      this.lanternDrift = this.scene.tweens.add({
        targets: this.lantern, angle: { from: -3.5, to: 3.5 }, y: this.lantern.y - 7,
        duration: 2300, yoyo: true, repeat: -1, ease: 'Sine.inOut',
      });
    }
  }
}

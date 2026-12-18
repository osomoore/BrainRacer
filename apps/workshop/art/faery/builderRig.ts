import type { BirthdayLooks } from '../../logic/birthdayRewards';
import type Phaser from 'phaser';
import type { ModelRig } from '../../core/runtime';
import type { Model } from '../../core/types';
import { createFaeryComposite } from './composite';
import { lanternFloatBox, OFFHAND, FAERY_GROUND } from './fit';
import type { FaeryView } from './lineupParts';
import { equippedWardrobe, faeryWardrobe } from './wardrobe';

export { FAERY_GROUND };

/** Envelope for the standing wardrobe, including the widest wings and tallest hat. */
export const FAERY_BUILDER_BOUNDS = { x: -195, y: -435, width: 390, height: 449 };

/** Standing preview interface. The run still uses ModelRig and its side/top camera. */
export type BuilderRig = Pick<ModelRig, 'root' | 'width' | 'height' | 'parts' | 'focus' | 'play' | 'setModel' | 'destroy'>;

/**
 * The Lantern station's swatch crop (`swatchTexture` divides its fixed region by this `zoom` to get the span
 * it shows). Centred on `lanternFloatBox` — the lantern's own floating position (`fit.ts`) — rather than the
 * old hand anchor: the lantern hangs free of the Extra's hand now (see `LANTERN_FLOAT`), so a focus still
 * centred on the hand showed nothing but empty fingers. `pad` leaves headroom for the lantern's own idle
 * drift (`playFlutter`'s `lanternDrift` swing) so it doesn't brush the swatch edge mid-sway.
 */
function lanternFocus(view: FaeryView): readonly [number, number, number] {
  const box = lanternFloatBox(view);
  const pad = 1.7;
  const span = Math.max(box.maxX - box.minX, box.maxY - box.minY) * pad;
  const zoom = (Math.max(FAERY_BUILDER_BOUNDS.height, FAERY_BUILDER_BOUNDS.width * 0.5) * 1.05) / span;
  return [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, zoom];
}

const FOCUS: Record<FaeryView, Record<string, readonly [number, number, number]>> = {
  front: {
    clothes: [0, 82, 1.8], wings: [0, 43, 1.15], head: [0, -91, 2.25],
    shoes: [0, 244, 3], wand: [100, 70, 2.7], lantern: lanternFocus('front'), extra: [-56, 108, 2.2],
  },
  side: {
    clothes: [0, 82, 1.8], wings: [-83, 43, 1.8], head: [-3, -91, 2.25],
    shoes: [0, 244, 3], wand: [57, 48, 2.7], lantern: lanternFocus('side'), extra: [55, 89, 2.2],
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
  private extraSprite?: Phaser.GameObjects.Image | null;
  private extraPivot?: Phaser.GameObjects.Container | null;
  private flutter?: Phaser.Tweens.Tween;
  private lanternDrift?: Phaser.Tweens.Tween;
  private bellSway?: Phaser.Tweens.Tween;
  private headIdle?: Phaser.Tweens.Tween;
  private headBlink?: Phaser.Tweens.Tween;
  private headPivot?: Phaser.GameObjects.Container;
  private blinkLids?: Phaser.GameObjects.Image;
  private roomIdle = false;

  constructor(private readonly scene: Phaser.Scene, private model: Model, private view: FaeryView, private readonly looks?: BirthdayLooks) {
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
    this.bellSway?.remove();
    this.headIdle?.remove();
    this.headBlink?.remove();
    if (this.composite) this.scene.tweens.killTweensOf(this.composite);
    this.root.destroy();
  }

  private draw(): void {
    this.flutter?.remove();
    this.flutter = undefined;
    this.lanternDrift?.remove();
    this.lanternDrift = undefined;
    this.bellSway?.remove();
    this.bellSway = undefined;
    this.headIdle?.remove();
    this.headIdle = undefined;
    this.headBlink?.remove();
    this.headBlink = undefined;
    if (this.composite) {
      this.scene.tweens.killTweensOf(this.composite);
      this.composite.destroy();
    }
    const { root, wingPivot, lanternPivot, headPivot, blinkLids } =
      createFaeryComposite(this.scene, this.view, equippedWardrobe(this.model), undefined, this.model.element, true, this.looks);
    this.composite = root.setY(-FAERY_GROUND);
    this.wings = wingPivot;
    this.lantern = lanternPivot;
    this.headPivot = headPivot;
    this.blinkLids = blinkLids;
    // The Bell sways in her hand — an animation on this live rig, never on the baked station swatches. There
    // is no dedicated pivot for the Extra (unlike wings/lantern), so find the image composite.ts actually drew
    // by its texture key (faeryWardrobe's own gear table, keyed the same way accessories.ts bakes it) rather
    // than adding one: this package doesn't own composite.ts.
    const extraKey = this.model.extra ? faeryWardrobe(this.view).gear[this.model.extra]?.key : undefined;
    this.extraSprite = extraKey
      ? (this.composite.list.find((o) => (o as Phaser.GameObjects.Image).texture?.key === extraKey) as Phaser.GameObjects.Image | undefined) ?? null
      : null;
    this.extraPivot = null;
    if (this.extraSprite) {
      // The baked sprite's own origin (set from its paint bounds in accessories.ts) sits well up toward the
      // body, not at the hand — fine for a still swatch, but swinging it there swings from up near the wrist
      // instead of from where fingers actually hold the item. Re-root it in a small container pinned to
      // OFFHAND (the hand attachment point in this same composite-local space, `fit.ts`) so rotating the
      // container pivots from the end of the hand instead.
      const idx = this.composite.list.indexOf(this.extraSprite);
      const hand = OFFHAND[this.view];
      const sprite = this.extraSprite;
      this.composite.remove(sprite);
      const pivot = this.scene.add.container(hand.x, hand.y, [sprite.setPosition(sprite.x - hand.x, sprite.y - hand.y)]);
      this.composite.addAt(pivot, Math.min(idx, this.composite.list.length));
      this.extraPivot = pivot;
    }
    this.root.add(this.composite);
    if (this.roomIdle) this.playFlutter();
  }

  private playFlutter(): void {
    // The fitted hair, hat and any crop mask share this pivot, so the small idle drift cannot loosen the fit.
    // Runs build their own composite and do not use this builder/room idle path.
    if (!this.headIdle && this.headPivot) {
      this.headIdle = this.scene.tweens.add({
        targets: this.headPivot, angle: { from: -0.9, to: 0.9 }, y: { from: -0.4, to: 0.8 },
        duration: 2850, yoyo: true, repeat: -1, repeatDelay: 420, ease: 'Sine.inOut',
      });
    }
    if (!this.headBlink && this.blinkLids) {
      this.headBlink = this.scene.tweens.add({
        targets: this.blinkLids, alpha: 1, duration: 65, hold: 35, yoyo: true, repeat: -1,
        delay: 900, repeatDelay: 2700, ease: 'Sine.inOut',
      });
    }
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
    // The Bell sways lightly in her hand, out of step with both of the above so nothing reads as marching
    // in unison. Small angle, slow-ish: a sway, not a ring. Rotates the hand-pinned pivot (see `draw()`),
    // not the sprite itself, so it swings from the end of the hand instead of from its baked art origin.
    if (!this.bellSway && this.extraPivot && this.model.extra === 'extra.bell') {
      const base = this.extraPivot.angle;
      this.bellSway = this.scene.tweens.add({
        targets: this.extraPivot, angle: { from: base - 5, to: base + 5 },
        duration: 650, yoyo: true, repeat: -1, ease: 'Sine.inOut',
      });
    }
  }
}

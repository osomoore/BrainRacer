import type { BirthdayLooks } from '../../logic/birthdayRewards';
import type Phaser from 'phaser';
import type { ModelRig, RigAnim } from '../../core/runtime';
import type { Model, View } from '../../core/types';
import { WS_FAERY_FX } from '../../config';
import { Fx } from '../../run/common/fx';
import { FAERY_BUILDER_BOUNDS, FAERY_GROUND } from './builderRig';
import { createFaeryComposite } from './composite';
import { LANTERN_FLOAT } from './fit';
import { elementFx } from './elementArt';
import { faeryFxAnchorsLocal, type FaeryFxAnchorName } from './fxAnchors';
import type { FaeryProfilePose } from './lineupParts';
import { equippedWardrobe } from './wardrobe';

type Pose = ReturnType<typeof createFaeryComposite>;

/** Profile character for the side-view run world, with its origin under the feet. */
export class FaeryRunRig implements ModelRig {
  readonly root: Phaser.GameObjects.Container;
  readonly width = FAERY_BUILDER_BOUNDS.width;
  readonly height = FAERY_BUILDER_BOUNDS.height;
  readonly parts = {};
  private readonly poses = new Map<FaeryProfilePose, Pose>();
  private active?: Pose;
  private motion?: Phaser.Tweens.Tween;
  private singingMouth?: Phaser.GameObjects.Ellipse;
  private lanternX = 0;
  private lanternY = 0;
  private lanternVX = 0;
  private lanternVY = 0;
  private lastRoot?: { x: number; y: number };
  private readonly updateLantern: (time: number, delta: number) => void;
  /** For the win-burst celebration puff of her equipped element; parented to `root` so it tears down with it. */
  private readonly fx: Fx;

  constructor(private readonly scene: Phaser.Scene, private model: Model, readonly view: View, private readonly looks?: BirthdayLooks) {
    this.root = scene.add.container(0, 0).setName('faery-run-model');
    this.updateLantern = (_time, delta) => {
      const dt = Math.min(delta / 1000, 0.05);
      const previous = this.lastRoot;
      this.lastRoot = { x: this.root.x, y: this.root.y };
      if (!previous || !dt) return;
      // Carry the lantern in world space when the faery moves, then spring it home.
      this.lanternX -= (this.root.x - previous.x) / (this.root.scaleX || 1);
      this.lanternY -= (this.root.y - previous.y) / (this.root.scaleY || 1);
      const { lanternSpring: k, lanternDamping: damping, lanternMaxLag: max } = WS_FAERY_FX;
      this.lanternX = Math.max(-max, Math.min(max, this.lanternX));
      this.lanternY = Math.max(-max, Math.min(max, this.lanternY));
      this.lanternVX += (-k * this.lanternX - damping * this.lanternVX) * dt;
      this.lanternVY += (-k * this.lanternY - damping * this.lanternVY) * dt;
      this.lanternX += this.lanternVX * dt;
      this.lanternY += this.lanternVY * dt;
      for (const pose of this.poses.values()) {
        if (pose.lanternPivot) {
          const base = LANTERN_FLOAT.side;
          pose.lanternPivot.setPosition(base.x + this.lanternX, base.y + this.lanternY);
        }
      }
    };
    scene.events.on('update', this.updateLantern);
    this.root.once('destroy', () => { this.motion?.remove(); scene.events.off('update', this.updateLantern); });
    this.fx = new Fx({ scene, layer: this.root });
    this.show('stand');
  }

  focus() { return { x: 0, y: -FAERY_GROUND / 2, zoom: 1 }; }

  /**
   * Emission points come from the shared `faeryFxAnchors` table (art/faery/fxAnchors.ts), the one owner of
   * that composition — this rig used to spell out its own copy of the wand and wingtip arithmetic, which is
   * how the run ended up disagreeing with the room/station/board screens about where effects start.
   */
  anchor(name: string) {
    const view = this.view === 'side' ? 'side' : 'front';
    const points = faeryFxAnchorsLocal(view, this.model);
    const point = points[name as FaeryFxAnchorName];
    if (point) return { ...point };
    return { x: 0, y: name === 'headTop' || name === 'roof' ? -385 : 0 };
  }

  play(anim: RigAnim): void {
    this.motion?.remove();
    this.motion = undefined;
    this.singingMouth?.setVisible(false);
    this.show(anim === 'flap' ? 'hover' : 'stand');
    if (anim === 'sing' || anim === 'singCelebrate') {
      this.sing(anim === 'singCelebrate');
      return;
    }
    const walking = anim === 'walk' || anim === 'run' || anim === 'drive';
    const flying = anim === 'flap';
    const happy = anim === 'happy' || anim === 'celebrate';
    // Every faery run stage signals its win this same way, so this is the one shared place to fire the
    // celebration puff of her equipped element (no-op when nothing is equipped: elementFx returns null).
    if (anim === 'celebrate') this.winBurst();
    if (!walking && !flying && !happy) {
      this.idleFlutter();
      return;
    }

    const phase = { t: 0 };
    this.motion = this.scene.tweens.add({
      targets: phase, t: 1, duration: flying ? 230 : walking ? 500 : 360,
      repeat: happy ? 1 : -1,
      onUpdate: () => {
        const wave = Math.sin(phase.t * 2 * Math.PI);
        const pose = this.show(flying ? 'hover' : walking && phase.t < 0.5 ? 'step' : 'stand');
        pose.root.y = -FAERY_GROUND - Math.abs(wave) * (happy ? 22 : 7);
        pose.wingPivot?.setAngle(flying ? 12 + wave * 14 : wave * 3);
        pose.wingPivot?.setScale(flying ? 0.88 + wave * 0.12 : 1, 1);
        // Small angle on a long drop: the light drifts beside her rather than swinging off her hand.
        pose.lanternPivot?.setAngle(wave * (flying ? 2.5 : 5));
        pose.hemPivot?.setAngle(flying ? 5 + wave * 3 : wave * (walking ? 4 : 2));
      },
      onComplete: () => { this.motion = undefined; this.show('stand'); },
    });
  }

  private sing(celebrate: boolean): void {
    const pose = this.show('stand');
    const point = this.anchor('mouth');
    if (!this.singingMouth) {
      this.singingMouth = this.scene.add.ellipse(point.x - 1, point.y, 12, 9, 0x733b4c)
        .setStrokeStyle(2, 0xc67d71);
      this.root.add(this.singingMouth);
    }
    const mouth = this.singingMouth;
    mouth.setVisible(true).setScale(0.75, 0.65);
    this.root.bringToTop(mouth);
    const phase = { t: 0 };
    this.motion = this.scene.tweens.add({
      targets: phase, t: 1, duration: 560, repeat: celebrate ? 1 : -1,
      onUpdate: () => {
        const note = Math.sin(phase.t * Math.PI * 2);
        mouth.setScale(0.9 + note * 0.12, 0.82 + note * 0.32);
        pose.wingPivot?.setAngle(note * 3);
        pose.hemPivot?.setAngle(note * 2);
      },
      onComplete: () => {
        mouth.setVisible(false);
        this.motion = undefined;
        this.idleFlutter();
      },
    });
  }

  /**
   * Standing still is not stillness. The builder rig flutters her wings and drifts the lantern whenever it is
   * idle, and every run player calls `play('idle')` at its rest beats — so without this she freezes mid-run
   * while the same faery keeps moving on the selection screens. Slower and shallower than the walking gait:
   * this plays under dialogue and story beats, where the gait would read as fidgeting.
   */
  private idleFlutter(): void {
    const phase = { t: 0 };
    this.motion = this.scene.tweens.add({
      targets: phase, t: 1, duration: 1740, repeat: -1, ease: 'Sine.inOut',
      onUpdate: () => {
        const wave = Math.sin(phase.t * 2 * Math.PI);
        const pose = this.show('stand');
        pose.root.y = -FAERY_GROUND;
        pose.wingPivot?.setAngle(wave * 2.5);
        pose.wingPivot?.setScale(1 - Math.abs(wave) * 0.07, 1);
        pose.lanternPivot?.setAngle(wave * 3);
        pose.hemPivot?.setAngle(wave * 1.5);
      },
    });
  }

  /** One-off celebration puff of her equipped element, at her wand tip. Null (no-op) when nothing is equipped. */
  private winBurst(): void {
    const spec = elementFx(this.model.element ?? '');
    if (!spec) return;
    const tip = this.anchor('wandTip');
    this.fx.burst(this.root, spec.kind, tip.x, tip.y, WS_FAERY_FX.success.elementCount, { ...(spec.over ?? {}), speed: WS_FAERY_FX.success.speed, scale: WS_FAERY_FX.success.elementScale });
  }

  setModel(model: Model): void {
    this.motion?.remove();
    this.motion = undefined;
    this.root.removeAll(true);
    this.singingMouth = undefined;
    this.poses.clear();
    this.active = undefined;
    this.model = model;
    this.show('stand');
  }

  destroy(): void { this.root.destroy(); }

  private show(id: FaeryProfilePose): Pose {
    let pose = this.poses.get(id);
    if (!pose) {
      pose = createFaeryComposite(this.scene, 'side', equippedWardrobe(this.model), id, this.model.element, false, this.looks);
      this.root.add(pose.root);
      this.poses.set(id, pose);
    }
    if (this.active !== pose) this.active?.root.setVisible(false);
    this.active = pose;
    pose.root.setVisible(true).setY(-FAERY_GROUND);
    pose.wingPivot?.setAngle(id === 'hover' ? 12 : 0).setScale(1);
    pose.lanternPivot?.setAngle(0);
    pose.hemPivot?.setAngle(id === 'hover' ? 5 : id === 'step' ? -3 : 0);
    return pose;
  }
}

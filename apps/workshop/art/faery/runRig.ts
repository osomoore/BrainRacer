import type { BirthdayLooks } from '../../logic/birthdayRewards';
import type Phaser from 'phaser';
import type { ModelRig, RigAnim } from '../../core/runtime';
import type { Model, View } from '../../core/types';
import { WS_ELEMENT_FX } from '../../config';
import { Fx } from '../../run/common/fx';
import { FAERY_BUILDER_BOUNDS, FAERY_GROUND } from './builderRig';
import { createFaeryComposite } from './composite';
import { elementFx } from './elementArt';
import { FX_ANCHORS, PROFILE_WAND_GRIP, wingTipPoints } from './fit';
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
  /** For the win-burst celebration puff of her equipped element; parented to `root` so it tears down with it. */
  private readonly fx: Fx;

  constructor(private readonly scene: Phaser.Scene, private model: Model, readonly view: View, private readonly looks?: BirthdayLooks) {
    this.root = scene.add.container(0, 0).setName('faery-run-model');
    this.root.once('destroy', () => this.motion?.remove());
    this.fx = new Fx({ scene, layer: this.root });
    this.show('stand');
  }

  focus() { return { x: 0, y: -FAERY_GROUND / 2, zoom: 1 }; }

  anchor(name: string) {
    if (name === 'wandTip') {
      const { leftHand, drawn } = PROFILE_WAND_GRIP;
      return { x: leftHand.x + 44, y: leftHand.y + 48 - drawn.y - FAERY_GROUND };
    }
    if (name === 'mouth') return { ...FX_ANCHORS.mouth[this.view === 'side' ? 'side' : 'front'] };
    if (name === 'wingTipL' || name === 'wingTipR') {
      // Real per-variant, per-view wingtip (fit.ts), not the old fixed fraction of FAERY_BUILDER_BOUNDS
      // (FX_ANCHORS.wingTip) — that fraction was sized for the largest wings and never got the per-variant fix
      // the room/station/board screens already have (playtest: run particles anchor too high and too far out).
      // Side view has only one near tip (the profile silhouette is a single combined wing shape behind her
      // back); front view has two, mirrored across the spine.
      const view = this.view === 'side' ? 'side' : 'front';
      const points = wingTipPoints(this.model.wings ?? '', view);
      const point = view === 'side' ? points[0] : (name === 'wingTipR' ? points[1] : points[0]);
      return { x: point.x, y: point.y - FAERY_GROUND };
    }
    return { x: 0, y: name === 'headTop' || name === 'roof' ? -385 : 0 };
  }

  play(anim: RigAnim): void {
    this.motion?.remove();
    this.motion = undefined;
    this.show(anim === 'flap' ? 'hover' : 'stand');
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

  /** One-off celebration puff of her equipped element, centred near her head. Null (no-op) when nothing is equipped. */
  private winBurst(): void {
    const spec = elementFx(this.model.element ?? '');
    if (!spec) return;
    const roof = this.anchor('roof');
    this.fx.burst(this.root, spec.kind, roof.x, roof.y - 20, WS_ELEMENT_FX.winBurstCount, { ...(spec.over ?? {}), scale: WS_ELEMENT_FX.winBurstSize });
  }

  setModel(model: Model): void {
    this.motion?.remove();
    this.motion = undefined;
    this.root.removeAll(true);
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

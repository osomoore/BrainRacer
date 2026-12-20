/**
 * A floating per-player label, anchored in WORLD space just above that player's rider and confined
 * to their own view via `CameraRig.showOnlyTo` — since both players share one open world (not separate
 * panes), this is the natural way to keep "whose label is this" clear in split screen: player 2 never
 * sees player 1's label floating over player 1's own rider, and the label rides the rotated track-up
 * camera correctly because it is a genuine world object (a screen-pinned label would rotate with it).
 */
import Phaser from 'phaser';
import type { CameraRig } from '../../../src/camera/CameraRig';
import type { PlayerId } from '../../../src/core/types';
import { DIFFICULTY_LABEL, NUMBERRANCH, OP_LABEL, RIDE, type RideDifficulty } from '../config';
import type { Op } from '../logic/types';

export class PlayerHud {
  private readonly text: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, rig: CameraRig, player: PlayerId, name: string, op: Op, difficulty: RideDifficulty) {
    this.text = scene.add.text(0, -RIDE.radius - 36, `${name}\n${OP_LABEL[op]} (${DIFFICULTY_LABEL[difficulty]})`, {
      fontFamily: 'Arial, sans-serif', fontStyle: 'bold', fontSize: NUMBERRANCH.minTextPx * 0.7,
      color: '#ffffff', stroke: '#14213d', strokeThickness: 5, align: 'center',
      backgroundColor: 'rgba(20,33,61,0.55)', padding: { x: 8, y: 4 },
    }).setOrigin(0.5, 1).setDepth(1000);
    rig.showOnlyTo(this.text, player);
  }

  follow(x: number, y: number): void { this.text.setPosition(x, y - RIDE.radius - 36); }

  destroy(): void { this.text.destroy(); }
}

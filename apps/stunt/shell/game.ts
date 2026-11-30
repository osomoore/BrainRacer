/** Placeholder: S4 replaces this with Title -> Profiles -> StuntScene. */
import Phaser from 'phaser';
import { STUNT } from '../config';

export function createStuntGame(parent: HTMLElement): Phaser.Game {
  return new Phaser.Game({
    type: Phaser.AUTO, parent, width: STUNT.width, height: STUNT.height, backgroundColor: '#1b2a4a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [class extends Phaser.Scene { create() { this.add.text(960, 540, 'Math Stunt Racer', { fontSize: '96px' }).setOrigin(0.5); } }],
  });
}

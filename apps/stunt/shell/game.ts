import Phaser from 'phaser';
import { isMobile } from '../../../shared/device';
import { createDeviceInput } from '../../../shared/input/deviceInput';
import { STUNT } from '../config';
import { parseQuickStart } from './quickStart';
import { ProfileScene } from './ProfileScene';
import { StuntScene } from './StuntScene';
import { TitleScene } from './TitleScene';

export function createStuntGame(parent: HTMLElement): Phaser.Game {
  const mobile = isMobile();
  const input = createDeviceInput();
  // Dev only: `?play=1|2` skips Title and Profiles (see quickStart.ts).
  const quick = parseQuickStart(location.search, import.meta.env.DEV);
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent, width: STUNT.width, height: STUNT.height, backgroundColor: '#8fd3ff',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 1600 } } },
    scene: [new TitleScene(input, mobile, quick), new ProfileScene(input, mobile), new StuntScene(input)],
  });
  game.events.once(Phaser.Core.Events.DESTROY, () => input.dispose());
  return game;
}

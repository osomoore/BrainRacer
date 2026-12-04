import Phaser from 'phaser';
import '../../shared/offline';
import { createDeviceInput } from '../../shared/input/deviceInput';
import { installMobileShell } from '../../shared/mobile';
import { ensureProfiles } from '../../shared/profiles';
import { familySync } from '../../shared/sync/runtime';
import { GardenTitleScene } from './GardenTitleScene';
import { GardenProfileScene } from './GardenProfileScene';
import { GardenSetupScene } from './GardenSetupScene';
import { GardenPlayScene } from './GardenPlayScene';
import { GardenHudScene } from './GardenHudScene';
import './style.css';

ensureProfiles();
familySync.start();
// Landscape-only like every other game: rotate prompt, plus fullscreen and orientation lock on the
// first tap. The garden reads as a wide map with a docked panel, so portrait is never a target.
installMobileShell();

const devices = createDeviceInput();
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  backgroundColor: '#18372f',
  pixelArt: true,
  input: { activePointers: 2 },
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  scene: [new GardenTitleScene(devices), new GardenProfileScene(devices), new GardenSetupScene(devices), new GardenPlayScene(devices), GardenHudScene],
});
game.events.once(Phaser.Core.Events.DESTROY, () => devices.dispose());

if (import.meta.env.DEV || import.meta.env.VITE_QA_QUICK_MAPS === '1') {
  Object.assign(window, { __gardenGame: game });
}

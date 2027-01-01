/** Keep store startup independent of workshop art. */
import Phaser from 'phaser';
import { preloadFaeryHeads } from '../art/faery/composite';
import { preloadWorkshopAudio } from '../audio';
import { configureStorePaintedArt, paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { takeHandoff } from '../../../shared/handoff';
import { shell } from './shell';
import { isStore } from '../platform/target';

export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  preload(): void {
    preloadWorkshopAudio(this);
    if (isStore) {
      const displayWidth = Math.max(window.innerWidth, window.innerHeight) * window.devicePixelRatio;
      configureStorePaintedArt({ preferCompactBackgrounds: shell.mobile && displayWidth <= 1024 });
    } else {
      preloadPaintedArt();
      preloadFaeryHeads(this);
    }
  }

  create(): void {
    shell.initAudio();
    if (isStore) {
      shell.toTitle(true);
      document.getElementById('ws-loading')?.remove();
      preloadPaintedArt();
      return;
    }
    void paintedReady().then(() => {
      // Coming from the World: same players and devices, straight into their workshop rooms.
      const handoff = takeHandoff('workshop');
      if (handoff) shell.startPanes(handoff.players.map((p) => p.device), handoff.players);
      else shell.toTitle(true);
      document.getElementById('ws-loading')?.remove();
    });
  }
}

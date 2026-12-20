import Phaser from 'phaser';
import { createDeviceInput } from '../../../shared/input/deviceInput';
import { NUMBERRANCH } from '../config';
import { parseQuickStart } from './quickStart';
import { RideScene } from '../play/RideScene';
import { TitleScene } from './TitleScene';

export function createNumberRanchGame(parent: HTMLElement): Phaser.Game {
  const input = createDeviceInput();
  // Dev only: `?play=1|2` skips Title/Setup (see quickStart.ts).
  const quick = parseQuickStart(location.search, import.meta.env.DEV);
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent, width: NUMBERRANCH.width, height: NUMBERRANCH.height, backgroundColor: '#2e7d32',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    callbacks: { preBoot: hookNumberRanchGame },
    scene: [new TitleScene(input, quick), RideScene],
  });
  game.events.once(Phaser.Core.Events.DESTROY, () => input.dispose());
  return game;
}

/** Error-guard and GPU-context-lost hook, same pattern as apps/stunt/shell/game.ts. */
export function hookNumberRanchGame(game: Phaser.Game): void {
  const step = game.step.bind(game);
  let failed = false;
  game.step = (time, delta) => {
    if (failed) { game.loop.sleep(); return; }
    try {
      step(time, delta);
    } catch (error) {
      failed = true;
      console.error('Number Ranch game step failed', error);
      game.loop.sleep();
    }
  };

  game.events.once(Phaser.Core.Events.BOOT, () => {
    const canvas = game.canvas;
    const contextLost = (event: Event): void => {
      event.preventDefault();
      console.error('Number Ranch: GPU context lost');
    };
    canvas.addEventListener('webglcontextlost', contextLost);
    game.events.once(Phaser.Core.Events.DESTROY, () => canvas.removeEventListener('webglcontextlost', contextLost));
  });
}

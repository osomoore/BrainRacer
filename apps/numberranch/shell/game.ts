import Phaser from 'phaser';
import { createDeviceInput } from '../../../shared/input/deviceInput';
import { NUMBERRANCH } from '../config';
import { TitleScene } from './TitleScene';
import type { RideSceneData } from './types';

/** TitleScene hands off through its usual Ride scene transition. */
class RideHandoff extends Phaser.Scene {
  constructor(private readonly enter: (data: RideSceneData) => void) { super('Ride'); }

  init(data: RideSceneData): void {
    this.game.events.once(Phaser.Core.Events.DESTROY, () => {
      // Phaser emits DESTROY before it has removed the canvas and renderer.
      queueMicrotask(() => this.enter(data));
    });
    this.game.destroy(true);
  }
}

export function createNumberRanchGame(parent: HTMLElement, enter: (data: RideSceneData) => void): Phaser.Game {
  const input = createDeviceInput();
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent, width: NUMBERRANCH.width, height: NUMBERRANCH.height, backgroundColor: '#2e7d32',
    scale: { mode: Phaser.Scale.RESIZE },
    callbacks: { preBoot: hookNumberRanchGame },
    scene: [new TitleScene(input), new RideHandoff(enter)],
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
    const resize = new ResizeObserver(() => game.scale.refresh());
    if (canvas.parentElement) resize.observe(canvas.parentElement);
    const contextLost = (event: Event): void => {
      event.preventDefault();
      console.error('Number Ranch: GPU context lost');
    };
    canvas.addEventListener('webglcontextlost', contextLost);
    game.events.once(Phaser.Core.Events.DESTROY, () => {
      resize.disconnect();
      canvas.removeEventListener('webglcontextlost', contextLost);
    });
  });
}

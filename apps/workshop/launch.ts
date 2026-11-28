/** Shared Workshop startup for browser and store entries. */
import '../../shared/offline';
import { installMobileShell } from '../../shared/mobile';
import { ensureProfiles } from '../../shared/profiles';
import { familySync } from '../../shared/sync/runtime';
import { platform } from './platform/target';

ensureProfiles();
familySync.start();
if (platform.name === 'web') installMobileShell();

export async function bootGame(): Promise<void> {
  const { createWorkshopGame } = await import('./shell/game');
  const stage = document.getElementById('stage')!;
  stage.removeAttribute('id');
  stage.style.cssText = 'position:fixed;inset:0';
  const game = createWorkshopGame(stage);
  if (platform.name === 'android') {
    const { shell } = await import('./shell/shell');
    if (shell.mobile) {
      // The touch title has no join slots and handles only its on-screen buttons.
      game.events.on('poststep', () => {
        if (!game.scene.isActive('title') || shell.adminOpen || shell.titleFrame === game.getFrame()) return;
        if (shell.router.raw.some(event => event.type === 'action' && event.action === 'back')) platform.exitApp();
      });
    }
  }
}

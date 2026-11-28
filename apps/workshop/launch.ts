/** Shared Workshop startup for browser and store entries. */
import '../../shared/offline';
import { installMobileShell } from '../../shared/mobile';
import { ensureProfiles } from '../../shared/profiles';
import { familySync } from '../../shared/sync/runtime';

ensureProfiles();
familySync.start();
installMobileShell();

export async function bootGame(): Promise<void> {
  const { createWorkshopGame } = await import('./shell/game');
  const stage = document.getElementById('stage')!;
  stage.removeAttribute('id');
  stage.style.cssText = 'position:fixed;inset:0';
  createWorkshopGame(stage);
}

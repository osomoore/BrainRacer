/** Number Ranch entry. Phaser runs the title and setup, then hands over to the pasture. */
import '../../shared/offline';
import { ensureProfiles } from '../../shared/profiles';
import { installGameShell } from './shell/gameShell';
import { parseQuickStart, quickStartPlayers } from './shell/quickStart';
import type { RideSceneData } from './shell/types';

ensureProfiles();
const stage = document.getElementById('stage')!;
installGameShell(stage);
const quick = parseQuickStart(location.search, import.meta.env.DEV);
const devName = new URLSearchParams(location.search).get('dev');
const debugWindow = window as Window & { __numberranch?: Phaser.Game };

async function showTitle(): Promise<void> {
  const { createNumberRanchGame } = await import('./shell/game');
  debugWindow.__numberranch = createNumberRanchGame(stage, data => { void showPasture(data); });
}

async function showPasture(data: RideSceneData): Promise<void> {
  delete debugWindow.__numberranch;
  const { startRide } = await import('./play/ride');
  startRide(stage, data, () => { void showTitle(); });
}

async function boot(): Promise<void> {
  if (devName === 'HorseCatalog') {
    const { showHorseCatalog } = await import('./dev/horseCatalogViewer');
    await showHorseCatalog(stage, new URLSearchParams(location.search));
  } else if (devName) {
    const sessions = import.meta.glob<{ default: RideSceneData }>(['./dev/*.ts', '!./dev/horseCatalogViewer.ts']);
    const load = sessions[`./dev/${devName}.ts`];
    if (!load) throw new Error(`No Number Ranch dev session named ${devName}`);
    await showPasture((await load()).default);
  } else if (quick) {
    await showPasture({ players: quickStartPlayers(quick) });
  } else {
    await showTitle();
  }
}

window.addEventListener('error', event => console.error('Number Ranch error', event.error ?? event.message));
window.addEventListener('unhandledrejection', event => console.error('Number Ranch unhandled rejection', event.reason));
void boot();

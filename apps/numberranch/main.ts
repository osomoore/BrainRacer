/**
 * Number Ranch entry. `?dev=<Name>` boots a bare Phaser game running `apps/numberranch/dev/<Name>.ts`
 * (default export = Scene class). `?play=1|2` (dev only) quick-starts straight into the world.
 */
import '../../shared/offline';
import { installMobileShell } from '../../shared/mobile';
import { ensureProfiles } from '../../shared/profiles';
import { NUMBERRANCH } from './config';

installErrorHooks();
ensureProfiles();
installMobileShell();

const stage = document.getElementById('stage')!;
const devName = new URLSearchParams(location.search).get('dev');
void (devName ? bootDev(devName) : bootGame());

async function bootGame(): Promise<void> {
  const { createNumberRanchGame } = await import('./shell/game');
  expose(createNumberRanchGame(stage));
}

async function bootDev(name: string): Promise<void> {
  const scenes = import.meta.glob<{ default: new () => Phaser.Scene }>('./dev/*.ts');
  const load = scenes[`./dev/${name}.ts`];
  if (!load) throw new Error(`no dev scene apps/numberranch/dev/${name}.ts`);
  const [{ default: Phaser }, scene, { hookNumberRanchGame }] = await Promise.all([
    import('phaser'), load(), import('./shell/game'),
  ]);
  expose(new Phaser.Game({
    type: Phaser.AUTO, parent: stage, width: NUMBERRANCH.width, height: NUMBERRANCH.height, backgroundColor: '#2e7d32',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    callbacks: { preBoot: hookNumberRanchGame },
    scene: [scene.default],
  }));
}

function expose(game: Phaser.Game): void {
  (window as Window & { __numberranch?: Phaser.Game }).__numberranch = game;
}

function installErrorHooks(): void {
  window.addEventListener('error', (event) => {
    console.error('Number Ranch error', event.error ?? event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    console.error('Number Ranch unhandled rejection', event.reason);
  });
}

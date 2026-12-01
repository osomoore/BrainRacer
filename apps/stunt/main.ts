/**
 * Math Stunt Racer entry. `?dev=<Name>` boots a bare Phaser game running `apps/stunt/dev/<Name>.ts`
 * (default export = Scene class) with arcade gravity for debris.
 */
import '../../shared/offline';
import { installMobileShell } from '../../shared/mobile';
import { ensureProfiles } from '../../shared/profiles';
import { STUNT } from './config';
import { recordDebugError } from './hud/debugInfo';
import { mountDebugError } from './hud/DebugOverlay';

installErrorHooks();
mountDebugError();
ensureProfiles();
installMobileShell();

const stage = document.getElementById('stage')!;
const devName = new URLSearchParams(location.search).get('dev');
void (devName ? bootDev(devName) : bootGame());

async function bootGame(): Promise<void> {
  const { createStuntGame } = await import('./shell/game');
  expose(createStuntGame(stage));
}

async function bootDev(name: string): Promise<void> {
  const scenes = import.meta.glob<{ default: new () => Phaser.Scene }>('./dev/*.ts');
  const load = scenes[`./dev/${name}.ts`];
  if (!load) throw new Error(`no dev scene apps/stunt/dev/${name}.ts`);
  const [{ default: Phaser }, scene, { hookStuntGame }] = await Promise.all([import('phaser'), load(), import('./shell/game')]);
  expose(new Phaser.Game({
    type: Phaser.AUTO, parent: stage, width: STUNT.width, height: STUNT.height, backgroundColor: '#8fd3ff',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    callbacks: { preBoot: hookStuntGame },
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 1600 }, fixedStep: true, fps: 60 } },
    scene: [scene.default],
  }));
}

function expose(game: Phaser.Game): void {
  (window as Window & { __stunt?: Phaser.Game }).__stunt = game;
}

function installErrorHooks(): void {
  window.addEventListener('error', (event) => {
    recordDebugError(event.error ?? event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    recordDebugError(event.reason);
  });
}

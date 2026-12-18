/**
 * Adventure Workshop entry. Boots the Phaser game (title / join -> one pane per player -> screens).
 * `?dev=<Name>` boots a bare Phaser game running `apps/workshop/dev/<Name>.ts` (default export = Scene class).
 */
import { bootGame } from './launch';
import { isStore } from './platform/target';

const devName = isStore ? null : new URLSearchParams(location.search).get('dev');
if (devName) document.getElementById('ws-loading')?.remove();
void (devName ? bootDev(devName) : bootGame());

async function bootDev(name: string): Promise<void> {
  const mods = import.meta.glob<{ default: new () => Phaser.Scene }>(['./dev/*.ts', '!./dev/StoreArt.ts']);
  const storeArt = import.meta.env.DEV && name === 'StoreArt';
  const load = storeArt ? () => import('./dev/StoreArt') : mods[`./dev/${name}.ts`];
  if (!load) throw new Error(`no dev scene apps/workshop/dev/${name}.ts`);
  const [{ default: Phaser }, mod] = await Promise.all([import('phaser'), load()]);
  const stage = document.getElementById('stage')!;
  stage.removeAttribute('id');
  stage.style.cssText = 'position:fixed;inset:0';
  const game = new Phaser.Game({
    type: storeArt ? Phaser.CANVAS : Phaser.AUTO, parent: stage, width: 1920, height: 1080,
    transparent: storeArt, backgroundColor: '#4fc3ff',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 1400 }, fixedStep: true, fps: 60 } },
    scene: [mod.default],
  });
  if (!isStore) (window as unknown as { __game: Phaser.Game }).__game = game;
}

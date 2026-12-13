import type Phaser from 'phaser';
import { partImage, type PartSpec } from '../bake';
import frontHead from './heads/front.png';
import sideHead from './heads/side.png';
import type { FaeryView } from './lineupParts';
import { faeryWardrobe, type FaeryWardrobe } from './wardrobe';

export const FAERY_VIEWS = ['front', 'side'] as const;
const HEADS = {
  front: { url: frontHead, width: 310, neckX: 171 },
  side: { url: sideHead, width: 352, neckX: 182 },
};
const PARTS = { front: faeryWardrobe('front'), side: faeryWardrobe('side') };
const headKey = (view: FaeryView): string => `faery:head:${view}`;

export function preloadFaeryHeads(scene: Phaser.Scene): void {
  for (const view of FAERY_VIEWS) scene.load.image(headKey(view), HEADS[view].url);
}

/** Assemble a standing character anchored at the neck. Painted layers retain the same anchors as code shapes. */
export function createFaeryComposite(scene: Phaser.Scene, view: FaeryView, build: FaeryWardrobe): Phaser.GameObjects.Container {
  const { core, gear } = PARTS[view];
  const root = scene.add.container(0, 0);
  const add = (spec: PartSpec | null): void => {
    if (spec) root.add(partImage(scene, spec));
  };
  add(gear[build.wings]);
  add(gear[build.extra]);
  if (view === 'side' && gear[build.extra]) {
    add(core.profileOffArm);
    if (build.clothes === 'clothes.furCoat') add(core.profileOffSleeve);
  }
  add(core.body);
  add(gear[build.shoes]);
  const { width, neckX } = HEADS[view];
  root.add(scene.add.image(0, 0, headKey(view)).setOrigin(neckX / width, 380 / 396).setScale(0.32));
  add(gear[build.clothes]);
  add(gear[build.wand]);
  if (view === 'side') {
    add(core.profileArm);
    if (build.clothes === 'clothes.furCoat') add(core.profileSleeve);
    if (build.clothes === 'clothes.barkArmor') add(core.profileBarkPad);
  }
  add(gear[build.lantern]);
  add(gear[build.head]);
  return root;
}
